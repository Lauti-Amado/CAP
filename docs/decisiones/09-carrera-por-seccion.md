# [09] - Qué carrera usa cada sección del Clasificador y el dashboard

- **Afecta:** frontend
- **Estado:** aplicado

## Contexto y problemática
Todas las secciones del Clasificador (Entrega de kits, Clasificaciones y Resultados) pedían elegir una carrera, aunque en la práctica solo una tiene sentido en cada etapa: los kits se entregan únicamente en `Entrega_kits`, la clasificación se hace con la carrera que está por largar o largó, y los resultados existen cuando la carrera finalizó. Elegir otra era un error posible. Además el dashboard mostraba la carrera en curso o la próxima "no terminada", y el estado de sincronización era un valor fijo.

## Decisión
La carrera de cada sección se resuelve por su estado (`frontend/src/utils/carreraSeccion.ts`):

| Sección | Carrera | ¿Se elige? |
|---|---|---|
| Entrega de kits | La que está en `Entrega_kits` (si hubiera más de una, la que largue antes) | No |
| Clasificaciones | La que está `En_curso` o, si no hay, la de `Entrega_kits`. Al pasar de una etapa a la otra sigue siendo la misma | No |
| Resultados | Por defecto la última `Finalizada` (resultados listos); se puede cambiar, pero solo entre las `Finalizada` | Sí, solo entre finalizadas |

- Si no hay ninguna carrera que corresponda, la sección muestra un aviso en lugar de un selector (`SinCarreraDisponible`).
- La entrada de la sección (`SeccionRedirect`) lleva a la carrera que corresponde. En Resultados respeta la carrera elegida antes mientras siga finalizada.
- Las rutas con la carrera en la URL pasan por `CarreraSeccionGuard`: una carrera que no corresponde (URL vieja o que cambió de etapa) vuelve a la entrada de la sección. Una carrera que se estaba usando sigue permitida hasta salir de la sección, para que al finalizarla desde Clasificaciones la pantalla no desaparezca.
- Las rutas `seleccionar-carrera` de Entrega de kits y Clasificaciones redirigen a la entrada de la sección, y el breadcrumb "Seleccionar carrera" solo existe en Resultados.
- "Resultados listos" se define como carrera en estado `Finalizada`.

**Dashboard.** Muestra la carrera más próxima en el tiempo, sea cual sea su estado: la que largue antes a partir de hoy (una carrera en curso cuenta como "ahora") y, si ya pasaron todas, la más reciente. La pastilla de la tarjeta muestra el estado real de esa carrera. El estado de sincronización sale de `GET /api/sincronizacion/estado` (gris, verde, amarillo y rojo se muestran como no disponible, actualizado, sincronizando y guardando localmente) con la fecha de la última sincronización.

## Consecuencias
- Si dos carreras estuvieran a la vez en `Entrega_kits`, Entrega de kits y Clasificaciones usan la que largue antes; el resto no se puede abrir desde esas secciones.
- Una carrera `Cancelada` puede aparecer en el dashboard si es la más próxima en fecha.
- El indicador de sincronización de la barra superior (`AccionesNavbar`) y el del dashboard comparten `useEstadoSincronizacion`: consultan `GET /api/sincronizacion/estado` cada 15 segundos y muestran la última sincronización al pasar el mouse.