# [08] - La conexión con PowerSync vive en el backend

- **Afecta:** backend, frontend y servicio de PowerSync
- **Estado:** propuesto; aplicado salvo la prueba contra un servicio real (token, conector, estado, esquema y primer arranque del instalado hechos; ver "Pasos de la etapa 2")

## Contexto y problemática
La decisión [03] (opción A) establece que Prisma **lee** la base local y que las escrituras pasan por el SDK de PowerSync **sobre el mismo archivo SQLite**. Para conectarse al servicio de sincronización, el SDK necesita credenciales: un token que el servicio acepte y la URL del servicio.

Una primera idea fue que el frontend llamara a `GET /api/auth/powersync-token` después del login y creara un `PowerSyncDatabase` global. Eso no es compatible con la decisión [03]:
- El archivo SQLite lo abre el backend. Un `PowerSyncDatabase` en el frontend usaría el SDK web con su **propia** base dentro del navegador, que Prisma no puede leer: habría dos bases locales.
- Todas las pantallas leen y escriben a través de la API del backend (`momentos-de-sincronizacion.md`); el frontend no accede a la base.
- Exponer el token de sincronización al navegador sería ampliar su alcance sin necesidad: da acceso de escritura a la base central.

Además el login local debe seguir funcionando sin internet (`decisiones/01` y `05`), así que el token de sincronización no puede depender de la web.

## Decisión
- **La conexión y la única instancia de `PowerSyncDatabase` viven en el backend** (`backend/src/sync/powersync.ts`), con el SDK `@powersync/node`, sobre el mismo archivo que usa Prisma (`DATABASE_URL`).
- **El token de sincronización lo firma el backend local con un secreto propio** (`POWERSYNC_JWT_SECRET`), distinto de `JWT_SECRET` (el de la sesión). El servicio de PowerSync se configura con esa misma clave (HS256). El token **no sale del backend**: no existe un endpoint que lo entregue al frontend.
- Claims del token: `sub` (id del usuario), `rol` (`Administrador` o `Clasificador`, el de mayor jerarquía; lo leen las sync rules con `auth.parameter('rol')`), `aud` (audiencia del servicio), `exp` (1 hora) y el `kid` opcional en el encabezado. Quien no es Administrador ni Clasificador no recibe token y no sincroniza. La única excepción es el arranque de un equipo nuevo, que usa el rol `Dispositivo` (ver paso 6).
- **Cuándo se conecta:** al iniciar sesión, con cualquier tipo de login (contraseña o clave de respaldo). Si no hay internet, el SDK reintenta solo: el login nunca falla por la sincronización.
- **Cuándo se desconecta:** al cerrar sesión **no** se desconecta, porque la cola de subida debe poder vaciarse (entrega de kits, clasificación). Si inicia sesión otra persona se reconecta con sus credenciales. Se desconecta al apagar la aplicación.
- **El frontend consulta el estado**, no se conecta: `GET /api/sincronizacion/estado` (cualquier usuario con sesión) devuelve el color del semáforo (`gris`, `verde`, `amarillo`, `rojo`), si está conectado, cuántos cambios faltan subir, la última sincronización y el error si hay uno.
- **Sincronización opcional:** sin `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET` y `POWERSYNC_UPLOAD_URL` la aplicación funciona solo con la base local (estado `gris`).

### Semáforo
| Color | Significado |
|---|---|
| gris | Sincronización no configurada, o nadie inició sesión desde que arrancó la aplicación (un equipo nuevo, sin usuarios, sincroniza igual al arrancar: paso 6) |
| verde | Conectado, sin cambios pendientes de subir ni transferencias en curso |
| amarillo | Conectando, transfiriendo, o con cambios locales todavía sin subir |
| rojo | Sin conexión con el servicio, o con un error (por ejemplo, la web rechazó una subida) |

### Subida
`uploadData` manda cada transacción de la cola a `POWERSYNC_UPLOAD_URL` (contrato en `integracion/subida-powersync-web.md`). Si la web no responde 2xx se lanza un error: el SDK reintenta con espera y **no se descarta nada**. La cola es FIFO, así que un rechazo permanente frena todo lo posterior y se ve en rojo en el semáforo (ver la política de rechazos en el contrato).

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| SDK web en el frontend | Dos bases locales distintas; contradice [03] |
| Firmar con `JWT_SECRET` | La clave que protege la sesión pasaría a permitir también escribir en la base central |
| La web emite el token | Solo funcionaría con internet y el backend local tendría que autenticarse contra la web con la contraseña del usuario |

