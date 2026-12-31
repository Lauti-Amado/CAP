# [05] - Empaquetado y configuración de la app de escritorio

- **Afecta:** electron y backend
- **Estado:** aplicado (con puntos abiertos, ver "Pendiente de definir")

## Contexto y problemática
La decisión `02-usar-electron` establece que Electron levanta backend y frontend juntos. Al generar el instalador `.exe` hubo que resolver cómo se comporta esa app fuera del entorno de desarrollo: dónde vive la base de datos, de dónde salen los secretos, cómo se aplican las migraciones, cómo se sirve el frontend, qué red expone el servidor y cómo se distribuyen los módulos nativos (`better-sqlite3`, `bcrypt`).

## Decisión

### Modo desarrollo vs. empaquetado
- `IS_DEV = !app.isPackaged`. En desarrollo, backend y Vite corren con `npm run dev` y Electron solo espera a que respondan los puertos `3000` y `5173` antes de cargar la ventana.
- Empaquetada, Electron importa el backend compilado (`backend/dist/index.js`) **en el mismo proceso**. Las variables de entorno se definen en `electron/server.ts` y `electron/configuracion.ts` **antes** del import, porque `env.ts` y `app.ts` las leen al cargarse: `IS_PACKAGED`, `PORT`, `FRONTEND_URL`, `DATABASE_URL`, `BACKUP_DIR` y las que guarda `secrets.json` (`JWT_SECRET`, `CLAVES_RESPALDO_SECRET`, `BASE_LOCAL`, Brevo y PowerSync).
- No se define `NODE_ENV` desde Electron. La cookie de sesión es `secure` solo si `NODE_ENV=production` e `IS_PACKAGED` no es `true` (`COOKIE_SECURE` en `env.ts`): el servidor local sirve por HTTP en `127.0.0.1`.

### Servidor local: host y puerto
- El backend escucha **solo en `127.0.0.1`**. Ningún otro equipo de la red puede llegar a él.
- Puerto preferido `3000`. Si está ocupado se usa uno libre, y `FRONTEND_URL` se arma con el puerto efectivo.
- La ventana no se carga hasta que el puerto responde.
- Si más adelante el lector RFID u otro dispositivo de la red necesita llegar al backend, esta decisión se reabre.

### Frontend en producción: mismo origen
- En el build de producción `VITE_API_URL=/api` (`frontend/.env.production`). El backend sirve el frontend compilado y la API en el mismo origen, así que no hay CORS ni URLs absolutas.
- El router es `HashRouter`, por lo que las rutas del frontend no dependen del servidor.
- La ruta raíz `GET /` que responde el mensaje de estado solo existe fuera del modo empaquetado: empaquetado, cede el paso al frontend. El comodín del frontend es `"/{*splat}"` (Express 5) y devuelve `404` JSON para rutas que empiezan con `/api`.

### Datos y secretos por instalación
Todo vive en la carpeta de datos del usuario, `%APPDATA%\sistema-clasificacion-cap`:

| Archivo | Contenido |
|---|---|
| `production.db` | Base SQLite de la instalación |
| `secrets.json` | `JWT_SECRET`, `CLAVES_RESPALDO_SECRET` y, si se configuraron, Brevo y PowerSync |
| `logs\cap.log` | Logs (`electron-log`, máximo 5 MB) |
| `ventana.json` | Tamaño, posición y si la ventana estaba maximizada, para abrirla como se dejó |

- Los respaldos se guardan en `Documentos\CAP\backups`.
- `JWT_SECRET` se genera aleatorio en el primer arranque y persiste. Es propio de cada instalación: solo firma la sesión local (ver `04-usar-auth-cookies`).
- `CLAVES_RESPALDO_SECRET` **no se genera**: debe ser idéntico al de la web y al de todas las estaciones (ver `integracion/claves-respaldo-web.md`).
- **Primera configuración** (`electron/configuracion.ts`): si falta `CLAVES_RESPALDO_SECRET`, antes de arrancar el backend la app abre una ventana para iniciar sesión con una cuenta de Administrador de la web, que devuelve la configuración (contrato en `integracion/activacion-equipos-web.md`). Se guarda en `secrets.json` y no se vuelve a pedir. Sin internet se puede usar un archivo `cap-config.json` generado con `npm run config:exportar`. Alternativas descartadas: incluir los secretos en el instalador (los tendría cualquiera que reciba el `.exe`), generar uno por equipo (las claves de respaldo no servirían en los demás) y un formulario en React (el backend no puede arrancar sin los secretos).
- La ventana de activación es la única página que se comunica con Electron: un preload con `contextIsolation` y `sandbox` expone solo tres acciones (activar, usar archivo y salir).

### Migraciones
- En cada arranque empaquetado se aplican las migraciones pendientes de `backend/prisma/migrations/*/migration.sql`, en orden, dentro de una transacción.
- Se registran en `_prisma_migrations` con checksum sha256, con el mismo formato que Prisma, así que la base queda compatible con `prisma migrate`.
- No se usa el CLI de Prisma en producción: no se instala en la máquina del usuario.
- Con `BASE_LOCAL=powersync` no se aplican: el esquema lo crea PowerSync al arrancar el backend (decisión [08]).

