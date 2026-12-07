# Inventario y estrategia de la capa de escritura local

Complementa la decisión [03] (opción A: Prisma solo lee; las escrituras de la base local pasan por el SDK de PowerSync) y `restricciones-locales.md`. Este documento lista **todas** las escrituras que hoy hace el backend, para migrarlas de a una.

Fuente: búsqueda de `.create(`, `.createMany(`, `.update(`, `.updateMany(`, `.upsert(`, `.delete(` y `.deleteMany(` sobre `prisma` y `tx` en `backend/src`. No hay `$executeRaw` ni `$queryRaw`.

## Resumen
- **64 escrituras directas en 13 services** (63 previas a la trazabilidad, más `registroModificacion.createMany`).
- **5 escrituras anidadas** que hay que separar en inserts con el `id` del padre: `ejecucion.upsert` (2, en `carreraEstado`), `comprobante.create` dentro de `compra.create` (1, en `inscripcionGestion`), y los `upsert` de contacto de emergencia (2, ya contados como `persona.upsert`).
- **22 usos de `$transaction` en 10 services.** Pasan a `writeTransaction`.
- **`prisma/seed.ts`: 33 escrituras**, a rediseñar junto con la creación de la base local (decisión [03]).
- Fuera de `services/` no hay escrituras a la base: los `delete` que aparecen en middlewares y listeners son de `Map` en memoria.
- **Dependen del conteo de filas afectadas:** `claveRespaldo.consumir` (`count !== 1`) y `clasificacion.sincronizarPendientes` (`count` y error `P2002`). Son los dos casos críticos de la regla "usar `RETURNING`".
- `personaFusion.service.ts` solo lee: su ejecutor de escrituras todavía no existe y entra en esta misma capa.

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
Oleada: orden de migración propuesto (ver estrategia).

| Oleada | Ubicación | Función | Tabla | Operación | Observaciones |
|---|---|---|---|---|---|
| 1 | `certificados.service.ts:30` | `obtenerInscripcion` | `certificadoCarrera` | `upsert` | Unique `inscripcionId`. Hoy es un upsert de Prisma: pasa a `INSERT ... ON CONFLICT` o lectura previa (T). |
| 1 | `certificados.service.ts:37` | `obtenerInscripcion` | `certificadoCarrera` | `upsert` | Unique `inscripcionId`. Hoy es un upsert de Prisma: pasa a `INSERT ... ON CONFLICT` o lectura previa (T). |
| 1 | `lecturaHuerfana.service.ts:14` | `registrarLecturaHuerfana` | `lecturaHuerfana` | `create` | Se llama por cada lectura RFID sin chip: es la ruta más frecuente. Evaluar impacto en la cola de subida. |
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
| 2 | `usuarioGestion.service.ts:66` | `actualizarRoles` | `usuarioRol` | `createMany` |  |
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
| 3 | `dorsal.service.ts:124` | `desvincularChip` | `chip` | `delete` | **Cascada manual:** borrar antes las `LecturaRFID` del chip en la misma transacción. |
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

## Estrategia

### 1. Un único módulo de escritura
Se crea `backend/src/db/escritura.ts` con un contrato mínimo que los services usan en lugar de `tx.modelo.*`:

- `transaccion(fn)`: envuelve `writeTransaction` del SDK y le pasa un contexto con las mismas lecturas y escrituras.
- `insertar(tabla, fila)`: completa `id` (UUID, o el determinístico que se le pase), `fechaHoraCreacion` y `fechaHoraModificacion`, y convierte los tipos.
- `actualizar(tabla, id, cambios)`: completa `fechaHoraModificacion` y devuelve la fila con `RETURNING`.
- `eliminar(tabla, id)`: devuelve si borró algo con `RETURNING`.
- `ahora`: se inyecta como parámetro para poder testear sin reloj.

Los defaults de negocio (`estado`, `activa`, `stock`...) viven en un mapa por tabla dentro de ese módulo, derivado de `schema.prisma`, de modo que haya un solo lugar donde mantenerlos.

### 2. Migración por oleadas, un service por commit
Se migra por riesgo creciente, y cada oleada es una rama que deja el sistema funcionando:

| Oleada | Services | Motivo |
|---|---|---|
| 1 | `registroModificacion`, `lecturaHuerfana`, `plantillaCertificado`, `certificados` | Sin FKs ni relaciones o muy aisladas. Valida el módulo, los tipos y los defaults. `registroModificacion` primero porque lo usan todos los demás |
| 2 | `categoria`, `resultadoCategoria`, `usuarioGestion`, `claveRespaldo` | Borrar y recrear conjuntos; `claveRespaldo.consumir` es el primer caso que depende de `RETURNING` |
| 3 | `dorsal`, `entregaKit`, `clasificacion`, `carreraEstado` | Núcleo de la carrera. Cascada manual de `chip.delete` y escrituras anidadas de `EjecucionCarrera` |
| 4 | `inscripcionGestion` | El más grande (25 escrituras, 5 transacciones, escrituras anidadas y fusión de personas). Se hace al final, con el módulo ya probado |

`seed.ts` y la creación de la base local en desarrollo se rediseñan antes de la oleada 2, porque Prisma Migrate deja de crear la base.

### 3. Pruebas
- Reglas puras: ya cubiertas con `node:test`.
- Por cada oleada: un test del módulo de escritura contra una base real de PowerSync en modo local (sin `connect()`), como en el spike. Debe cubrir tipos, defaults, `RETURNING` y que la fila entra a la cola de subida (`getNextCrudTransaction`).
- Casos críticos a cubrir sí o sí: doble `consumir` de una clave, `sincronizarPendientes` repetido, `chip.delete` con lecturas, `deshacerEntrega`.

### 4. Qué no se resuelve acá
- Verificaciones 8, 9 y 10 de la decisión [03] (requieren el servicio de sync).
- Política de conflicto de las restricciones marcadas S: ver `restricciones-locales.md` y `fusion-persona-dni-web.md`.
- Ejecutor de la fusión de personas.
- Escritura automática de resultados desde RFID (sin usuario): decisión [07].

## Puntos a decidir antes de la oleada 1
- **Cómo se genera el id determinístico (D)** para `Clasificacion`, `UsuarioRol` y `Dorsal`: UUIDv5 sobre qué clave natural. Cambia el valor del `id`, no la lógica de negocio.
- **Si `lecturaHuerfana` escribe una fila por lectura** a la cola de subida o se agrupa. Hoy es una fila por lectura.
