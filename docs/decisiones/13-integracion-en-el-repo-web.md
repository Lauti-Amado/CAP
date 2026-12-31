# [13] - Integración dentro del repo web

- **Afecta:** backend, base de datos compartida y sistema web (repo `UTN-DS26-Grupo-1`)
- **Estado:** aceptado; en implementación

## Contexto y problemática
Las tareas de la web para la sincronización (servicio de PowerSync, endpoints de subida y de activación, tablas propias, claves de respaldo y fusión por DNI) estaban asignadas a quien desarrollaba la web. Ahora hay acceso al repo web y las hace el mismo equipo de este sistema. Había que decidir dónde va ese código para no mezclarlo con el de la web, cómo se alinea el schema compartido y dónde corre PowerSync.

Al revisar el repo web aparecieron dos cosas:
- De las tablas propias de la decisión [04], en la base web solo existe `Dorsal`.
- Algunas tablas compartidas tienen columnas distintas en cada base (por ejemplo, `Carrera.participantesMax` acá y `participantesMaximos` en la web).

## Decisión
- **Todo lo nuestro va en carpetas `sistema-chips`** dentro del backend de la web:
  - `backend/prisma/sistema-chips/`: los modelos y enums de las tablas propias.
  - `backend/src/sistema-chips/`: el código (rutas, controladores, servicios).

  Quedan dentro de las carpetas que el `docker-compose.yml` de la web ya monta (`backend/src` y `backend/prisma`), así que no hay que tocarlo.
- **En los archivos de la web se toca solo lo indispensable:**
  - En `prisma.config.ts`, `schema` pasa a apuntar a la carpeta `prisma`, porque Prisma no admite un schema repartido en archivos sin eso.
  - En cada modelo de la web que usa una tabla propia, se agrega una línea con la relación inversa, porque Prisma exige que una relación esté declarada en los dos modelos.
  - En `app.ts` se agrega una línea: `app.use("/api/sistema-chips", ...)`.
- **El schema de la web manda.** Las tablas compartidas se alinean a las columnas de la web, y es este sistema el que se adapta (ver `integracion/tablas-propias-en-web.md`).
- **Este sistema no mantiene `Carrera.participantesInscriptos`**, que es el contador de cupos de la web.
  - Las inscripciones presenciales se hacen el día de la carrera y la inscripción por la web ya está cerrada, así que no hay inscripciones simultáneas en los dos sistemas.
  - El cupo en la notebook se sigue controlando contando las inscripciones.
  - Si igual una persona queda inscripta por los dos lados, eso lo resuelve la fusión de personas por DNI (`integracion/fusion-persona-dni-web.md`).
- **`usuarioModificacionId` es solo de la web.** Esa columna guarda quién hizo el último cambio desde la web. Este sistema no la escribe y no la pisa: los cambios suben como `PATCH`, solo con las columnas que cambiaron. La trazabilidad de este sistema sigue en `RegistroModificacion` (decisión [07]).
- **El servicio de PowerSync es PowerSync Cloud, conectado a la base web en Neon**, sin Docker.
  - En Neon hay que activar la replicación lógica. Eso vale para todo el proyecto y no se puede deshacer.
  - Por eso las pruebas (cierre del spike) se hacen en un proyecto de Neon aparte, y no en una *branch* del de producción. Los pasos están en `sincronizacion/servicio-powersync-cloud.md`.
- **La documentación queda en este repo.** En el repo web solo va la implementación, con un README corto en cada carpeta `sistema-chips` que apunta a esta documentación.

## Confirmaciones hechas sobre el código de la web
- **`passwordHash` se genera con bcrypt** (`bcrypt.hash`, 10 rondas, es decir hashes `$2b$`). El login de las notebooks (`bcrypt.compare`) acepta esas contraseñas.
- **La web firma y lee solo su propia cookie `token`**, con su propio `JWT_SECRET`, y nunca lee la sesión de las notebooks. Lo único que se comparte es `POWERSYNC_JWT_SECRET`.
- **`Persona.dni` se valida con `/^\d{7,8}$/`**, al registrarse y al editar. Falta revisar en Neon que no haya DNI viejos guardados con otro formato.

## Consecuencias
- Las bases de desarrollo que ya existían tienen que recrearse con `npm run prisma:migrate-reset`, porque `Afiliacion` pasa a exigir una compra y un precio.
- Después de la integración, el contador `participantesInscriptos` de la web puede quedar desactualizado con respecto a las inscripciones presenciales de una carrera ya hecha. No afecta a nada, porque la inscripción por la web de esa carrera ya está cerrada.
- Cualquier cambio de columnas en una tabla compartida sigue coordinándose entre los dos repos (decisión [04]).
- **Costo de Neon:** mientras PowerSync está conectado, Neon no suspende la base por inactividad. En el plan Free (100 CU-hours por proyecto y por mes), la base más chica encendida todo el mes consume unas 180, y al agotarse Neon suspende la base de la web hasta el mes siguiente. Decisión del equipo (30/12/2026): se sigue en el plan Free y PowerSync se usa bajo demanda. La instancia de producción se prende solo en los días de cada carrera y se apaga cuando todo está subido. Así se pasa a producción completo, con `BASE_LOCAL=powersync` desde la primera carrera real (`sincronizacion/pase-a-produccion.md`, paso 0 y "En cada carrera").
- Entre carreras las notebooks no sincronizan; trabajan con lo que ya bajaron.
- Una notebook nueva o reactivada solo se activa con la instancia prendida.
- El prendido y apagado lo hace un workflow diario de GitHub Actions según el calendario de carreras de la web (`sincronizacion/powersync-calendario.md`).
- Si hace falta sincronizar todo el año, se pasa a un plan pago.
