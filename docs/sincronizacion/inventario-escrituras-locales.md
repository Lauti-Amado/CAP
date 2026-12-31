# Inventario y estrategia de la capa de escritura local

Complementa la decisión [03] (opción A: Prisma solo lee; las escrituras de la base local pasan por el SDK de PowerSync) y `restricciones-locales.md`. Este documento listó **todas** las escrituras que hacía el backend para migrarlas de a una. **La migración está completa** (ver "Oleadas de la etapa 1"): el inventario queda como registro, y sus números de línea son los de antes de migrar.

Fuente: búsqueda de `.create(`, `.createMany(`, `.update(`, `.updateMany(`, `.upsert(`, `.delete(` y `.deleteMany(` sobre `prisma` y `tx` en `backend/src`. No hay `$executeRaw` ni `$queryRaw`.

## Resumen
- **70 escrituras directas en 15 services** (63 previas a la trazabilidad, más `registroModificacion.createMany`, el `usuario.update` de `usuarioGestion.cambiarEstado` y las dos de `lecturaRFID`).
- **5 escrituras anidadas** que hay que separar en inserts con el `id` del padre: `ejecucion.upsert` (2, en `carreraEstado`), `comprobante.create` dentro de `compra.create` (1, en `inscripcionGestion`), y los `upsert` de contacto de emergencia (2, ya contados como `persona.upsert`).
- **22 usos de `$transaction` en 10 services.** Pasan a `writeTransaction`.
- **`prisma/seed.ts`: 33 escrituras**, a rediseñar junto con la creación de la base local (decisión [03]).
- Fuera de `services/` no hay escrituras a la base: los `delete` que aparecen en middlewares y listeners son de `Map` en memoria.
- **Dependen del conteo de filas afectadas:** `claveRespaldo.consumir` (`count !== 1`) y `clasificacion.sincronizarPendientes` (`count` y error `P2002`). Son los dos casos críticos de la regla "usar `RETURNING`".

## Qué cambia en cada escritura
Toda escritura pasa de `tx.modelo.operacion({...})` a SQL parametrizado sobre el SDK. Hay que resolver siempre lo mismo:

1. **Defaults y `@updatedAt`.** Las vistas no los completan. Hay que enviar `id` (UUID), `fechaHoraCreacion` y `fechaHoraModificacion`, y los `@default` de negocio. Modelos escritos con defaults: `AptoMedico` (`aprobado`, `fechaCreacion`), `Carrera` (`estado`), `Clasificacion` (`estado`), `ClaveRespaldo` (`estado`), `Compra` (`estado`), `EntregaKit` (`fechaHoraEntrega`), `Inscripcion` (`estado`), `PlantillaCertificado` (`activa`, `esquinasRedondeadas`, `sombras`, `marcaDeAgua`), `ProductoVariante` (`stock`), `UsoClaveRespaldo` (`fechaHoraUso`), más los `fechaHora*` de `CertificadoCarrera`, `DetalleCompra`, `Equipo`, `Persona` y `Resultado`.
2. **Tipos.** `DateTime` a texto ISO, `Boolean` a `0/1`, enums a texto.
3. **Lecturas dentro de la transacción.** Hoy hay 35 lecturas `tx.*.find*/count` dentro de las transacciones de escritura (más 2 en `personaFusion`, que reciben el `tx`). Prisma no ve los cambios no confirmados de una `writeTransaction` del SDK, así que **toda lectura que decide una escritura (los chequeos T) se hace con el mismo `tx` del SDK**, no con Prisma. Las lecturas posteriores al commit sí pueden volver a Prisma (verificación 3 de la decisión [03]).
4. **Respuestas armadas con `include`.** Varios services devuelven el resultado de un `create` con `include`. Pasan a escribir y luego releer con Prisma fuera de la transacción.
5. **Unicidad y FKs.** Se reemplazan según las estrategias T, S y D de `restricciones-locales.md`.
6. **Conteos.** `UPDATE`/`DELETE` que necesiten saber si cambió una fila usan `RETURNING`.
7. **Trazabilidad.** `registrarModificacion` recibe el `tx` del SDK y escribe en la misma `writeTransaction`.

