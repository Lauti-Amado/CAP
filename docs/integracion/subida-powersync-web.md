# Subida de la cola de PowerSync a la web

Complementa las decisiones [03], [08] y [13]. Define qué recibe la web cuando un equipo local sube sus cambios y cómo responde. **Está acordado e implementado** en el repo web, en `backend/src/sistema-chips/subida/`.

## Endpoint
`POST {POWERSYNC_UPLOAD_URL}` con `Authorization: Bearer <token de sincronización>`. En la web es `POST /api/sistema-chips/subida`. En producción, `POWERSYNC_UPLOAD_URL` es la URL del backend de la web seguida de esa ruta.

El token es el mismo que usa el servicio de PowerSync: HS256, con los claims `sub`, `rol`, `aud` y `exp`. La web lo valida con `POWERSYNC_JWT_SECRET` y `POWERSYNC_AUDIENCE`, que son variables de entorno del backend web:
- verifica la firma, la audiencia y el vencimiento;
- acepta solo los roles `Administrador` y `Clasificador`;
- toma de `sub` quién sube.

## Cuerpo
Una **transacción** de la cola local, con todas las operaciones que el equipo escribió juntas:

```json
{
  "operaciones": [
    { "op": "PUT",    "tabla": "Persona",     "id": "uuid", "datos": { "dni": "30111222", "nombre": "Lucía" } },
    { "op": "PATCH",  "tabla": "Inscripcion", "id": "uuid", "datos": { "estado": "Confirmada" } },
    { "op": "DELETE", "tabla": "Inscripcion", "id": "uuid", "datos": null }
  ]
}
```

- **Tipos de operación:**
  - `PUT` crea la fila. Si ya existe, actualiza solo las columnas que llegaron, así que un reintento no duplica ni falla.
  - `PATCH` cambia solo las columnas que cambiaron. Si la fila no existe en la web, es un rechazo.
  - `DELETE` no lleva datos. Borrar una fila que no existe cuenta como éxito.
- **Nombres:** los de tabla y columna son los del schema compartido.
- **Valores:** las fechas llegan como texto ISO 8601 y los booleanos como `0` o `1`. La web los convierte al tipo de cada columna de Postgres, enums incluidos.
- **Orden:** la web aplica las operaciones en el orden en que llegan, y **todas o ninguna**, en una sola transacción de la base.

## Respuesta
| Respuesta de la web | Cuándo | Qué hace el equipo local |
|---|---|---|
| `200 { "aplicadas": n }` | Aplicó toda la transacción | Da la transacción por subida y sigue con la siguiente |
| `200 { "rechazada": true, "motivo": "..." }` | Rechazo permanente: no aplicó nada y la guardó en `SubidaRechazada` | Igual que arriba: la cola no se frena |
| `401` | Falta el token, es inválido o está vencido | Reintenta con espera; el semáforo pasa a rojo con el mensaje |
| `403` | El token no puede subir (por ejemplo, `Dispositivo`) | Reintenta con espera |
| `503` | La web no está configurada o tuvo un error que se arregla reintentando (por ejemplo, la base caída) | Reintenta con espera |

Los errores responden con el cuerpo `{ "error": "mensaje" }`. El equipo local muestra los primeros 200 caracteres.

## Rechazos permanentes
Son los que no cambian al reintentar:
- un dato inválido;
- una clave foránea o un único repetido (en Postgres, los errores de las clases `22`, `23` y `42`);
- un `PATCH` de una fila que no existe en la web;
- una tabla, columna u operación que no se permite;
- un cuerpo mal formado.

La web responde `200` y guarda la transacción completa en `SubidaRechazada`. Esa tabla existe **solo en la web**, no se sincroniza ni existe en las notebooks. Guarda:
- quién subió y con qué rol;
- la transacción completa;
- la posición de la operación que falló;
- el motivo y el código de Postgres.

Una persona la revisa y decide qué hacer. Así un rechazo no frena la cola en plena carrera. Hay que tener en cuenta que, con el siguiente checkpoint, el equipo vuelve al dato de la web: lo rechazado desaparece de la notebook y solo queda en esa tabla (decisión [03], verificación 8).

Una Persona con un DNI que ya existe en la web no es un rechazo (ver más abajo).

## Qué puede subir cada equipo
- **Tablas permitidas:** solo las que escribe este sistema (`inventario-escrituras-locales.md`). Las que gestiona solo la web no se aceptan desde una notebook: `Producto`, `Distancia`, `DistanciaCarrera`, `Lugar`, `Localidad`, `RolAdministrativo`, `EntidadEmisora` y `PrecioAfiliacion`.
- **Solo con token de Administrador:** `Usuario`, `UsuarioRol`, `PlantillaCertificado` y `CertificadoCarrera`. Son las que en la notebook solo cambia el Administrador.
- **`Usuario`:** solo se acepta `PATCH`, y solo de `estado` y `fechaHoraModificacion` (decisión [01]). Nunca `email` ni `passwordHash`, que se gestionan solo en la web. Los roles llegan como filas de `UsuarioRol`, con ids determinísticos.
- **Ids y fechas:** los envía el equipo local. La web no depende de los defaults de la base.

## Persona con DNI repetido
No es un rechazo: se resuelve con alias según `fusion-persona-dni-web.md` (sección "Implementación en la web").
