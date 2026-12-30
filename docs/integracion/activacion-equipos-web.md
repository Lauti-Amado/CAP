# Activación de equipos nuevos desde la web

Un equipo recién instalado no tiene los secretos que necesita para funcionar sin conexión. La primera vez que se abre, la app muestra una ventana para iniciar sesión con una cuenta de **Administrador del sistema web**, y la web le devuelve la configuración. Después no se vuelve a pedir, ni al reinstalar.

**Está implementado** en el repo web, en `backend/src/sistema-chips/activacion/`. Usa una tabla solo de la web para el bloqueo por intentos fallidos (`BloqueoActivacion`) y no cambia el schema compartido.

## Endpoint
`POST /api/sistema-chips/dispositivos/activar`, **solo por HTTPS**. Como Render atiende por HTTPS y le pasa el pedido a la app por HTTP, en producción la web lo comprueba con `x-forwarded-proto`.

```json
{ "email": "admin@cap.org", "password": "...", "equipo": "NOTEBOOK-1", "version": "1.0.0" }
```

`equipo` (nombre de la PC) y `version` son informativos: sirven para un log, no para decidir.

## Reglas
- Validar email y contraseña igual que el login de la web (bcrypt).
- Solo cuentas **activas** con rol **Administrador**.
- Bloquear el email durante 15 minutos tras 5 intentos fallidos, igual que el acceso de contingencia. Solo cuentan las credenciales incorrectas (401), y un acceso correcto borra los fallos. El bloqueo se guarda en la base, porque Render reinicia la instancia.
- Un email que no existe responde igual que una contraseña incorrecta (`401`), para no revelar qué cuentas existen.
- No guardar ni registrar en logs la contraseña ni la respuesta: lleva secretos. La respuesta va con `Cache-Control: no-store`. En el log quedan solo el email, el equipo y la versión.

## Respuesta `200`
```json
{ "configuracion": { "CLAVES_RESPALDO_SECRET": "…", "BASE_LOCAL": "powersync", "POWERSYNC_URL": "…" } }
```

| Campo | Obligatorio | Qué es |
|---|---|---|
| `CLAVES_RESPALDO_SECRET` | Sí | El mismo de la web: 64 caracteres hexadecimales |
| `BASE_LOCAL` | No | `powersync` cuando el servicio esté listo; si falta, el equipo usa solo la base local |
| `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET`, `POWERSYNC_UPLOAD_URL` | Si `BASE_LOCAL` es `powersync` | Ver decisión [08] |
| `POWERSYNC_AUDIENCE`, `POWERSYNC_JWT_KID` | No | Ver decisión [08] |
| `BREVO_API_KEY`, `BREVO_TEMPLATE_CERTIFICADO_ID` | No | Para enviar certificados |

Cualquier otro campo se ignora.

La web arma la respuesta con sus variables de entorno, que tienen los mismos nombres. Si falta `CLAVES_RESPALDO_SECRET` o no tiene 64 caracteres hexadecimales, responde `503`. También responde `503` si `BASE_LOCAL` es `powersync` y falta `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET` o `POWERSYNC_UPLOAD_URL`. Mientras `BASE_LOCAL` no esté definida en la web, no manda los datos de PowerSync.

## Errores
Cuerpo `{ "error": "mensaje" }`. La app muestra su propio mensaje según el código:

| Código | Cuándo |
|---|---|
| `400` | Faltan el email o la contraseña |
| `401` | Credenciales incorrectas |
| `403` | La cuenta no es de Administrador o está desactivada (o el pedido no llegó por HTTPS) |
| `429` | Demasiados intentos fallidos |
| `5xx` | Error de la web (`503`: a la web le falta la configuración de los equipos) |

La app espera la respuesta hasta 15 segundos.

## Del lado de la app
- La ventana es de Electron (`electron/configuracion.ts` y `ventanaActivacion.html`): aparece antes de arrancar el backend, que necesita los secretos para iniciar.
- La configuración se guarda en `secrets.json`, en la carpeta de datos del equipo.
- Sin internet se puede usar un archivo exportado con `npm run config:exportar` (botón "Usar un archivo de configuración").
- La dirección del endpoint está en `electron/web.ts`.
- Para probar sin la web: `npm run activacion:prueba` levanta un endpoint falso en `http://127.0.0.1:4010` que acepta el Administrador del seed. La app instalada lo usa si se abre con la variable `CAP_URL_ACTIVACION` apuntando a él.
- Para abrir la app instalada apuntando al servidor de prueba, en PowerShell:
  `$env:CAP_URL_ACTIVACION = "http://127.0.0.1:4010/api/sistema-chips/dispositivos/activar"; & "$env:LOCALAPPDATA\Programs\sistema-clasificacion-cap\CAP.exe"`

## Direcciones de producción
El backend de la web está en `https://sistema-web-cap.onrender.com`. Esa dirección no cambia entre deploys, solo si se renombra el servicio en Render, y en ese caso hay que generar un instalador nuevo.
- **Activación** (`electron/web.ts`): `https://sistema-web-cap.onrender.com/api/sistema-chips/dispositivos/activar`
- **Subida** (`POWERSYNC_UPLOAD_URL`, la manda la activación): `https://sistema-web-cap.onrender.com/api/sistema-chips/subida`

El endpoint responde recién cuando se mergea `feature/sistema-chips-tablas` en la web y se cargan las variables en Render.