## Inventario
Oleada: orden de migración al módulo de escritura (ver estrategia).

| Oleada | Ubicación | Función | Tabla | Operación | Observaciones |
|---|---|---|---|---|---|
| 1 | `certificados.service.ts:30` | `obtenerInscripcion` | `certificadoCarrera` | `upsert` | Unique `inscripcionId`. Hoy es un upsert de Prisma: pasa a `INSERT ... ON CONFLICT` o lectura previa (T). |
| 1 | `certificados.service.ts:37` | `obtenerInscripcion` | `certificadoCarrera` | `upsert` | Unique `inscripcionId`. Hoy es un upsert de Prisma: pasa a `INSERT ... ON CONFLICT` o lectura previa (T). |
| 1 | `lecturaHuerfana.service.ts:14` | `registrarLecturaHuerfana` | `lecturaHuerfana` | `create` | Se llama por cada lectura RFID sin chip: es la ruta más frecuente. Evaluar impacto en la cola de subida. |
| 1 | `lecturaRFID.service.ts:30` | `registrarLecturaRFID` | `lecturaRFID` | `createMany` | Nace con `escribir()`. Pasadas de la CloudBox de chips asociados a un dorsal, de a lotes como las huérfanas. Id determinístico (EPC + hora); antes de insertar se descartan las que ya existen. |
| 1 | `lecturaRFID.service.ts:54` | `asegurarLectorRFID` | `lectorRFID` | `create` | Nace con `escribir()` y `enCola()`. Crea la fila de la CloudBox con la primera pasada (no al conectar), con id determinístico. |
| 1 | `plantillaCertificado.service.ts:18` | `crear` | `plantillaCertificado` | `create` |  |
| 1 | `plantillaCertificado.service.ts:23` | `actualizar` | `plantillaCertificado` | `update` |  |
| 1 | `plantillaCertificado.service.ts:30` | `activar` | `plantillaCertificado` | `updateMany` | Desactiva las demás. Debe ser una sola transacción con el `update` siguiente. |
| 1 | `plantillaCertificado.service.ts:31` | `activar` | `plantillaCertificado` | `update` |  |
| 1 | `plantillaCertificado.service.ts:43` | `eliminar` | `plantillaCertificado` | `delete` |  |
| 1 | `registroModificacion.service.ts:31` | `registrarModificacion` | `registroModificacion` | `createMany` | Se escribe siempre dentro de la transacción del cambio. Es **el punto único**: migra primero (ver estrategia). |
| 2 | `categoria.service.ts:66` | `crear` | `categoria` | `create` |  |
| 2 | `categoria.service.ts:108` | `actualizar` | `criterioCategoria` | `deleteMany` |  |
| 2 | `categoria.service.ts:112` | `actualizar` | `categoria` | `update` |  |
| 2 | `categoria.service.ts:152` | `eliminar` | `categoria` | `delete` | Sin cascada: debe bloquear si hay `ResultadoCategoria` o `CriterioCategoria` (T). |
| 2 | `claveRespaldo.service.ts:91` | `crearClaves` | `claveRespaldo` | `createMany` | Unique `claveHash` (S). |
| 2 | `claveRespaldo.service.ts:132` | `consumir` | `claveRespaldo` | `updateMany` | **Depende de `count !== 1`** para evitar doble uso. Con vistas: `UPDATE ... RETURNING`. |
| 2 | `claveRespaldo.service.ts:138` | `consumir` | `usoClaveRespaldo` | `create` | Tabla sin stream de descarga para el Clasificador (verificación 9 de la decisión [03], pendiente). |
| 2 | `claveRespaldo.service.ts:151` | `reemplazar` | `claveRespaldo` | `updateMany` |  |
| 2 | `claveRespaldo.service.ts:155` | `reemplazar` | `claveRespaldo` | `createMany` | Unique `claveHash` (S). Anula las disponibles y crea un juego nuevo. |
| 2 | `resultadoCategoria.service.ts:112` | `guardar` | `resultadoCategoria` | `deleteMany` | Borra y recrea el conjunto: con la cola FIFO conviene `DELETE` + inserts en una sola `writeTransaction`. |
| 2 | `resultadoCategoria.service.ts:120` | `guardar` | `resultadoCategoria` | `createMany` |  |
| 2 | `usuarioGestion.service.ts:62` | `actualizarRoles` | `usuarioRol` | `deleteMany` | Borra y recrea roles. Unique `usuarioId + rolAdministrativoId` (T + D). |
| 2 | `usuarioGestion.service.ts:66` | `actualizarRoles` | `usuarioRol` | `createMany` | En la misma transacción crea un juego de claves si la cuenta pasa a poder usarlas, o anula las disponibles si deja de poder (`crearJuegoDeClaves` y `anularClavesDisponibles`, como en `cambiarEstado`). |
| 2 | `usuarioGestion.service.ts:108` | `cambiarEstado` | `usuario` | `update` | Nace con `escribir()`. En la misma transacción anula las claves disponibles o crea un juego nuevo (`anularClavesDisponibles` y `crearJuegoDeClaves` de `claveRespaldo.service`, las mismas escrituras que `reemplazar`). Sube a la web como `PATCH` de `Usuario.estado`. |
| 3 | `carreraEstado.service.ts:21` | `iniciar` | `carrera` | `update` | Escritura anidada `ejecucion.upsert` (EjecucionCarrera, unique `carreraId`). Antes lee `carrera.count` (una sola carrera En_curso). |
| 3 | `carreraEstado.service.ts:65` | `finalizar` | `clasificacion` | `updateMany` | Masiva: pasa a estado final las clasificaciones de la carrera. Usa `RETURNING` si hace falta el conteo. |
| 3 | `carreraEstado.service.ts:70` | `finalizar` | `carrera` | `update` | Escritura anidada `ejecucion.upsert`. |
| 3 | `clasificacion.service.ts:84` | `sincronizarPendientes` | `clasificacion` | `createMany` | **Depende del conteo** y del error `P2002` (unique `inscripcionId`). Reemplazar por chequeo previo (T) y `id` determinístico (D). |
| 3 | `clasificacion.service.ts:177` | `cambiarEstado` | `clasificacion` | `update` |  |
| 3 | `clasificacion.service.ts:282` | `registrarResultado` | `resultado` | `upsert` | Unique `clasificacionId`. Registra trazabilidad en la misma transacción. |
| 3 | `clasificacion.service.ts:287` | `registrarResultado` | `clasificacion` | `update` |  |
| 3 | `dorsal.service.ts:43` | `obtenerOCrearDorsal` | `dorsal` | `create` | `Dorsal.numero` sin `@unique`: hoy lo controla el service. Candidato a D. |
| 3 | `dorsal.service.ts:54` | `asociarChip` | `chip` | `update` | Unique `numero` y `dorsalId` (T + S). |
| 3 | `dorsal.service.ts:56` | `asociarChip` | `chip` | `create` | Unique `numero` y `dorsalId` (T + S). |
| 3 | `dorsal.service.ts:79` | `crear` | `dorsal` | `create` |  |
| 3 | `dorsal.service.ts:96` | `cargarInventario` | `dorsal` | `create` |  |
| 3 | `dorsal.service.ts:124` | `desvincularChip` | `chip` | `delete` | Sin cascada manual: el service rechaza borrar un chip que tiene lecturas (ver notas de la oleada 3). |
| 3 | `entregaKit.service.ts:114` | `entregarKit` | `entregaKit` | `create` | Unique `inscripcionId` (T + S). Registra trazabilidad. |
| 3 | `entregaKit.service.ts:118` | `entregarKit` | `inscripcion` | `update` |  |
| 3 | `entregaKit.service.ts:172` | `deshacerEntrega` | `entregaKit` | `delete` | Registra trazabilidad. |
| 3 | `entregaKit.service.ts:173` | `deshacerEntrega` | `inscripcion` | `update` |  |
| 4 | `inscripcionGestion.service.ts:146` | `cargarAptoMedico` | `aptoMedico` | `create` |  |
| 4 | `inscripcionGestion.service.ts:194` | `obtenerOCrearEquipo` | `equipo` | `create` |  |
| 4 | `inscripcionGestion.service.ts:210` | `obtenerOCrearCorredor` | `persona` | `upsert` | Unique `dni`. Política de fusión: `fusion-persona-dni-web.md` (T + S). |
| 4 | `inscripcionGestion.service.ts:220` | `obtenerOCrearCorredor` | `corredor` | `update` |  |
| 4 | `inscripcionGestion.service.ts:225` | `obtenerOCrearCorredor` | `persona` | `upsert` | Unique `dni`. Política de fusión: `fusion-persona-dni-web.md` (T + S). |
| 4 | `inscripcionGestion.service.ts:231` | `obtenerOCrearCorredor` | `persona` | `create` | Unique `dni` (T + S). |
| 4 | `inscripcionGestion.service.ts:240` | `obtenerOCrearCorredor` | `corredor` | `create` | Unique `personaId` (T + S). |
| 4 | `inscripcionGestion.service.ts:327` | `crear` | `productoVariante` | `update` | Descuenta stock. Con sync, dos equipos pueden vender el último (S). |
| 4 | `inscripcionGestion.service.ts:342` | `crear` | `compra` | `create` | Escritura anidada `comprobante.create` (unique `compraId`). |
| 4 | `inscripcionGestion.service.ts:361` | `crear` | `detalleCompra` | `create` |  |
| 4 | `inscripcionGestion.service.ts:371` | `crear` | `detalleCompra` | `create` |  |
| 4 | `inscripcionGestion.service.ts:393` | `crear` | `inscripcion` | `update` | Reactiva una inscripción anulada del mismo corredor. |
| 4 | `inscripcionGestion.service.ts:394` | `crear` | `inscripcion` | `create` | Unique `idDetalleCompra` e `idCorredor + idCarrera` (T + S). |
| 4 | `inscripcionGestion.service.ts:399` | `crear` | `aptoMedico` | `create` |  |
| 4 | `inscripcionGestion.service.ts:439` | `anular` | `productoVariante` | `update` | Repone stock. |
| 4 | `inscripcionGestion.service.ts:444` | `anular` | `compra` | `update` |  |
| 4 | `inscripcionGestion.service.ts:447` | `anular` | `inscripcion` | `update` |  |
| 4 | `inscripcionGestion.service.ts:544` | `modificar` | `persona` | `update` |  |
| 4 | `inscripcionGestion.service.ts:553` | `modificar` | `persona` | `upsert` |  |
| 4 | `inscripcionGestion.service.ts:559` | `modificar` | `corredor` | `update` |  |
| 4 | `inscripcionGestion.service.ts:570` | `modificar` | `aptoMedico` | `create` |  |
| 4 | `inscripcionGestion.service.ts:583` | `modificar` | `inscripcion` | `update` |  |
| 4 | `inscripcionGestion.service.ts:595` | `modificar` | `detalleCompra` | `update` |  |
| 4 | `inscripcionGestion.service.ts:599` | `modificar` | `compra` | `update` |  |
| 4 | `inscripcionGestion.service.ts:600` | `modificar` | `comprobante` | `updateMany` | Actualiza el monto del comprobante. |
| 4 | `pagoInscripcion.service.ts:43` | `confirmarPagoPresencial` | `compra` | `update` | Pasa a `Pagada` y a `Pago_presencial`. Si era una compra web, la web puede pisarla (ver decisión [11]). |
| 4 | `pagoInscripcion.service.ts:44` | `confirmarPagoPresencial` | `comprobante` | `create` | Unique `compraId` (T + S). |
| 4 | `pagoInscripcion.service.ts:51` | `confirmarPagoPresencial` | `inscripcion` | `update` | De `En_proceso` a `Pagada`. Registra trazabilidad. |

