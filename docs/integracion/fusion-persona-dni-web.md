# Personas creadas presencialmente y su vínculo con una cuenta web

## Caso principal: la persona corre sin cuenta y se registra después
Una persona puede inscribirse presencialmente sin tener cuenta web. El sistema local crea su `Persona` y sus datos de esa carrera (`Corredor`, `Inscripcion`, etc.). El schema lo contempla: el comentario de `Persona.usuario` indica que, si después quiere cuenta, debe vincularla con su persona.

El vínculo lo resuelve **el sistema web** al registrar la cuenta. El sistema local no hace nada.

### Contrato para la web
Al registrarse alguien con el DNI X:

1. Buscar una `Persona` con `dni = X`.
2. Si existe y **no tiene `Usuario`**: asignar `Usuario.personaId` a esa Persona. **No crear otra Persona.** La cuenta hereda sus carreras previas.
3. Si existe y **ya tiene `Usuario`**: el DNI ya está registrado; informar.
4. Si no existe: crear la Persona.

Notas:
- La clave de búsqueda es el **DNI** (`Persona.dni` es único). `Persona` no tiene email: el email solo está en `Usuario`, por eso no sirve para encontrar a quien corrió sin cuenta.
- Debemos confirmar la identidad antes de vincular. Si no, cualquiera que conozca un DNI heredaría su historial.

### Implementación en la web
En el repo web, `backend/src/sistema-chips/registro/vinculoPersona.ts`, que llama el registro público (`registrar` en `auth.services.ts`):
- **Identidad:** se vincula solo si coinciden el nombre y el apellido, sin importar mayúsculas, tildes ni espacios de más. Así "José  Pérez" y "jose perez" se consideran iguales.
- **Si no coinciden:** no se vincula y el registro responde `409`: "Ese DNI ya está registrado con otros datos: comunicate con el club para revisarlo". Lo corrige el Administrador.
- **Si la Persona ya tiene cuenta:** responde `409`, como antes: el DNI ya está en uso.
- **Datos de la Persona:** al vincular, nombre, apellido y teléfono quedan los que ya estaban.
- **Alta desde el Administrador de la web** (`POST /api/usuarios`): no cambia. Sigue rechazando un DNI que ya existe.

## Caso excepcional: dos Personas con el mismo DNI
Puede ocurrir si:
- Alguien se registra en la web **después** de la última descarga de un equipo y se inscribe presencialmente en la misma carrera.
- Dos equipos sin conexión dan de alta el mismo DNI.

Cada una se crea con su propio `id`. La web rechaza la segunda por `dni` repetido, y como la cola de subida de PowerSync es FIFO y bloqueante, ese rechazo frena todo lo que está detrás.

### Política
- Gana la Persona que ya existe en el servidor (la canónica). La otra es la duplicada.
- Los datos personales (`nombre`, `apellido`, `telefono`) se toman de la canónica.
- Si ninguna está aún en el servidor, la primera que llegue es la canónica.
- La duplicada se elimina después de repuntar todo lo que la referencia.

### Referencias a repuntar

| Referencia a la duplicada | Acción |
|---|---|
| `Corredor.contactoEmergenciaId` | Repuntar a la canónica |
| `Usuario.personaId` | Repuntar. Si ambas tienen Usuario: conflicto manual |
| `Corredor.personaId` | Repuntar. Si ambas tienen Corredor: fusionar Corredores |

Fusión de Corredores:

| Referencia al Corredor duplicado | Acción |
|---|---|
| `AptoMedico.corredorId` | Repuntar todos |
| `Afiliacion.afiliadoId` | Repuntar. Si ambos son socios: conflicto manual |
| `Inscripcion.idCorredor` | Repuntar. Si ambos tienen inscripción en la misma carrera (`@@unique[idCorredor, idCarrera]`): conflicto manual |

Los atributos del Corredor (`fechaNacimiento`, `sexo`, `discapacidad`) se toman del canónico. Prioridad sugerida para una inscripción repetida en la misma carrera: la que tiene `EntregaKit`, luego `Pagada`, luego el resto.

**No se resuelve en silencio lo ambiguo:** los "conflicto manual" se registran y los decide una persona.