### Usuarios
- No hay pantalla de alta del primer administrador. Los usuarios llegan por la sincronización desde el sistema web (`arquitectura/decisiones/04-usar-auth-cookies.md` y `decisiones/01-usuarios-y-contrasenas-en-sistema-web.md`). En un equipo nuevo bajan antes del primer login, con el token de dispositivo (decisión [08], paso 6).
- Para pruebas se carga una base generada con el seed (ver `setup/prueba-en-maquina-virtual.md`, parte C).

### Módulos nativos
- `better-sqlite3` y `bcrypt` se reconstruyen para la ABI de Electron (`@electron/rebuild -f -m backend`) antes de empaquetar.
- Las dependencias del backend se copian como recurso externo (`extraResources` → `resources/node_modules`), porque `electron-builder` omite el `node_modules` anidado del subproyecto `backend` dentro del `asar`. Se usa esto en lugar de `asarUnpack`.
- No se copia `backend/node_modules` entero: `scripts/dependenciasProduccion.mjs` (`npm run build:dependencias`) busca los paquetes que carga `backend/dist` y copia solo esos, con sus dependencias, a `backend/node_modules-produccion`. Así quedan afuera el CLI de `prisma`, `typescript`, `tsx` y `esbuild`, que `@prisma/client` arrastra pero la app instalada no usa (el cliente generado solo necesita `@prisma/client-runtime-utils`). Si falta un paquete que el backend carga, el script corta el empaquetado.
- Todo paquete que el backend importe tiene que estar en las `dependencies` de `backend/package.json`: el script lo encuentra igual, pero si llega por otro paquete puede desaparecer al actualizar (pasaba con `dotenv`, que llegaba a través de `prisma`).
- Después de empaquetar se restaura la ABI de Node (`npm run rebuild:node`) para que el modo desarrollo siga funcionando.

### Ciclo de vida
- Una sola instancia: abrir la app por segunda vez trae la ventana existente al frente.
- Al cerrar, se detiene el servidor y se desconecta Prisma antes de terminar el proceso, para no dejar procesos `CAP.exe` ni la base bloqueada.
- Los errores no capturados y los `console.*` se escriben en `cap.log`.
- Desinstalar no borra la carpeta de datos ni los respaldos: al reinstalar, la app sigue configurada y con sus datos.

### Actualizaciones automáticas
- **Dónde están las versiones:** en las releases del repo público `Lauti-Amado/CAP-releases`, que solo tiene los instaladores. El código sigue en el repo privado `CAP`. Así la app no necesita ningún token para descargar.
  - Lo que sí queda a la vista de quien descargue el `.exe` es el JavaScript compilado dentro de `app.asar`, como en cualquier app de Electron. El instalador no lleva secretos: llegan con la activación.
- **Quién publica:** GitHub Actions (`.github/workflows/publicar-instalador.yml`). Al subir una etiqueta `vX.Y.Z`, arma el instalador en Windows y lo sube a `CAP-releases` como **borrador**, con un token guardado como secret del repo `CAP` (`CAP_RELEASES_TOKEN`). Un borrador no les llega a las notebooks: se publica a mano después de probar el instalador.
- **En la notebook** (`electron/actualizaciones.ts`, con `electron-updater`):
  - busca una versión nueva al arrancar y cada 6 horas, solo en la app instalada;
  - la descarga en segundo plano y avisa con una notificación de Windows;
  - **la instala al cerrar la app**, después de apagar el backend, y no la vuelve a abrir. Nunca reinicia sola: una carrera no se puede cortar a la mitad.
  - mientras se instala se ve la barra de progreso del instalador (menos de un minuto). Si se abre la app antes de que termine, faltan archivos y da un error del tipo *Cannot find module*. La barra está para que se sepa que hay que esperar.
  - Sin internet, o si no hay versiones publicadas, solo queda un aviso en `cap.log` y lo vuelve a intentar más tarde.
- La base, `secrets.json` y los respaldos están en la carpeta de datos del usuario, así que una actualización los conserva. Al abrir la versión nueva se aplican las migraciones pendientes, igual que al reinstalar.
- La primera versión que trae las actualizaciones se instala a mano. Desde ahí, las siguientes llegan solas.

## Consecuencias
- Cada instalación es independiente: secretos y base propios.
- El instalador no está firmado: si se descarga de internet, Windows muestra *Windows protegió su PC*. Firmarlo requiere un certificado de firma de código a nombre de una persona u organización.
- Una release publicada en `CAP-releases` llega a todas las notebooks en unas horas. Por eso se prueba el borrador antes de publicarlo.
- Generar el instalador exige Windows con Developer Mode o terminal de administrador (`winCodeSign`), Visual Studio Build Tools (C++) y Python. Los pasos están en `setup/instalacion.md`.

## Pendiente de definir
- **Usuarios en un equipo nuevo.** Llegan por la sincronización de arranque (decisión [08]), que falta probar contra un servicio de PowerSync real. Hasta entonces, un equipo recién instalado no tiene con quién iniciar sesión.
- **Host `127.0.0.1` vs. red.** Alcanza con `127.0.0.1` si la app se conecta a la CloudBox para leer los chips. Solo hay que abrirlo a la red si es la CloudBox la que envía las lecturas a la notebook, o si varias notebooks tienen que usar un mismo backend.

Probado en Windows 10 (20/12/2026) y Windows 11 (22/12/2026) limpios: instalación, configuración inicial, reinstalación y desinstalación (`setup/prueba-en-maquina-virtual.md`).