# [11] - Requisitos pendientes en la entrega de kits

- **Afecta:** backend, frontend y base de datos compartida con el sistema web
- **Estado:** aplicado

## Contexto y problemática
La web cierra las inscripciones el día de la entrega de kits, así que una inscripción sin pago o sin apto médico vigente en ese momento no debería existir: el corredor en realidad no está inscripto. Aun así llegan corredores a la mesa en esa situación y el sistema los mostraba como "Para entrega" y ofrecía "Entregar kit", cuando el backend ya rechazaba la entrega.

## Decisión
- En la entrega de kits, si falta el pago o el apto médico, no se ofrece "Entregar kit": se muestra "Falta requisito" y desde ahí se resuelve en el momento. El apto se carga con su fecha de vencimiento (`POST /api/inscripciones/{id}/apto-medico`) y el pago se confirma con `POST /api/inscripciones/{id}/pago`.
- Confirmar el pago pasa la `Compra` a `Pagada` con método `Pago_presencial`, crea su `Comprobante` (titular: el corredor; monto: el total de la compra) y pasa la inscripción de `En_proceso` a `Pagada`. Solo se permite en etapa `Entrega_kits` y con la compra `En_proceso`. Queda registrado en la trazabilidad como modificación de la inscripción.
- Se cambia el método a `Pago_presencial` aunque la compra fuera web, porque el sistema solo descarga los comprobantes presenciales (`sync-rules.md`) y es el único que puede anularlos y reponer stock.
- **No se agrega ningún estado:** `EstadoInscripcion` queda igual. "Falta requisito" no se guarda: el frontend lo muestra cuando la inscripción está `Pagada` o `En_proceso` y el backend informa `requisitosPendientes` (`rules/requisitosKit.rules.ts`).
- El apto médico es obligatorio desde 10 km, sea la distancia competitiva o participativa, y opcional en las menores (`rules/aptoMedico.rules.ts`; en el frontend, `requiereAptoMedico` de `utils/inscripcion.ts`).

## Consecuencias
- El filtro "Para entrega" del listado sigue filtrando por el estado real (`Pagada`), por lo que una inscripción con requisitos pendientes puede aparecer en él aunque la tabla diga "Falta requisito".
- Una compra web `En_proceso` modificada acá puede entrar en conflicto con la web al sincronizar; la política es la de `restricciones-locales.md`.
