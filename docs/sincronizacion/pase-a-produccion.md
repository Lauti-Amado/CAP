# Pase a producción de la sincronización

Lista ordenada para pasar a producción lo que se probó en `prueba-punta-a-punta.md`. Se coordina con el equipo de la web, porque toca su base de datos, su servicio en Render y su rama `main`. Cada paso dice dónde se hace.

## 0. Antes de empezar: el costo de la base en Neon (decisión del equipo)
Mientras PowerSync está conectado, Neon no suspende la base por inactividad: la replicación lógica la mantiene encendida.
- **Plan Free:** incluye 100 CU-hours por proyecto y por mes. La base más chica (0,25 CU) encendida todo el mes consume unas 180.
- **Al agotarse las horas:** Neon suspende la base hasta el mes siguiente. **La web entera queda sin base de datos**, no solo la sincronización.

**Decisión del equipo (30/12/2026): PowerSync bajo demanda, en el plan Free.** La instancia de PowerSync de producción se prende solo en los días de cada carrera (entrega de kits y carrera) y se apaga cuando todo está subido (ver "En cada carrera", más abajo).
- Una jornada con PowerSync prendido consume unas 6 CU-hours, con el tamaño fijo en 0,25 CU. Un evento de 3 días consume unas 18 de las 100 del mes.
- El plan Free de PowerSync desaprovisiona solo una instancia que pasa 7 días sin conexiones, así que apagarla entre carreras no choca con el plan.
- Si más adelante hay carreras muy seguidas o se necesita sincronizar todo el año, se pasa a un plan pago (en Neon, Launch, que cobra por uso) y se deja la instancia prendida.

Con esto el pase a producción se hace de una sola vez (pasos 1 a 8) y las notebooks trabajan con `BASE_LOCAL=powersync` desde la primera carrera real. Ninguna notebook llega a usarse con la base local de Prisma, así que no hace falta pasar datos de una base a la otra (el `.bak` que se guarda al cambiar de modo queda solo de respaldo).

**El merge de la web (paso 6) tiene que estar hecho antes de activar la primera notebook de producción**, porque la activación, la subida y las claves viven en la web. No hace falta antes: las pruebas se hacen contra la web local y el proyecto de pruebas.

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

Anotar la URL de la instancia. En **Computes > Edit** de Neon de producción, fijar el tamaño en **0.25 CU**, mínimo y máximo.

La instancia queda prendida hasta terminar el paso 8. Después se configura el workflow de `powersync-calendario.md`, que la apaga si no hay ninguna carrera cerca.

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
- En cada notebook nueva, activar con una cuenta de Administrador **mientras la instancia de PowerSync está prendida**: la primera bajada la necesita. Después del primer inicio de sesión, comprobar que el semáforo pasa a verde y que bajan las carreras.

## En cada carrera
Lo hace solo el workflow `PowerSync según el calendario` (`powersync-calendario.md`), que se configura al terminar el paso 8. Lo que hace, y lo que se puede hacer a mano desde Actions o desde el dashboard si falla:
1. **Antes de la entrega de kits** (por defecto, 5 días antes de la carrera): prende la instancia, que hace la descarga completa desde cero en unos segundos. Las notebooks se prenden con internet y se espera el semáforo verde: así bajan las inscripciones de la web.
2. **Durante el evento:** se trabaja normal, con o sin internet. Lo que se carga sin internet sube solo al volver la conexión.
3. **Después de la carrera** (por defecto, un día después): la desaprovisiona y borra el slot inactivo de PowerSync en Neon. Antes de ese momento, todas las notebooks tienen que haberse conectado con internet para subir lo pendiente.

Entre carreras, el semáforo de las notebooks queda sin conexión: es lo esperado. Las notebooks siguen funcionando con lo que ya tienen, y lo que se cargue en ese tiempo queda en cola hasta la próxima vez que se prenda la instancia.

**Regla:** una notebook nueva o reactivada se activa solo con la instancia prendida. Si hay que hacerlo entre carreras, se prende a mano desde Actions (`prender`); al día siguiente el workflow la vuelve a apagar.

## Si algo sale mal
- **Las notebooks no sincronizan bien:** sacar `BASE_LOCAL` en Render. Las notebooks que se activen después usan su base local sin sincronizar. A una notebook ya activada se le vuelve a hacer la activación.
- **La web tiene problemas después del merge:** revertir el merge en `main`. Las tablas nuevas quedan, pero la web no las usa. La branch de respaldo del paso 1 permite volver los datos al estado previo.
- **La replicación lógica** no se puede desactivar. Por sí sola no consume horas: lo que mantiene la base encendida es una instancia de PowerSync conectada. Si se decide no seguir, se desaprovisiona la instancia y se borra su replication slot, para que Neon vuelva a suspender la base por inactividad.
- **Se agotan las horas de Neon en un mes:** desaprovisionar la instancia enseguida, para que la web no se quede sin base. Las notebooks siguen funcionando sin conexión.
