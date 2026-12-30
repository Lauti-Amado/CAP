# Tablas propias del sistema de clasificaciones alojadas en la web

Complementa la decisión [04]. El schema de Prisma es **compartido** entre la web y este sistema: todas las tablas existen en ambas bases con las mismas columnas y restricciones. La definición está en `backend/prisma/schema.prisma` y no se repite acá.

## Tablas que escribe este sistema y la web solo aloja

| Tabla | Qué guarda |
|---|---|
| `Dorsal`, `Chip`, `LecturaRFID`, `LectorRFID`, `LecturaHuerfana` | Dorsales, chips y lecturas RFID generados durante la carrera. `Chip.numero` es el código EPC (decisión [06]) y `LecturaHuerfana` guarda las lecturas sin chip asociado |
| `EjecucionCarrera` | Hora real de inicio y fin de la carrera (decisión [02]) |
| `PlantillaCertificado` | Plantillas de certificado. Incluye `textoMarcaDeAgua` (texto, por defecto `CAP`) y `bloques` (texto con JSON, por defecto `[]`): firmas dibujadas y textos del pie (decisión [10]). La web debe tener ambas columnas |
| `ClaveRespaldo`, `UsoClaveRespaldo` | Claves de ingreso de contingencia (decisión [05]) |
| `RegistroModificacion` | Trazabilidad de las modificaciones manuales: una fila por campo cambiado, con usuario, fecha y hora, valor anterior y valor nuevo (decisión [07]) |

La web **no usa** `EjecucionCarrera` en su lógica: la aloja para que quede el registro de la hora real y para que todos los equipos puedan descargarla. `clasificacion.service.ts` la lee para calcular tiempos.

## Reglas para la web
- Los `id` (UUID) y las fechas (`fechaHora*`) los envía el sistema local: no depender de defaults de la base.
- Una operación recibida con un `id` ya existente debe tratarse como actualización, sin error: la cola de subida es bloqueante y un rechazo frena todo lo posterior.
- La web no borra ni modifica estas filas por su cuenta. La excepción es `ClaveRespaldo`: la web crea las claves al asignar el rol de Clasificador (ver `claves-respaldo-web.md`), y el sistema local cambia su estado, registra los usos y repone o regenera claves.
- Las restricciones (`UNIQUE`, FKs, cascadas) se hacen cumplir en la base web: es la única que las garantiza entre varios equipos.
- Cualquier cambio de columnas se hace en el schema compartido y debe coordinarse entre ambos sistemas.
- `ClaveRespaldo`: ver `claves-respaldo-web.md`. La web debe aceptar y conservar `claveCifrada` cuando la sube un equipo local.
## Dónde van en el repo web
Ver la decisión [13]. En el repo `UTN-DS26-Grupo-1`:
- **Modelos y enums de las tablas propias:** `backend/prisma/sistema-chips/*.prisma`. `Dorsal` ya existe en la web y no se mueve.
- **Relaciones inversas:** en cada modelo de la web que usa una tabla propia (son `Dorsal` → `Chip`, `Carrera` → `EjecucionCarrera` y `Usuario` → `ClaveRespaldo` y `RegistroModificacion`) se agrega una sola línea. Prisma lo exige.
- **Migración:** se genera con `prisma migrate dev` de la web, en su carpeta `backend/prisma/migrations`, como cualquier otra.
- **Lo único que cambia en `prisma.config.ts`** es `schema`, que pasa a apuntar a la carpeta `prisma`.

## Columnas de las tablas compartidas que vienen de la web
El schema local se alineó con el de la web (decisión [13]). La migración es `20261230000000_alinear_schema_web`.

| Tabla | Columnas | Qué hace este sistema |
|---|---|---|
| `Carrera` | `participantesMaximos` (antes `participantesMax`) y `participantesInscriptos` | Usa `participantesMaximos` como cupo y lo compara contra las inscripciones que cuenta. No mantiene `participantesInscriptos`, que es el contador de la web |
| `Carrera`, `Clasificacion`, `Resultado`, `Inscripcion`, `EntregaKit`, `Equipo`, `Compra`, `DetalleCompra`, `Producto`, `ProductoVariante` | `usuarioModificacionId` | No la escribe. Su trazabilidad está en `RegistroModificacion` (decisión [07]) |
| `Producto`, `ProductoVariante` | `fechaHoraCreacion` y `fechaHoraModificacion`; `Producto.imagenUrl` (obligatoria) | Completa las fechas como en el resto de las tablas (`db/tablas.ts`). La reposición de stock en la fusión de personas también actualiza `fechaHoraModificacion` |
| `Afiliacion` | `imagenUrl`, `precioAfiliacionId` e `idDetalleCompra` (las dos últimas, obligatorias) | Solo la lee. En la web la afiliación es una compra con su precio, y así la arma el seed |
| `PrecioAfiliacion` | Tabla nueva | No la usa ni la descarga |
| `AptoMedico` | `archivoUrl` | No la usa |
| `Compra` | `estado` sin valor por defecto y el estado `Borrador` | Siempre manda el estado (`Pagada` en las inscripciones presenciales). `Borrador` lo usa solo la web |
