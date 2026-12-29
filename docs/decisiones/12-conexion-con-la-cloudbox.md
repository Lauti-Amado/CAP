# [12] - Conexión con la CloudBox

- **Afecta:** backend y Electron
- **Estado:** aplicado, sin probar con el equipo (supuestos en `docs/rfid/cloudbox.md`)

## Contexto y problemática
El CAP compró una CloudBox de RUFUS con un lector Zebra FX9600 de 8 puertos. Hacía falta decidir cómo llegan las lecturas al sistema, si el backend tenía que abrirse a la red y dónde se hace la deduplicación de lecturas, antes de tener el equipo.

## Decisión
- La CloudBox es el servidor TCP y **el backend de cada notebook se conecta a ella como cliente**. El backend sigue escuchando solo en `127.0.0.1`.
- **La deduplicación la hace la CloudBox** con su bounce time, que el sistema le manda al conectar (`bounceSegundos` de `rfid.json`). El sistema solo descarta las pasadas con menos lecturas que `lecturasMinimas` (RF8).
- **Cada pasada se guarda con un id determinístico** (chip + hora). Así no se duplica si llega dos veces (`REWIND`) ni si la guardan dos notebooks conectadas a la misma CloudBox.
- La dirección de la CloudBox y los parámetros de lectura van en `rfid.json`, en la carpeta de datos de cada notebook: no se sincronizan ni agregan tablas.
- Si no hay `rfid.json`, el lector queda apagado y la clasificación es manual.

## Consecuencias
- La notebook tiene que estar en la misma red que la CloudBox (Ethernet o su WiFi).
- Mientras no se confirmen los supuestos del protocolo, el código acepta varias variantes (separación de mensajes, formato de hora) y los supuestos están anotados para corregirlos con el equipo.
- El `Resultado` automático sigue pendiente: depende del criterio de pasada y de las vueltas por distancia.