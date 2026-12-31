# Claves de respaldo en el sistema web

## Quién las recibe
Cada cuenta activa con rol **Clasificador y sin rol Administrador** tiene **8 claves** de uso único. Se generan al asignar el rol (y, una única vez, para las cuentas que ya lo tengan). Las genera el sistema donde se asigna el rol: si se asigna desde una notebook, las crea y las sube la notebook, y la web no tiene que generar otras. Si una cuenta pasa a ser Administrador o pierde el rol Clasificador, se anulan sus claves disponibles (si el cambio es en la web, lo hace la web). Una cuenta `Inactiva` no tiene claves: al desactivarla se anulan las disponibles y al reactivarla se genera un juego nuevo. Si la web también activa o desactiva usuarios, debe hacer lo mismo.

## Tablas (idénticas a las del sistema de clasificaciones)
- `ClaveRespaldo`: `id` (UUID), `claveCifrada`, `claveHash` (único), `estado` (Disponible | Utilizada | Invalidada), `fechaHoraUso` (opcional), `usuarioId`, `fechaHoraCreacion`.
- `UsoClaveRespaldo`: `id` (UUID), `claveId`, `fechaHoraUso`. Una fila por cada vez que se usó una clave.

## Formato y almacenamiento
- Formato `XXXX-XXXX`, alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin 0, O, 1, I).
- `claveCifrada`: AES-256-GCM con `CLAVES_RESPALDO_SECRET` (32 bytes en hexadecimal), guardado como `iv.tag.cifrado` en base64.
- `claveHash`: HMAC-SHA256, en hexadecimal, del texto normalizado (mayúsculas y solo A-Z y 0-9), con el mismo secreto.
- La referencia exacta está en `backend/src/utils/claveRespaldo.util.ts`: conviene usar el mismo código.
- El `CLAVES_RESPALDO_SECRET` debe ser el mismo en la web y en todos los equipos.

## Visibilidad (decisión [05])
- Solo el Administrador ve el valor de las claves. Ningún Clasificador las ve.
- `claveCifrada` se descarga únicamente al equipo del Administrador. Los equipos de Clasificador solo reciben `claveHash` y el estado.
- Los equipos locales validan el ingreso de contingencia con `claveHash`.
- La web decide si ofrece su propia pantalla de consulta para el Administrador. Si lo hace, debe usar el mismo secreto de cifrado.

## Sincronización
- El Clasificador descarga el hash y el estado de las claves de todas las cuentas de Clasificador, para que cualquiera pueda ingresar en cualquier equipo.
- La web no debe borrar claves usadas ni anuladas. Si una clave tiene más de un `UsoClaveRespaldo`, se usó en dos equipos sin conexión.
- El sistema local escribe: el cambio de `estado` a Utilizada o Invalidada, `fechaHoraUso`, las filas de `UsoClaveRespaldo` y las claves nuevas (con `claveCifrada`), tanto las que repone solo antes de una carrera como las que genera el Administrador al regenerar las de una cuenta (anula las disponibles y crea 8).  Al desactivar una cuenta anula sus disponibles, y al reactivarla crea 8.  Al asignar el rol Clasificador crea 8, y al quitárselo o darle el rol Administrador anula las disponibles.

## Respaldo local
Si en las 48 horas previas a una carrera una cuenta tiene menos de 2 claves disponibles, el sistema local genera hasta completar 8. Para evitar claves repetidas, la web debería generarlas antes de esa ventana.

## Implementación en la web
Está en el repo web, en `backend/src/sistema-chips/claves/`.
- **Mismo código que las notebooks:** `claveRespaldo.util.ts` es una copia de `backend/src/utils/claveRespaldo.util.ts`. Un test comprueba que el hash y el descifrado dan lo mismo que acá.
- **Al crear una cuenta, cambiarle los roles o desactivarla** desde la web, `services/usuario.services.ts` llama a `alCambiarCuenta`:
  - si la cuenta usa claves (activa, Clasificador y no Administrador) y no tiene ninguna disponible, se le genera un juego de 8;
  - si no las usa, se anulan sus claves disponibles.

  Es la misma regla que aplica la notebook al cambiar roles.
- **Al abrir las inscripciones de una carrera** (Publicada → Activa), `services/carrera.services.ts` completa hasta 8 las claves disponibles de cada cuenta que las usa. Eso pasa días antes de la ventana de 48 horas, así que las notebooks no tienen que reponerlas.
- **Cuentas que ya tenían el rol:** a esas cuentas las claves se les generan una única vez con `npx tsx src/sistema-chips/claves/completarClaves.script.ts`, con `DATABASE_URL` y `CLAVES_RESPALDO_SECRET`. Después, la próxima apertura de inscripciones también las completaría.
- **Errores:** un problema con las claves no frena ni deshace lo que hizo la web; queda en el log. Sin `CLAVES_RESPALDO_SECRET` no se generan claves, pero sí se anulan.
- **Claves que suben las notebooks:** las acepta el endpoint de subida con su `claveCifrada` (`subida-powersync-web.md`). La web nunca borra claves.
