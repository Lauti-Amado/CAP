# PowerSync según el calendario de carreras

La instancia de PowerSync de producción se usa bajo demanda (decisión [13]): se prende solo cerca de cada carrera, para no gastar horas de Neon. El workflow `.github/workflows/powersync-calendario.yml` lo hace solo, una vez por día. Así nadie tiene que acordarse de prenderla y apagarla.

## Qué hace
Todos los días a las 6:00 de Argentina:
1. Lee las carreras de la web (`GET /api/carreras`, pública). Si Render está dormido, reintenta durante unos 3 minutos.
2. Decide si la instancia tiene que estar prendida (`scripts/powersync-calendario/ventana.mjs`):
   - **Prendida** desde `POWERSYNC_DIAS_ANTES` días antes de la carrera hasta `POWERSYNC_DIAS_DESPUES` días después. Si la entrega de kits es antes de ese período, se prende un día antes de la entrega.
   - **Prendida siempre** que haya una carrera en `Entrega_kits` o `En_curso`, aunque ya hayan pasado las fechas. Cubre una carrera postergada o que se finalizó tarde.
   - Las carreras `Creada` y `Cancelada` no cuentan.
3. Compara con el estado real de la instancia y solo actúa si hace falta:
   - **Para prenderla,** vuelve a desplegar la configuración que ya tiene (conexión, Client Auth y Sync Streams), igual que **Deploy** en el dashboard. No cambia la configuración.
   - **Para apagarla,** la desaprovisiona y borra los slots de replicación inactivos de PowerSync en Neon. El `wal_proposer_slot` es interno de Neon y no se toca.

Si algo falla (la web no responde, el token venció), el workflow termina en rojo y GitHub manda un mail. La instancia queda como estaba, y se puede prender o apagar a mano desde el dashboard, como siempre.

## Aviso de consumo de Neon
En la misma corrida diaria, el workflow consulta en la API de Neon cuántas horas de cómputo lleva el proyecto de producción en el mes (`scripts/powersync-calendario/avisoNeon.mjs`). Cuenta todo: PowerSync y la web.
- **Desde el 70 % (70 de 100 horas):** abre un issue *Neon: consumo aviso en AAAA-MM* en el repo CAP, con la etiqueta `neon-consumo`.
- **Desde el 90 %:** abre otro, *Neon: consumo urgente en AAAA-MM*.

Cada aviso se abre una sola vez por mes. GitHub manda un mail a quien sigue el repo (el dueño lo sigue por defecto). El issue dice cuántos días más puede estar prendida PowerSync antes de agotar las horas.

Qué hacer al recibirlo:
- **Si no hay una carrera en los próximos días:** apagar PowerSync desde Actions (`apagar`). Al día siguiente el workflow no la vuelve a prender, porque no hay ninguna carrera cerca.
- **Si hay una carrera:** achicar `POWERSYNC_DIAS_ANTES`, o pasar a un plan pago de Neon por ese mes.
- **Al mes siguiente:** las horas vuelven a cero. Cerrar los issues del mes anterior.

El número sale de `compute_time_seconds` del proyecto, que Neon actualiza con unos minutos de demora y que no es el dato exacto de facturación. Para un aviso alcanza. Si algún día no coincide con **Usage** de la consola, manda la consola.

## Prender o apagar a mano
En el repo CAP: **Actions** → **PowerSync según el calendario** → **Run workflow**, con:
- `prender` o `apagar`: sirve, por ejemplo, para activar una notebook nueva entre carreras, o para subir lo que quedó pendiente después de una carrera. Si se prende a mano fuera del período, al día siguiente el workflow la vuelve a apagar.
- `auto`: hace lo mismo que la corrida diaria, en el momento.

## Costo
Cada día prendida son unas 6 CU-hours de Neon, con el tamaño fijo en 0,25 CU. Con los valores por defecto (5 días antes y 1 después), una carrera usa unas 36 de las 100 horas del plan Free, y dos carreras en el mes unas 72. A eso se suma lo que use la web los días en que la instancia está apagada.

En el primer mes con la web en uso, revisar **Usage** en Neon de producción. Si queda poco margen, se achica el período cambiando las variables, sin tocar código.

El workflow corre unos 2 minutos por día, dentro de los minutos gratuitos de GitHub Actions para repos privados.

## Configuración (una sola vez, en el pase a producción)
Se hace después del paso 4 de `pase-a-produccion.md`, cuando ya existe la instancia de producción.

**Secrets** (repo CAP → *Settings* → *Secrets and variables* → *Actions* → *Secrets*):
| Nombre | Valor |
|---|---|
| `POWERSYNC_ADMIN_TOKEN` | Token personal de PowerSync Cloud, creado en https://dashboard.powersync.com/account/access-tokens |
| `NEON_API_KEY` | Clave de la API de Neon: en la consola, menú de la cuenta → *Account settings* → *API keys* → *Create new API key* |
| `NEON_POWERSYNC_URL` | Cadena de conexión **directa** (sin `-pooler`) de Neon de producción con el usuario `powersync_role`, la misma que usa la instancia |

**Variables** (misma pantalla, pestaña *Variables*):
| Nombre | Valor |
|---|---|
| `POWERSYNC_INSTANCE_ID` | El id de la instancia de producción: aparece en la URL del dashboard al abrirla |
| `NEON_PROJECT_ID` | El id del proyecto de Neon de producción: está en *Settings* del proyecto y en su URL |
| `POWERSYNC_DIAS_ANTES` | Opcional, por defecto `5` |
| `POWERSYNC_DIAS_DESPUES` | Opcional, por defecto `1` |
| `WEB_URL` | Opcional, por defecto `https://sistema-web-cap.onrender.com` |

Mientras `POWERSYNC_INSTANCE_ID` no esté definida, el workflow no toca PowerSync. Mientras `NEON_PROJECT_ID` o `NEON_API_KEY` no estén definidas, no revisa el consumo. El aviso de Neon se puede configurar antes del pase a producción, para ver cuánto gasta la web sola.

**Importante:** GitHub corre los workflows programados solo desde la rama por defecto del repo. Hasta que esto esté mergeado ahí, la corrida diaria no existe.

## Probarlo con la instancia de pruebas
Antes del pase a producción se puede probar con la instancia de pruebas, poniendo su id en `POWERSYNC_INSTANCE_ID` y la cadena de `powersync_role` del proyecto de pruebas en `NEON_POWERSYNC_URL`:
1. **Run workflow** con `prender`: la instancia pasa a *Running* en el dashboard.
2. **Run workflow** con `apagar`: se desaprovisiona, y en Neon queda solo `wal_proposer_slot`.
3. **Run workflow** con `auto`: con las carreras reales de la web, tiene que decir por qué la prende o la apaga.

Al terminar, borrar `POWERSYNC_INSTANCE_ID` (o cambiarla por la de producción) para que la corrida diaria no siga prendiendo la de pruebas.
