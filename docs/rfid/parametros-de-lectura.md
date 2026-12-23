# Parámetros de lectura RFID

Estos parámetros son propios de cada notebook y no se sincronizan con la web. Se guardan en `rfid.json`, en la carpeta de datos, para no agregar tablas al esquema de PowerSync. El backend lo lee al arrancar (`backend/src/rfid/configRfid.ts`; formato y ubicación en `cloudbox.md`) y se edita desde **Administración > Configuración RFID**, que lo guarda y vuelve a conectar.

| Parámetro | Qué es | ¿Se conoce el valor? |
|---|---|---|
| Dirección de la CloudBox (`cloudbox.host` y `cloudbox.puerto`) | IP y puerto TCP de la CloudBox. Sin host, el lector queda apagado | Se conoce al instalarla. El puerto por defecto es 8080 |
| Código del lector (`codigoLector`) | Identifica a la CloudBox como `LectorRFID`. Si hay más de una, cada una con su código | 1 mientras haya una sola |
| Bounce time (`bounceSegundos`) | Lecturas del mismo chip dentro de este lapso son la misma pasada (el lector repite decenas de lecturas por pasada). **Lo aplica la CloudBox**; el sistema se lo manda al conectar | **No.** El manual sugiere de 5 a 10 segundos; provisorio 5. Sale de probar lecturas reales |
| Criterio de pasada (RSSI o first/last seen) | Qué lectura representa el instante de la pasada | **No. Lo decide la CloudBox** (el `timestamp` de cada pasada); falta confirmar cuál usa (supuesto 5 de `cloudbox.md`) |
| Lecturas mínimas por pasada (`lecturasMinimas`, RF8) | Una pasada con menos lecturas (`seenCount`) se descarta como lectura falsa | **No.** Provisorio 1 (no descarta nada). Sale de ver cuántas lecturas da el lector por pasada |
| Minutos sin lecturas (`minutosSinLecturas`) | Una antena que no leyó en este lapso se muestra en gris. No se usa como alarma: entre la largada y las primeras llegadas puede no haber lecturas durante mucho tiempo | **No.** Provisorio 5 |
| Vueltas por distancia | Cantidad de pasadas bajo el arco hasta la llegada, **sin contar la salida**. En las distancias largas, el corredor da vueltas y pasa varias veces por el mismo arco | **Sí, es regla de negocio**, pero depende del circuito de cada carrera: no va en este archivo sino en la distancia de la carrera (`DistanciaCarrera`), y agregarla es un cambio del schema compartido a coordinar con la web |
| Tiempo mínimo entre pasadas | Dos pasadas más cercanas se fusionan (repetidos y lecturas falsas) | No. Depende del largo de la vuelta. Puede alcanzar con el bounce time |
| Ventana de largada | Hasta cuándo después del inicio real una pasada se considera la salida del corredor y se ignora | No. Depende de la cantidad de corredores |

## Reglas para evitar repetidos y lecturas falsas
1. La CloudBox agrupa las lecturas cercanas del mismo chip en una pasada (bounce time).
2. Se descartan las pasadas con menos lecturas que el mínimo (`lecturasMinimas`). **Hecho.**
3. Las lecturas de chips que no pertenecen a ningún corredor se guardan aparte, solo para auditoría (`LecturaHuerfana`, en lotes; se suben a la web y no se descargan). **Hecho.**
4. Se descartan las lecturas anteriores a la hora real de inicio de la carrera (`EjecucionCarrera.fechaHoraInicio`).
5. Las pasadas demasiado cercanas se fusionan.
6. La llegada es la pasada número N de la distancia, sin contar la salida. Las posteriores se ignoran (el corredor que vuelve caminando).
7. Si hay menos vueltas que N, el resultado queda para revisión: no se lo da por "no finalizó" automáticamente.

Las reglas 4 a 7 son las que faltan para crear el `Resultado` automáticamente.

## Decisiones tomadas
- **El tiempo y el puesto oficial son el tiempo bruto**: desde la hora real de inicio de la carrera hasta la llegada. El puesto es el orden de llegada. No se usa el tiempo neto (desde que el corredor cruzó la salida), para que quien llega después no pueda ganarle al primero.
- **La hora de la CloudBox tiene que coincidir con la de la notebook**: el inicio real se toma con el reloj de la notebook y las pasadas traen el de la CloudBox. Una diferencia corre todos los tiempos por igual (los puestos no cambian). Ver "Pendientes" en `cloudbox.md`.