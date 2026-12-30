# Pase a producción de la sincronización

Lista ordenada para pasar a producción lo que se probó en `prueba-punta-a-punta.md`. Se coordina con el equipo de la web, porque toca su base de datos, su servicio en Render y su rama `main`. Cada paso dice dónde se hace.

## 0. Antes de empezar: el costo de la base en Neon (decisión del equipo)
Mientras PowerSync está conectado, Neon no suspende la base por inactividad: la replicación lógica la mantiene encendida todo el tiempo.
- **Plan Free:** incluye 100 CU-hours por proyecto y por mes. La base más chica (0,25 CU) encendida todo el mes consume unas 180.
- **Al agotarse las horas:** Neon suspende la base hasta el mes siguiente. **La web entera queda sin base de datos**, no solo la sincronización.

Hay que decidir una de estas opciones antes del paso 3:
- pasar el proyecto de producción a un plan pago (Launch, que cobra por uso);
- o conectar PowerSync a producción solo en las semanas de carrera, aceptando que las notebooks sincronizan solo en esos períodos.

El proyecto de pruebas tiene el mismo límite: la instancia de pruebas se desconecta cuando no se está probando.

**Decisión del equipo (30/12/2026):** por ahora sigue el plan Free, y se amplía más adelante: cuando lleguen los chips o para la primera carrera de 2027.

Entonces el pase se hace en dos etapas:
- **Etapa 1, ahora (sin PowerSync en producción):** pasos 1, 2, 6 y 7.
  - En Render se cargan solo `CLAVES_RESPALDO_SECRET` y, si se usan, las variables de Brevo. **No se define `BASE_LOCAL`.**
  - Las tablas, la subida, la activación, las claves y la fusión por DNI quedan en producción, sin consumir horas de más. La subida responde `503` hasta tener las variables de PowerSync, y nadie la usa.
  - Las notebooks se activan y trabajan con su base local, sin sincronizar.
- **Etapa 2, al ampliar el plan:** pasos 3, 4 y 5, con `BASE_LOCAL=powersync` en Render. Después se vuelve a activar cada notebook (paso 8).

Activar la replicación lógica (paso 3) no consume horas por sí solo; lo que mantiene la base encendida es una instancia de PowerSync conectada. Igual queda para la etapa 2, porque reinicia la base y no se puede deshacer.

## 1. Comprobaciones previas (Neon de producción, SQL Editor)
- **DNI con otro formato:**
  ```sql
  SELECT dni FROM "Persona" WHERE dni !~ '^\d{7,8}$';
  ```
  Tiene que dar vacío. Si aparece alguno, se corrige antes de seguir.
- **Respaldo:** crear una branch de Neon de producción como respaldo, para poder volver al estado previo si algo sale mal.

## 2. Secretos de producción (en la PC, nunca por chat ni en el repo)
Generar dos valores nuevos con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. No se reutilizan los de pruebas.
- `POWERSYNC_JWT_SECRET` de producción.
- `CLAVES_RESPALDO_SECRET` de producción.

Se guardan en un gestor de contraseñas. Las notebooks los reciben al activarse.

## 3. Neon de producción
1. **Settings > Postgres > Logical replication > Enable.** No se puede deshacer y reinicia la base, lo que corta las conexiones de la web unos segundos. Conviene hacerlo en un horario de poco uso.
2. **En el SQL Editor,** con el mismo usuario dueño de las tablas que usa Render, crear `powersync_role` y la publicación `powersync`, igual que en pruebas (`servicio-powersync-cloud.md`, paso 1.5).

## 4. Instancia de PowerSync de producción
En PowerSync Cloud, en una instancia de producción:
- conectar la cadena directa de Neon de producción con `powersync_role`;
- cargar las Sync Streams de `sync-rules.md`;
- configurar Client Auth HS256 con un KID nuevo (por ejemplo `cap-prod-1`) y el `POWERSYNC_JWT_SECRET` de producción en base64url.

Anotar la URL de la instancia.

## 5. Variables de entorno en Render (Web Service del backend)
| Variable | Valor |
|---|---|
| `POWERSYNC_JWT_SECRET` | El de producción |
| `POWERSYNC_AUDIENCE` | La URL de la instancia de PowerSync de producción |
| `POWERSYNC_URL` | La misma URL |
| `POWERSYNC_JWT_KID` | `cap-prod-1` |
| `POWERSYNC_UPLOAD_URL` | `https://sistema-web-cap.onrender.com/api/sistema-chips/subida` |
| `CLAVES_RESPALDO_SECRET` | El de producción |
| `BASE_LOCAL` | `powersync` (sin esta, las notebooks se activan con su base local sin sincronizar) |
| `BREVO_API_KEY`, `BREVO_TEMPLATE_CERTIFICADO_ID` | Los que hoy usan las notebooks para los certificados |

## 6. Merge de la rama web
Pull request de `feature/sistema-chips-tablas` a `main` en el repo web. Al mergearlo, Render despliega y corre `prisma migrate deploy`, que crea las tablas del sistema de chips en producción.

Después del deploy, comprobar:
- `POST https://sistema-web-cap.onrender.com/api/sistema-chips/subida` sin token responde `401` (si responde `503`, faltan variables);
- en Neon, las tablas nuevas existen;
- la web sigue funcionando: login, registro, carreras.

## 7. Claves de respaldo de las cuentas existentes
Desde `backend/` del repo web, en la PC:
```bash
DATABASE_URL="<cadena de producción>" CLAVES_RESPALDO_SECRET="<el de producción>" npx tsx src/sistema-chips/claves/completarClaves.script.ts
```

## 8. Notebooks
- Generar el instalador desde `develop` de CAP, con todas las ramas de la sincronización mergeadas.
- En cada notebook nueva, activar con una cuenta de Administrador. Después del primer inicio de sesión, comprobar que el semáforo pasa a verde y que bajan las carreras.

## Si algo sale mal
- **Las notebooks no sincronizan bien:** sacar `BASE_LOCAL` en Render. Las notebooks que se activen después usan su base local sin sincronizar. A una notebook ya activada se le vuelve a hacer la activación.
- **La web tiene problemas después del merge:** revertir el merge en `main`. Las tablas nuevas quedan, pero la web no las usa. La branch de respaldo del paso 1 permite volver los datos al estado previo.
- **La replicación lógica** no se puede desactivar. Si se decide no seguir, se desconecta la instancia de PowerSync y se borra su replication slot, para que Neon vuelva a suspender la base por inactividad.
