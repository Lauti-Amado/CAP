# Activación de equipos nuevos desde la web

Un equipo recién instalado no tiene los secretos que necesita para funcionar sin conexión. La primera vez que se abre, la app muestra una ventana para iniciar sesión con una cuenta de **Administrador del sistema web**, y la web le devuelve la configuración. Después no se vuelve a pedir, ni al reinstalar.

**Lo implementa la web. No requiere cambios en el schema.**

## Endpoint
`POST /api/dispositivos/activar`, **solo por HTTPS**.

```json
{ "email": "admin@cap.org", "password": "...", "equipo": "NOTEBOOK-1", "version": "1.0.0" }
```

`equipo` (nombre de la PC) y `version` son informativos: sirven para un log, no para decidir.

## Reglas
- Validar email y contraseña igual que el login de la web (bcrypt).
- Solo cuentas **activas** con rol **Administrador**.
- Bloquear el email durante 15 minutos tras 5 intentos fallidos, igual que el acceso de contingencia.
- No guardar ni registrar en logs la contraseña ni la respuesta: lleva secretos.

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

## Errores
Cuerpo `{ "error": "mensaje" }`. La app muestra su propio mensaje según el código:

| Código | Cuándo |
|---|---|
| `400` | Faltan el email o la contraseña |
| `401` | Credenciales incorrectas |
| `403` | La cuenta no es de Administrador o está desactivada |
| `429` | Demasiados intentos fallidos |
| `5xx` | Error de la web |

La app espera la respuesta hasta 15 segundos.

## Del lado de la app
- La ventana es de Electron (`electron/configuracion.ts` y `ventanaActivacion.html`): aparece antes de arrancar el backend, que necesita los secretos para iniciar.
- La configuración se guarda en `secrets.json`, en la carpeta de datos del equipo.
- Sin internet se puede usar un archivo exportado con `npm run config:exportar` (botón "Usar un archivo de configuración").
- La dirección del endpoint está en `electron/web.ts`.
- Para probar sin la web: `npm run activacion:prueba` levanta un endpoint falso en `http://127.0.0.1:4010` que acepta el Administrador del seed. La app instalada lo usa si se abre con la variable `CAP_URL_ACTIVACION` apuntando a él.
- Para abrir la app instalada apuntando al servidor de prueba, en PowerShell:
  `$env:CAP_URL_ACTIVACION = "http://127.0.0.1:4010/api/dispositivos/activar"; & "$env:LOCALAPPDATA\Programs\sistema-clasificacion-cap\CAP.exe"`

## Pendiente
- La dirección definitiva de la web, para `electron/web.ts`. Depende de que la web esté publicada en su dominio de producción (que no cambie entre deploys) con este endpoint implementado. Hasta entonces, los equipos se configuran con un archivo.