## Estrategia

### 1. Un único módulo de escritura, con el ejecutor intercambiable
`backend/src/db/escritura.ts` es la única puerta de escritura. Los services dejan de usar `tx.modelo.*` y llaman a `insertar`, `insertarVarias`, `actualizar`, `actualizarDonde`, `eliminar` y `eliminarDonde`. El módulo:

- completa `id` (UUID, o el determinístico que se le pase), las fechas (`@default(now())` y `@updatedAt`) y los defaults de negocio, según `backend/src/db/tablas.ts`;
- convierte los tipos (`Date` a texto ISO con `+00:00`, `Boolean` a `0/1`);
- confirma las filas afectadas con `RETURNING`.

`tablas.ts` se deriva de `schema.prisma` y un test falla si dejan de coincidir.

El SQL se ejecuta a través de un `Ejecutor`, y hay dos: `ejecutorPrisma.ts`, que usa la conexión y la transacción del cliente de Prisma sobre las tablas reales, y `ejecutorPowerSync.ts`, que escribe con el SDK. `escribir()` (`db/transaccion.ts`) elige uno según `BASE_LOCAL`, así que los services no cambian.

### 2. Por qué no se migra "service por service" contra PowerSync
La base local solo puede ser de uno: si PowerSync crea sus vistas, todas las tablas pasan a ser vistas y Prisma deja de poder escribir en cualquiera (decisión [03], verificaciones 6 y 11). Por eso la migración se hace en dos etapas:

1. **Los services pasan al módulo de escritura**, con el ejecutor de Prisma. El sistema sigue funcionando en cada commit.
2. **Se cambia el ejecutor** a PowerSync junto con la creación de la base local (esquema de PowerSync derivado de `schema.prisma`), el seed y el aplicador de migraciones de Electron. Las lecturas que deciden una escritura (chequeos T) pasan a hacerse con el `tx` del SDK.

### 3. Oleadas de la etapa 1
Se migra por riesgo creciente, un service por commit:

| Oleada | Services | Estado |
|---|---|---|
| 1 | `registroModificacion`, `lecturaHuerfana`, `plantillaCertificado`, `certificados` | hecha |
| 2 | `categoria`, `resultadoCategoria`, `usuarioGestion`, `claveRespaldo` | hecha |
| 3 | `dorsal`, `entregaKit`, `clasificacion`, `carreraEstado` | hecha |
| 4 | `inscripcionGestion` | hecha |

`claveRespaldo.consumir` es el primer caso que dependía del conteo: se resolvió con `actualizarDonde`, que devuelve las filas realmente cambiadas. `categoria.eliminar` ahora borra primero los criterios, porque la base los protegía con `ON DELETE RESTRICT` y la cascada no existe sobre las vistas.

**Las dos etapas están completas:** ninguna escritura de `backend/src` usa `prisma.*` o `tx.*` directamente, el ejecutor de PowerSync existe (`db/ejecutorPowerSync.ts`) y el seed tiene su versión para PowerSync (`prisma/seed-powersync.ts`). Las oleadas de este documento no son las mismas que las de `plan-migracion-services.md`: acá se ordenaron por escrituras y allá por lecturas dentro de la transacción.