## Consecuencias
- **Cada equipo tiene `POWERSYNC_JWT_SECRET`** (igual que `CLAVES_RESPALDO_SECRET`; `JWT_SECRET`, en cambio, es propio de cada instalación). Quien lo obtenga de una notebook puede firmar tokens con cualquier `sub` y `rol`. Hay que poder **rotarlo**: cambiarlo en el servicio de PowerSync y en los equipos. En un equipo alcanza con borrar `secrets.json`: al abrir, la app vuelve a pedir la configuración a la web (`integracion/activacion-equipos-web.md`). Se evalúa. Lo verifiqué en asegurarConfiguracion`: sin un secreto válido vuelve a pedir la configuración.
- El servicio de PowerSync debe validar `aud`, `exp` y, si se usa, `kid`. Verificar en el servicio real el valor exacto de la audiencia y la duración máxima aceptada del token.
- El esquema de PowerSync se **genera** desde `schema.prisma` (`npm run sync:generar-esquema` crea `src/sync/columnasPowerSync.generated.ts`). `tests/esquemaPrisma.test.ts` falla si quedó desactualizado o si difiere de las columnas que crean las migraciones.
- Un equipo compartido conserva los datos que descargó el usuario anterior (un Clasificador en la notebook de un Administrador). Es una limitación del archivo local compartido, no de la conexión.

## Variables de entorno
| Variable | Qué es |
|---|---|
| `POWERSYNC_URL` | URL del servicio de PowerSync |
| `POWERSYNC_JWT_SECRET` | Clave con que el backend firma el token de sincronización (distinta de `JWT_SECRET`) |
| `POWERSYNC_AUDIENCE` | Audiencia del token (por defecto, `POWERSYNC_URL`) |
| `POWERSYNC_JWT_KID` | Identificador de la clave, si el servicio lo exige (opcional) |
| `POWERSYNC_UPLOAD_URL` | Endpoint de la web que recibe la cola de subida |

### Cómo se escribe con `BASE_LOCAL=powersync`
- Cada operación **lee con Prisma, decide y escribe todo junto** dentro de un único `escribir(...)`: una `writeTransaction` del SDK. Prisma no ve lo escrito en esa transacción hasta que se confirma, así que no se lee entre escrituras (dentro de la transacción se usa `ejecutor.consultar`).
- `enCola(...)` serializa en memoria las operaciones completas para que dos pedidos simultáneos no decidan sobre un estado viejo. No se anida: una operación que espera a otra dentro de la cola se bloquea.
- Con `BASE_LOCAL=prisma` (valor por defecto) `escribir` usa `prisma.$transaction`. Como los services ya están todos migrados (paso 4), ese modo queda para desarrollo y para los tests, que corren los mismos escenarios en los dos modos.
- La base existente **no se migra**: se respalda como `<archivo>.prisma-<fecha>.bak` y se crea una nueva. En desarrollo alcanza con `npm run prisma:seed` (para PowerSync existe `npm run prisma:seed-powersync`, paso 5).


## Pasos de la etapa 2
1. ✅ Esquema de PowerSync generado desde `schema.prisma`, con test de coherencia contra las migraciones.
2. ✅ Token de sincronización, conector (`fetchCredentials` y `uploadData`), instancia única y endpoint de estado.
3. 🟡 Creación de la base local con PowerSync (`db/baseLocal.ts`, `BASE_LOCAL=powersync`): hecho el arranque (respalda la base vieja de Prisma como `.bak` y crea las vistas con `init()`), con test sobre una base real, y `src/index.ts` lo llama antes de escuchar pedidos. En Electron, con `BASE_LOCAL=powersync` no se aplican las migraciones de Prisma (`electron/server.ts`). Los datos iniciales del instalado llegan por sincronización (ver paso 6, primer arranque); `prisma:seed-powersync` es solo para desarrollo. El `.exe` ya se probó en Windows 10 y 11 limpios con `BASE_LOCAL=prisma`; falta probarlo con `BASE_LOCAL=powersync`, que necesita el servicio (paso 7).`
4. ✅ `Ejecutor` de PowerSync (`db/ejecutorPowerSync.ts`) y `escribir()`/`enCola()` (`db/transaccion.ts`); todos los services migrados a `leer → decidir → escribir` en cuatro oleadas (ver `docs/sincronizacion/plan-migracion-services.md`), con tests que corren los mismos escenarios en los dos modos.
5. ✅ Seed para PowerSync (`prisma/seed-powersync.ts`, `npm run prisma:seed-powersync`); `seed.ts` queda intacto para `BASE_LOCAL=prisma`.
6. ✅ `iniciarSincronizacion` se llama desde el login (contraseña y clave de respaldo) en segundo plano y sin hacer fallar el login (`sync/sesionSincronizacion.ts`). Solo hace algo con `BASE_LOCAL=powersync`: `sincronizacionHabilitada()` lo exige. El backend cierra la conexión al apagar (`detenerSincronizacion()`). Desde que conecta, escucha los cambios de la base para los avisos en vivo, así lo que llega de otra notebook también actualiza las pantallas abiertas (`sync/avisosEnVivo.ts`, decisión [03]).
   - **Primer arranque:** la base local nace vacía y sin usuarios nadie puede iniciar sesión, así que nunca empezaría la sincronización. Si no hay ningún usuario local, el backend sincroniza al arrancar con un token de dispositivo (rol `Dispositivo`, firmado con `POWERSYNC_JWT_SECRET`, `sub` = `dispositivo`) hasta que bajen los usuarios; al iniciar sesión se reconecta con el token de la persona. Ese rol solo descarga el personal y sus roles: una notebook nueva no recibe claves cifradas, comprobantes ni certificados antes de que entre alguien. No escribe nada, así que no sube nada a la web (`iniciarSincronizacionDeArranque`, `sync/sesionSincronizacion.ts`). Alternativas descartadas: crear un administrador local (se subiría a la web como escritura), validar el primer login contra la web (requiere un endpoint nuevo) y usar el rol Administrador para el arranque (descargaba todo lo del Administrador en cualquier notebook nueva).
7. ⬜ Probar contra un servicio de PowerSync real y completar las verificaciones 8, 9 y 10 de [03].