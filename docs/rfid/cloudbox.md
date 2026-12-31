# CloudBox de RUFUS: conexión con el lector RFID

**Estado:** el equipo (CloudBox de RUFUS con un lector Zebra FX9600 de 8 puertos) está comprado y todavía no llegó. Todo lo de este documento sale del manual de RUFUS (ver "Fuentes") y del simulador; nada se probó con el equipo real. Lo que el manual no aclara está en "Supuestos": se confirma en la "Primera prueba con el equipo" y, si algo resulta distinto, la tabla dice qué cambiar.

## El equipo
- **CloudBox:** la caja de RUFUS que maneja el lector, guarda un respaldo de las pasadas y las entrega por red. Funciona con casi cualquier lector UHF.
- **Lector Zebra FX9600, 8 puertos:** las antenas se numeran del 1 al 8. La CloudBox lo maneja con la app One4All (puerto 5555 del lector) o por LLRP (5084). Eso se configura en la CloudBox, no en este sistema.
- La CloudBox alimenta al lector y se une a él por Ethernet.
- La notebook se conecta a la CloudBox por Ethernet, por el WiFi propio de la CloudBox (punto de acceso; su interfaz web está en `cloudbox.local`), por un WiFi externo o por 4G.
- La CloudBox tiene una interfaz web propia: configuración, filtros (filtros de dorsales y tabla EPC → dorsal), prueba de antenas y respaldos. **No usamos sus filtros ni su tabla EPC → dorsal:** la relación entre chip y dorsal es la de este sistema (`Chip.numero`, decisión [06]).

## Cómo se conecta este sistema (decisión [12])
- **La CloudBox es el servidor TCP y el backend de cada notebook es el cliente** (`backend/src/rfid/clienteCloudbox.ts`). Por eso el backend sigue escuchando solo en `127.0.0.1`: la notebook tiene que estar en la misma red que la CloudBox, pero nadie se conecta a la notebook.
- La dirección (IP y puerto; el puerto por defecto es `8080`) va en `rfid.json` (ver "Configuración").
- La CloudBox acepta varios clientes a la vez, así que varias notebooks pueden escuchar la misma CloudBox. Cada pasada se guarda con un id determinístico (chip + hora), así que no se duplica aunque la guarden dos notebooks.
- Si se corta la conexión, el cliente reintenta cada 10 segundos. Al volver, le pide a la CloudBox con `REWIND` las pasadas desde 2 segundos antes de la última recibida; las repetidas se descartan.

## Protocolo, según el manual
**Comandos:** texto plano, el nombre y los argumentos separados por `;` y terminados en `\r\n` (por ejemplo `REWIND;2026-03-01 10:00:00;2026-03-01 11:00:00\r\n`). **Respuestas:** JSON con `command` y `result`.

