# Subida de la cola de PowerSync a la web

Complementa las decisiones [03] y [08]. Define qué recibe la web cuando un equipo local sube sus cambios. **Es una propuesta del lado de este sistema: falta acordarla con la web.**

## Endpoint
`POST {POWERSYNC_UPLOAD_URL}` con `Authorization: Bearer <token de sincronización>`.

- El token es el mismo que usa el servicio de PowerSync (HS256, claims `sub`, `rol`, `aud`, `exp`). La web lo valida con la misma clave (`POWERSYNC_JWT_SECRET`) y toma de él quién sube. Solo se aceptan `Administrador` y `Clasificador`.

## Cuerpo
Una **transacción** de la cola local (todas las operaciones que el equipo escribió juntas):

```json
{
  "operaciones": [
    { "op": "PUT",    "tabla": "Persona",     "id": "uuid", "datos": { "dni": "30111222", "nombre": "Lucía" } },
    { "op": "PATCH",  "tabla": "Inscripcion", "id": "uuid", "datos": { "estado": "Confirmada" } },
    { "op": "DELETE", "tabla": "Inscripcion", "id": "uuid", "datos": null }
  ]
}
```

- `PUT`: fila completa (crear o reemplazar). `PATCH`: solo las columnas que cambiaron. `DELETE`: sin datos.
- Los nombres de tabla y columna son los del schema compartido (`schema.prisma`). Las fechas son texto ISO 8601 y los booleanos llegan como `0` o `1`.
- Las operaciones vienen **en el orden en que se escribieron**: la web debe aplicarlas en ese orden y **todas o ninguna** (una transacción de base de datos).

## Respuesta
| Respuesta | Qué hace el equipo local |
|---|---|
| `2xx` | Da la transacción por subida y sigue con la siguiente |
| Cualquier otra (o sin conexión) | Reintenta con espera. La cola queda intacta y el semáforo pasa a rojo con el mensaje |

## Reglas para la web
- **Idempotencia:** un `PUT` con un `id` que ya existe se trata como actualización; un `DELETE` de una fila inexistente es éxito (ver `tablas-propias-en-web.md`). Un reintento tras un corte no debe duplicar ni fallar.
- **Restricciones:** `UNIQUE`, claves foráneas y cascadas se verifican acá, porque son la única garantía entre varios equipos (decisión [03]).
- **Rechazos:** responder error solo ante algo que el equipo no puede arreglar reintentando. Como la cola es FIFO, **un rechazo permanente frena todo lo que está detrás**. Ejemplo conocido: una `Persona` con `dni` repetido (ver `fusion-persona-dni-web.md`).
- **Ids y fechas:** los envía el equipo local. No depender de defaults de la base.
- **Columnas que puede cambiar un equipo:** de `Usuario`, solo `estado` (lo cambia el Administrador, decisión [01]); nunca `email` ni `passwordHash`, que se gestionan solo en la web. Los roles llegan como filas de `UsuarioRol`, con ids determinísticos.

## Propuesta (falta que la web la acepte)
- **Rechazos permanentes:** la web responde `2xx` y guarda la operación rechazada, con el motivo, en una tabla propia (por ejemplo `SubidaRechazada`), para no frenar la cola en plena carrera. Responde con error solo ante lo que se arregla reintentando: caída de la web (`5xx`) o token vencido (`401`). Una Persona con DNI repetido no es un rechazo: se resuelve según `fusion-persona-dni-web.md`.
- **Cuerpo:** el de la sección "Cuerpo", que es el que envía `ConectorCap`. Los errores responden `{ "error": "mensaje" }`; el equipo local muestra los primeros 200 caracteres en el semáforo.
- **Token:** la web lo valida con `POWERSYNC_JWT_SECRET` (HS256), el mismo que configura en el servicio de PowerSync: verifica la firma, `aud` y `exp`, y acepta solo `rol` `Administrador` o `Clasificador` (un token `Dispositivo` nunca sube nada; si llega, se rechaza con `403`).`

## Pendiente de acordar
- Que la web acepte la propuesta anterior (rechazos permanentes, cuerpo y validación del token). Mientras tanto, un rechazo permanente frena la cola, que queda visible en rojo hasta que alguien lo resuelva.