Notas de la oleada 4:
- Las escrituras anidadas se separaron en inserts con el id del padre (`Compra` y su `Comprobante`).
- `decrement` e `increment` del stock pasan a leer el valor actual y escribir el resultado, con un mapa que acumula lo ya escrito si una variante aparece en más de una línea. Con dos equipos vendiendo el último producto sin conexión, el conflicto es de la política S (restricciones-locales.md), no de esta capa.
- `Persona` busca por DNI antes de escribir (`guardarPersona`). Mantiene ids aleatorios: la unificación entre equipos la resuelve la fusión por DNI (`fusion-persona-dni-web.md`).

Notas de la oleada 3:
- `chip.delete` no necesitó cascada manual: `desvincularChip` ya rechazaba el borrado si el chip tenía lecturas.
- `sincronizarPendientes` vuelve a mirar qué clasificaciones faltan dentro de la transacción y, si otra request ganó la carrera, reconoce el error de unicidad con `esViolacionDeUnicidad` (reemplaza el código `P2002` de Prisma).
- Los upserts de `Resultado` y `EjecucionCarrera` se resuelven con la lectura previa de la misma transacción.
- Los servicios que devolvían un DTO armado dentro de la transacción ahora devuelven solo el id y releen con Prisma al confirmar. Así, al cambiar de ejecutor, no queda ninguna lectura que dependa de ver escrituras sin confirmar.
- Escrituras agregadas después de la migración: `clasificacion.importarResultados` (importación desde Excel) escribe `Resultado` y `Clasificacion` con `escribir()` y `enCola()`, con ids determinísticos y trazabilidad, igual que `registrarResultado`.

