# Plan de migración de los services a `escribir()`

Paso 4 de la etapa 2 ([08]). Objetivo: que ningún service dependa de `prisma.$transaction` para escribir, para poder usar `BASE_LOCAL=powersync` (decisión [03]: Prisma solo lee, el SDK escribe).

## Punto de partida (relevado)
- **Ya no queda ninguna escritura directa de Prisma** (`create`, `update`, `delete`...) fuera de la capa de escritura: todas pasan por `ejecutorDe(tx)` (`db/escritura.ts`).
- Lo que falta es cambiar el contenedor: `prisma.$transaction(async (tx) => { ... ejecutorDe(tx) ... })` pasa a `escribir(async (ejecutor) => { ... })`.
- El obstáculo real son las **lecturas hechas con `tx.<modelo>.find...` dentro de la transacción**: con PowerSync, Prisma no ve lo que se escribió en una `writeTransaction` hasta que se confirma. Esas lecturas se mueven **antes** de `escribir`, o pasan a `ejecutor.consultar(sql)` si deben ver lo escrito en la misma transacción.

## Patrón por operación
1. `enCola(async () => { ... })` envuelve la operación completa (no se anida).
2. Leer con Prisma y decidir (validaciones, reglas de negocio).
3. `escribir(async (e) => { ... })` con **todas** las escrituras juntas.
4. No leer con Prisma entre escrituras de una misma transacción.

El orden dentro de la cola mantiene la semántica de "la verificación y la escritura no se separan": si una regla se basa en un conteo (cupo, stock, dorsal libre), se lee y se escribe dentro del mismo `enCola`.

## Oleadas
Ordenadas por cantidad de lecturas dentro de la transacción (menos riesgo primero).

| Oleada | Service | Bloques `$transaction` | Lecturas con `tx.` |
|---|---|---|---|
| 1 | `claveRespaldo.service.ts` | 2 | 0 |
| 1 | `usuarioGestion.service.ts` | 2 | 1 |
| 1 | `categoria.service.ts` | 3 | 1 |
| 1 | `certificados.service.ts` | 1 | 1 |
| 2 | `entregaKit.service.ts` | 2 | 2 |
| 2 | `carreraEstado.service.ts` | 2 | 4 |
| 2 | `plantillaCertificado.service.ts` | 3 | 4 |
| 2 | `resultadoCategoria.service.ts` | 1 | 4 |
| 2 | `personaFusion.service.ts` | 2 | 4 |
| 3 | `clasificacion.service.ts` | 3 | 6 |
| 3 | `dorsal.service.ts` | 4 | 7 |
| 4 | `inscripcionGestion.service.ts` | 5 | 13 |

Además: `lecturaHuerfana.service.ts` y `registroModificacion.service.ts` ya usan `ejecutorDe` sin `$transaction` (se cambian por `escribir` al final de la oleada 1).

## Reglas de cada oleada
- Se migra en una rama propia y se mergea solo con los tests en verde (`npm test` y `npm run typecheck:tests`).
- `BASE_LOCAL=prisma` sigue siendo el valor por defecto: `escribir` usa `prisma.$transaction`, así que el comportamiento observable no cambia. La prueba de que no cambió es la suite existente, más un test por service que corre en **los dos modos**.
- Cada service migrado agrega un test sobre una base PowerSync real (`tests/powersyncLocal.test.ts` es el modelo).
- Al terminar la última oleada se integra Electron (omite `aplicarMigraciones` con PowerSync) y se llama a `iniciarSincronizacion` desde el login. `BASE_LOCAL=powersync` pasa a ser el valor por defecto recién después de probar contra un servicio de PowerSync real.

## Riesgos conocidos
- **Concurrencia:** `prisma.$transaction` serializa a nivel de SQLite; la cola en memoria lo reemplaza, pero solo dentro de un proceso. Hay un único backend por equipo, así que alcanza.
- **Lecturas dentro de la transacción** (resumen arriba) son lo más delicado; `inscripcionGestion` concentra la mayor parte.
- **`rowsAffected` no confiable** sobre vistas: la capa de escritura ya usa `RETURNING`; no reintroducir conteos de filas.
- **Ids determinísticos** (`db/ids.ts`): siguen valiendo para evitar duplicados al sincronizar (ver `restricciones-locales.md`).

## Estado
- **Oleadas 1 a 4 ✅** (rama `refactor/services-powersync-oleada-1`): todos los services escriben con `escribir()` y `enCola()`. Quedan `prisma.$transaction` solo de lectura: `usuarioGestion.listar`, `inscripcionGestion.listar` y las lecturas previas de `personaFusion` (previsualizar y fusionar). La importación de resultados desde Excel (`clasificacion.importarResultados`), agregada después, sigue el mismo patrón y se prueba en el escenario de la carrera.
- Cada oleada tiene un escenario que corre completo en los dos modos (`tests/*.prisma.test.ts` y `tests/*.powersync.test.ts`, con `tests/helpers/`): claves de respaldo, usuarios y categorías, plantillas/resultados/dorsales/entrega de kits (`oleada2`), carrera completa iniciar → resultados → finalizar (`carrera`, que cubre `carreraEstado` y `clasificacion`), inscripciones con stock, concurrencia, reactivación y apto médico (`inscripciones`), y fusión de personas solo en modo PowerSync (con Prisma el DNI es único).
- `certificados.service` y los cambios manuales de estado (`No_finalizo`, `No_largo`, Descalificado) se prueban en `tests/certificados.service.*.test.ts` con el correo simulado (se reemplaza `fetch`; no se llama a Brevo): cola sin conexión, reintento con el servicio caído, envío único y solo a socios.
- `registrarModificacion` recibe solo un `Ejecutor`; se eliminó la sobrecarga transitoria con `Tx`.
- Conexión: `index.ts` llama a `inicializarBaseLocal()` antes de escuchar y a `detenerSincronizacion()` al apagar; el login llama a `iniciarSincronizacion` (solo con `BASE_LOCAL=powersync`). Electron omite `aplicarMigraciones` en ese modo.
- Mergeado a `develop`. `BASE_LOCAL=prisma` sigue siendo el valor por defecto hasta probar contra un servicio de PowerSync real.