| Comando | Para qué | ¿Lo usa el sistema? |
|---|---|---|
| `GETSYSTEMSTATUS` | Batería, 4G, GPS, versión y `readerStatus` (estado del lector) | **Sí**, al conectar y cada 30 segundos |
| `SETBOUNCETIME;segundos` | Lapso en el que las lecturas del mismo chip son una sola pasada (sin valor válido usa 5) | **Sí**, al conectar, con `bounceSegundos` |
| `REWIND;desde;hasta` | Vuelve a mandar las pasadas de ese rango (`YYYY-MM-DD HH:mm:ss`) | **Sí**, al reconectar |
| `START` / `STOP` | Inician y cortan la sesión de cronometraje. `START` puede responder `OK`, `START_MODE` (ya estaba iniciada), `READERNOTOK`, `ERRREADER`, entre otras | **Sí**, al iniciar y al finalizar la carrera. Si falla, la carrera sigue igual y el error queda en el estado |
| `GETSYSTEMTIME` / `SETSYSTEMTIME;fecha` / `SETDATETIMESYNC;modo` | Hora de la CloudBox; modos `DISABLED`, `GPS` o `NTP` (con NTP no se puede fijar a mano) | `GETSYSTEMTIME` **sí**, al conectar y cada 30 segundos, para medir la diferencia con la notebook. Los otros dos no: la hora se ajusta en la CloudBox`. |
| `GETSYSTEMCONFIG` | Red, lector (`readerModel`, `readerHost`, `readerPort`), `tcpPort`, `timezone` | No (sirve en la primera prueba) |
| `LISTBACKUPFILES` / `DELETEBACKUPFILES` / `SHUTDOWN` / `CHANGESYSTEMIPADDRESS` | Respaldos, apagado y red | **No.** El sistema nunca borra respaldos ni cambia la red de la CloudBox |

**Pasadas:** con la sesión iniciada, cada pasada llega como un objeto JSON. Las claves vienen siempre; si falta un dato, el valor es `null`.

| Campo | Qué es | En este sistema |
|---|---|---|
| `epc` | Código del chip | Se pasa a mayúsculas sin espacios y se busca en `Chip.numero`. Sin chip va a `LecturaHuerfana.codigoEpc` |
| `timestamp` | Hora de la pasada, con milisegundos | `LecturaRFID.fechaHoraLectura` |
| `seenCount` | Veces que se leyó el chip en el mismo ciclo | Filtro de lecturas mínimas (RF8). No se guarda |
| `antenna` | Antena que lo leyó (1 a 8) | Última lectura por antena en el estado. No se guarda (pendiente de schema) |
| `rssi` | Intensidad de la señal | `intensidad`, redondeada (0 si falta) |
| `passingNumber` | Número correlativo de pasada | No se guarda. Sirve para detectar huecos (pendiente) |
| `tagStr` | Código en texto, solo en chips de RUFUS | No se usa |
| `latitude` / `longitude` | GPS | No se usa |
| `chksum` | Control de integridad | No se verifica: el manual no dice cómo se calcula |

## Qué hace el sistema con cada pasada (hecho)
`backend/src/rfid/procesarPasada.ts`:
1. Sin `epc`: se ignora.
2. Con `seenCount` menor que `lecturasMinimas`: se descarta como lectura falsa (RF8). Si `seenCount` falta, no se filtra.
3. EPC de un `Chip`: se guarda una `LecturaRFID` (de a lotes, como máximo ~1 s después).
4. EPC desconocido: se guarda una `LecturaHuerfana`, solo para auditoría.
5. **Todavía no se crea el `Resultado`:** depende de las reglas de `parametros-de-lectura.md`, que se prueban con el equipo.

Cada CloudBox es un `LectorRFID`. Se identifica con `codigoLector` de `rfid.json` y su id es determinístico, así que todas las notebooks usan la misma fila. La fila se crea con la primera pasada que llega, no al conectar. Antes del primer inicio de sesión una notebook no puede subir nada, y una escritura pendiente frenaría la descarga del personal (`sincronizacion/prueba-punta-a-punta.md`).

## Configuración (`rfid.json`)
- **Instalado:** en la carpeta de datos (`%APPDATA%\sistema-clasificacion-cap\rfid.json`). Electron pasa la ruta en `RFID_CONFIG`.
- **Desarrollo:** `backend/rfid.json`, que no se sube al repo. Hay un ejemplo en `backend/rfid.example.json`.
- **Sin archivo, o sin `cloudbox.host`, el lector queda apagado** y la clasificación es manual.
- Se edita desde **Administración > Configuración RFID** (`PUT /api/rfid/configuracion`, solo Administrador): guardar escribe `rfid.json` y vuelve a conectar con la CloudBox, sin reiniciar la app. "Apagar lector" guarda la dirección vacía.

```json
{
  "cloudbox": { "host": "192.168.1.10", "puerto": 8080 },
  "codigoLector": 1,
  "lecturasMinimas": 1,
  "bounceSegundos": 5,
  "minutosSinLecturas": 5
}
```
Los valores de `lecturasMinimas`, `bounceSegundos` y `minutosSinLecturas` son provisorios; ver `parametros-de-lectura.md`.

## Estado del lector
`GET /api/rfid/estado` (Ambos) devuelve:
- `configurado`, `host` y `puerto`.
- `conexion`: `conectada` o `desconectada`.
- `lector`: `presente`, `noEncontrado` o `desconocido`, a partir de `readerStatus`.
- `ultimaPasada` y `antenas` (la última lectura de cada antena: EPC, hora y RSSI).
- `ultimoError`.
- `sinLecturasRecientes`: hace más de `minutosSinLecturas` que no llega ninguna pasada.
- `diferenciaHoraMs`: hora de la CloudBox menos hora de la notebook, en milisegundos (`null` si no se pudo medir).
- `sesion`: la sesión de cronometraje (`sinIniciar`, `iniciada`, `detenida` o `error`), con la respuesta de la CloudBox en `detalle`.
- `minutosSinLecturas` y `antenasRecientes`: las antenas que leyeron en ese lapso.

**En pantalla:**
- El dashboard y la Configuración RFID muestran la conexión, el lector, la sesión, la última pasada y las 8 antenas (en verde las que leyeron hace poco). Si la hora de la CloudBox difiere en más de 1 segundo de la de la notebook, avisan.
- Con la carrera en curso, el Dashboard de Clasificación avisa si no hay conexión con la CloudBox, si no encuentra el lector o si la sesión no se pudo iniciar, para seguir en manual. **No avisa por falta de lecturas:** entre la largada y las primeras llegadas puede no haber ninguna durante mucho tiempo.
- Sin CloudBox configurada no aparece ningún aviso: la clasificación sigue siendo manual, como antes.

**La CloudBox no informa el estado de cada antena por TCP.** Su prueba de antenas solo existe en la interfaz web y no funciona con la sesión iniciada. Por eso el estado por antena es "cuándo leyó por última vez", y no hace falta un modelo `Antena`.

## Probar sin el equipo
1. Copiar `backend/rfid.example.json` a `backend/rfid.json`: apunta al simulador (`127.0.0.1:4011`).
2. En una terminal: `npm run cloudbox:prueba -- --epcs <EPC de un chip cargado>`. Sin `--epcs`, todas las pasadas son huérfanas. Opciones:
   - `--cada <ms>`: cada cuánto manda una pasada.
   - `--sin-separador`: manda los JSON pegados, sin `\r\n`.
   - `--sin-lector`: simula un lector que no aparece.
3. En otra terminal: `npm run dev`. Las pasadas aparecen en el simulador y se guardan en la base local.
4. Para probar la reconexión, cortar y volver a levantar el simulador.

## Supuestos (a confirmar con el equipo)
| # | Supuesto | Por qué | Si resulta distinto |
|---|---|---|---|
| 1 | Las pasadas pueden venir o no seguidas de `\r\n` | El manual no define cómo se separan | Nada: el separador corta por objeto JSON completo |
| 2 | La hora viene en UTC, con `;` o con `T` entre fecha y hora | El texto del manual dice ISO 8601 con `Z`, pero el ejemplo trae `;` | Si es hora local de la CloudBox, convertir con su `timezone` (`GETSYSTEMCONFIG`) en `leerFechaCloudbox` |
| 3 | `REWIND` recibe las horas en la misma zona que las pasadas (UTC) | El manual no lo dice | Ajustar `fechaParaCloudbox` |
| 4 | `readerStatus` con "not found", "lost" o "error" es lector no encontrado; cualquier otro texto, presente | El manual solo muestra "RFID Reader not found." | Ajustar `interpretarEstadoLector` con los textos reales |
| 5 | `timestamp` es el instante que la CloudBox eligió para la pasada (probablemente la primera lectura dentro del bounce time) | El manual no lo dice | Define el criterio de pasada: si es la última lectura, hay que corregir los tiempos |
| 6 | `seenCount` sirve para descartar lecturas falsas (RF8) | Cuenta las lecturas del ciclo | Buscar otro criterio (por ejemplo, RSSI mínimo) |
| 7 | Todas las notebooks conectadas reciben todas las pasadas | El manual dice que acepta varios clientes | Elegir una sola notebook de meta |
| 8 | La clave de una pasada es chip + hora, no `passingNumber` | No sabemos si `passingNumber` se reinicia por sesión ni si `REWIND` lo conserva | Si `passingNumber` es estable, sirve además para detectar huecos |
| 9 | `SETBOUNCETIME` se puede mandar en cualquier momento, también con la sesión iniciada | Solo responde `OK` | Mandarlo solo antes del `START` |
| 10 | Los chips son genéricos y su EPC se carga en `Chip.numero` | Decisión [06] | Si son chips de RUFUS, `tagStr` podría traer el dorsal |
| 11 | El RSSI viene en dBm (negativo) | Lo muestra así la interfaz | Solo cambia cómo se lee `intensidad` |
| 12 | La IP de la CloudBox es fija mientras dura la carrera | Ethernet o su propio WiFi | Con WiFi externo toma IP por DHCP: fijarla en el router |

## Pendientes
**Se pueden hacer ya:**
**Se pueden hacer ya:**
- Detectar huecos en `passingNumber` y pedir `REWIND` (si el supuesto 8 lo permite).

**Con el equipo:** confirmar los supuestos; elegir `bounceSegundos` y `lecturasMinimas`; el criterio de pasada.

**(schema compartido):** columnas opcionales `antena` y `vecesLeido` en `LecturaRFID`; las vueltas por distancia en `DistanciaCarrera`.

**Reglas:** crear el `Resultado` automáticamente desde las `LecturaRFID` (`parametros-de-lectura.md`).

## Primera prueba con el equipo
Con `npm run cloudbox:consola -- <ip> <puerto>`: muestra lo que llega tal cual, con los `\r\n` visibles, y lo guarda en `cloudbox-captura.txt` (no se sube al repo).
1. Conectar la notebook a la CloudBox y anotar la IP y el puerto (desde la interfaz web o con `GETSYSTEMCONFIG`). Anotar también `timezone` y `dateTimeSync`: supuestos 2 y 3.
2. `GETSYSTEMSTATUS`, con el lector conectado y desconectado: los textos de `readerStatus` (supuesto 4).
3. `START` y pasar un chip: cómo se separan los mensajes, el formato de la hora, `seenCount` y `rssi` (supuestos 1, 2, 6 y 11).
4. Pasar el mismo chip varias veces, dentro y fuera del bounce time: qué hora queda (supuesto 5) y qué valor de bounce conviene.
5. Caminando y corriendo bajo el arco: cuántas lecturas da por pasada (`lecturasMinimas`).
6. Con la consola cerrada, pasar chips; después `REWIND` con ese rango: si vuelven y con qué `passingNumber` (supuestos 3 y 8).
7. Dos notebooks conectadas a la vez (supuesto 7).
8. Prueba de antenas desde la interfaz web: que respondan las 8.
9. Con `rfid.json` apuntando a la CloudBox real, `npm run dev`: que las pasadas lleguen a `LecturaRFID` y a `LecturaHuerfana`.

Después, pasar cada supuesto confirmado a este documento y corregir lo que haga falta.

## Fuentes
- [RUFUS CloudBox: introducción](https://help.runonrufus.com/rufus-cloudbox)
- [Cómo conectarse a la CloudBox](https://help.runonrufus.com/rufus-cloudbox/protocol/how-to-connect-to-the-cloudbox)
- [Comandos y respuestas](https://help.runonrufus.com/rufus-cloudbox/protocol/protocol-commands-and-responses)
- [Pasadas durante una sesión](https://help.runonrufus.com/rufus-cloudbox/protocol/receiving-timing-data-passings-during-a-session)
- [Interfaz de configuración](https://help.runonrufus.com/rufus-cloudbox/interface/configuration-interface)
- [Configuración del lector RFID](https://help.runonrufus.com/rufus-cloudbox/general-operations/rfid-reader-configuration)
- [Prueba de antenas](https://help.runonrufus.com/rufus-cloudbox/advanced-operations/antenna-test)