### 4. Decisiones tomadas
- **Ids determinísticos (D):** UUIDv5 sobre la clave natural (`db/ids.ts`, `idDeterministico`), para `Clasificacion` (`inscripcionId`), `UsuarioRol` (`usuarioId + rolAdministrativoId`), `Dorsal` (`numero`), `LecturaRFID` (EPC + hora) y `LectorRFID` (`codigoLector` de `rfid.json`). `UsuarioRol` ya lo usa; `Clasificacion`, `Dorsal`, `Resultado` y `EjecucionCarrera` también (oleada 3).
- **`LecturaHuerfana`:** una fila por lectura, guardadas de a lotes en una sola operación (`bufferEscritura.ts`: hasta 50 lecturas o ~1 s). Al apagar la aplicación se vacía el buffer. Si el guardado falla se reintenta, con un tope de 5000 pendientes. `LecturaRFID` se guarda igual (`lecturaRFID.service.ts`), y antes de insertar descarta las que ya están, porque la misma pasada puede llegar dos veces (`REWIND` u otra notebook).

### 5. Pruebas
- `tests/escritura.test.ts`: el módulo contra una base SQLite con las migraciones reales (tipos, defaults, `RETURNING`, lotes, inyección de nombres) y la coincidencia de `tablas.ts` con `schema.prisma`.
- `tests/escritura.prisma.test.ts`: lo que escribe el módulo lo lee Prisma con los tipos correctos, los filtros de fecha funcionan y la escritura respeta `$transaction`. Requiere `npx prisma generate`.
- `tests/bufferEscritura.test.ts`: lotes, tiempo de espera, orden y reintentos.
- Los escenarios de cada service corren completos en los dos modos (`tests/*.prisma.test.ts` y `tests/*.powersync.test.ts`, con `tests/helpers/`).
- Casos críticos cubiertos: doble `consumir` de una clave (`escritura.test.ts`), `sincronizarPendientes` repetido en paralelo (`escenarioCarrera`), y desvincular un chip y deshacer una entrega (`escenarioOleada2`). Falta un test del rechazo al desvincular un chip que tiene lecturas.

### 6. Qué no se resuelve acá
- Verificaciones 8, 9 y 10 de la decisión [03] (requieren el servicio de sync).
- Política de conflicto de las restricciones marcadas S: la de las Personas con el mismo DNI ya está resuelta (`fusion-persona-dni-web.md`, fusión manual del Administrador); las demás (stock, entrega de kit, clave repetida entre equipos) dependen de cómo responda la web a un rechazo (`subida-powersync-web.md`) y se detallan en `restricciones-locales.md`.
- Escritura automática de resultados desde RFID (sin usuario): decisión [07].