### Contrato para la web
1. **No rechazar** el alta de una Persona cuyo DNI ya existe con otro `id`: responder éxito sin aplicarla.
2. **Traducir los ids**: las operaciones siguientes referencian el `id` de la duplicada, que nunca se creó en la web. Se traducen al de la canónica.
3. En la siguiente descarga llega la canónica; el sistema local detecta el duplicado y avisa al Administrador, que lo fusiona desde su pantalla.

### Implementación en la web
En el repo web, `backend/src/sistema-chips/subida/fusionDni.ts`, dentro del endpoint de subida (`subida-powersync-web.md`):
- **Tabla de alias:** `AliasSincronizacion` (`idDuplicado → idCanonico`) existe solo en la web. Guarda la tabla, quién subió y cuándo. Los alias sirven para la misma subida y para las siguientes.
- **Persona:** un `PUT` de una Persona con un DNI que en la web es de otra Persona no se crea; su id queda como alias de esa Persona.
- **Corredor:** si la Persona de la web ya tiene Corredor, el Corredor que llega para ella tampoco se crea y queda como alias. Así la inscripción, el apto y la afiliación que vienen detrás se guardan en el Corredor de la web. Si no tiene Corredor, se crea el que llega, apuntando a la Persona de la web.
- **Columnas que se traducen:** `Corredor.personaId`, `Corredor.contactoEmergenciaId`, `Usuario.personaId`, `AptoMedico.corredorId`, `Afiliacion.afiliadoId` e `Inscripcion.idCorredor`.
- **Operaciones sobre la fila duplicada:** un `PUT` o `PATCH` de una Persona o un Corredor duplicados no se aplica, porque los datos de la canónica no se pisan. Un `DELETE` tampoco: borrar la duplicada nunca borra la canónica. Las tres operaciones responden éxito.
- **Fusión hecha después en la notebook:** repunta aptos e inscripciones al Corredor canónico (que ya es el de la web) y borra la Persona y el Corredor duplicados. En la web, esos `DELETE` no hacen nada.
- **`Usuario.personaId`:** la fusión de la notebook solo lo repunta si la duplicada tiene cuenta. Con la sincronización eso no pasa: las cuentas vienen de la web y la canónica es siempre la que ya está en la web. Si llegara igual, la subida solo acepta `estado` en `Usuario` y la operación queda en `SubidaRechazada`.

### Implementación local
Está en `backend/src/rules/fusionPersonas.rules.ts`, `backend/src/rules/fusionSentencias.rules.ts`, `backend/src/utils/ejecutarSentencias.util.ts`, `backend/src/utils/ejecutarFusion.util.ts` y `backend/src/services/personaFusion.service.ts`.

- **Detector:** `buscarDnisDuplicados()` agrupa las Personas por `dni` y devuelve las que aparecen más de una vez.
- **Foto de cada Persona:** `cargarResumenPersona(tx, id)` lee la Persona con su usuario, corredor, afiliación, aptos médicos, inscripciones (con su kit, clasificación, certificado y compra) y los corredores que la tienen como contacto de emergencia.
- **Plan:** `planificarFusion(canonica, duplicada, resoluciones)` es una función pura que devuelve la lista ordenada de operaciones (`repuntar`, `eliminar`, `descartarInscripcion`, `conflicto`). Si el plan contiene algún `conflicto`, no se ejecuta ninguna operación (`tieneConflictos`). Las eliminaciones van al final y la Persona duplicada es lo último.
- **Sentencias:** `aSentencias(plan, ahora)` convierte el plan en SQL (`UPDATE` y `DELETE`, ambos con `RETURNING "id"`). Solo acepta las tablas y campos de una lista fija y completa `fechaHoraModificacion` (mismo formato de fecha que `db/escritura.ts`) en `Usuario`, `Inscripcion` y `Compra`, que son las tablas tocadas que la tienen. Rechaza un plan con conflictos.
- **Ejecución:** `ejecutarSentencias(ejecutor, sentencias)` usa el `Ejecutor` de `db/escritura.ts`, corre las sentencias en orden y lanza un error si alguna no devuelve exactamente una fila. Dentro de una transacción (hoy Prisma, después `writeTransaction` del SDK), eso revierte todo. `ejecutarFusion(ejecutor, plan, usuarioId)` agrega la trazabilidad de cada inscripción eliminada.
- **Pantalla del Administrador:** Administración > Personas duplicadas lista los DNI repetidos, muestra la previsualización con sus conflictos y permite elegir la inscripción a conservar (`/api/personas-duplicadas`). La fusión la hace siempre un Administrador, aunque no haya conflictos.
- **Tests:** `backend/tests/` (incluye fusiones completas contra un SQLite real; se ejecutan con `npm test`).

