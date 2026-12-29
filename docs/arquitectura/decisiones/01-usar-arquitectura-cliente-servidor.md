# [01] - Utilizar arquitectura cliente-servidor

- **Afecta:** frontend y backend
- **Estado:** aplicado

## Contexto y problemática
En una **arquitectura cliente-servidor** hay una división entre el frontend (pantallas visibles) y el backend (lógica y motor de la app).

Debido a que el sistema de clasificaciones debe comunicarse con el sistema web (un servidor) y, además, con el sistema de chips RFID (que técnicamente es otro "servidor" más), el sistema de clasificaciones interactuará con estos como un cliente más con accesos privilegiados.

## Decisión
La aplicación tiene una arquitectura cliente-servidor clásica local, dividiendo backend y frontend por separado. Esto pone al sistema de clasificaciones como un servidor propio capaz de recibir requests del usuario mediante su backend, pero además de actuar como un intermediario que intercepta estas requests y las envía, como un cliente, al servidor web / sistema de chips.

El backend de la aplicación es local (atiende al usuario de la máquina que lo usa) y no tiene un deploy público. No le pide datos a la web pedido por pedido: trabaja siempre sobre su base local y se comunica con la web de tres maneras (decisiones [03] y [08]):
- **Descarga:** PowerSync baja a la base local las tablas que corresponden al rol (`docs/sincronizacion/sync-rules.md`).
- **Subida:** los cambios locales se envían al endpoint de subida de la web (`docs/integracion/subida-powersync-web.md`).
- **Activación:** un equipo nuevo pide su configuración a la web una sola vez (`docs/integracion/activacion-equipos-web.md`).

Con el sistema de chips RFID, el backend es cliente: se conecta por TCP a la CloudBox del lector (decisión [12] y `docs/rfid/cloudbox.md`).

En general, esta decisión permite una mayor facilidad del manejo de requests con URLs y conexiones.