Motivos de conflicto: `AMBAS_TIENEN_USUARIO`, `AMBOS_SON_SOCIOS`, `INSCRIPCION_REPETIDA_EN_CARRERA` (con la inscripción sugerida), `INSCRIPCION_DESCARTADA_CON_DATOS` y `CONTACTO_DE_EMERGENCIA_PROPIO`.

## Conflictos manuales
Los resuelven los Administradores. Mientras exista el conflicto, el detector y el plan lo vuelven a calcular, por lo que no hace falta guardarlo en una tabla: un listado de solo lectura para el Administrador lo muestra.

### Resolución de `INSCRIPCION_REPETIDA_EN_CARRERA`
`@@unique([idCorredor, idCarrera])` impide dejar la inscripción descartada como `Anulada` en el mismo corredor, y la cola de subida de PowerSync es FIFO (una violación de unicidad en la web la frena). Por eso el Administrador elige qué inscripción conserva por carrera (`resoluciones`: `{ [idCarrera]: "canonica" | "duplicada" }`) y la otra se **elimina**:

- Si es una compra `Pago_presencial` (`En_proceso` o `Pagada`): se repone el stock de sus productos y la `Compra` pasa a `Anulada`, igual que `anular()` en `inscripcionGestion.service.ts`. El pago queda registrado en la compra. En las compras web el stock y el reembolso los gestiona el sistema web.
- Si la inscripción descartada tiene kit entregado, clasificación o certificado, no se elimina: queda como conflicto `INSCRIPCION_DESCARTADA_CON_DATOS` (no hay cascada en las vistas de PowerSync y no se pierden datos en silencio).
- Se registra en `RegistroModificacion` (acción `Eliminacion`) con el Administrador que resolvió.
- Si la inscripción conservada era la del corredor duplicado, se repunta después de eliminar la otra.

## Pendiente
- **Disparador (hecho, solo avisa):** `backend/src/sync/detectorDuplicados.ts` corre `buscarDnisDuplicados()` al arrancar el backend (solo con `BASE_LOCAL=powersync`) y cada vez que termina una sincronización (`statusChanged` del SDK con un `lastSyncedAt` nuevo y sin descarga en curso). Nunca fusiona ni modifica datos: deja `dniDuplicados` y `ultimaRevisionDuplicados` en `GET /api/sincronizacion/estado` para que el Administrador vea que hay duplicados y los resuelva desde su pantalla. Probado con una sincronización simulada; **falta comprobar el disparo con un servicio real** (junto con la verificación 10 de [03]). Se puede reemplazar por `db.watch()` si esa verificación resulta bien.

## Decisiones tomadas
- **Sin fusión automática:** la fusión la hace siempre un Administrador desde su pantalla, aunque no haya conflictos. Los duplicados esperados son pocos y una fusión borra una Persona: se prefiere que alguien la revise. Se puede reconsiderar si en la práctica aparecen muchos.
- **Formato del DNI:** la web lo guarda igual que este sistema, solo dígitos, 7 u 8, sin puntos (`/^\d{7,8}$/`), así que la búsqueda por DNI encuentra a la misma persona en las dos bases.

## Estado en la web
- Los dos casos están implementados: el vínculo al registrarse (caso principal) y la traducción de ids ante un DNI duplicado (caso excepcional). Los tests están en `backend/src/sistema-chips/subida/fusionDni.db.test.ts` del repo web.
- **Probado de punta a punta** con PowerSync Cloud (`sincronizacion/prueba-punta-a-punta.md`, comprobaciones 5 y 6). La Persona de la notebook quedó como alias, y la inscripción y el Corredor quedaron en la Persona de la web. La notebook terminó con una sola Persona con ese DNI: el detector no tuvo nada que avisar. Por eso la fusión local queda como red de seguridad.