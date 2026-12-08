# API
El backend expone todas las rutas bajo el prefijo `/api`, montadas en `backend/src/app.ts` y definidas en `backend/src/routes/`. La lista completa, con permisos y parámetros, está en [`endpoints.md`](endpoints.md) y refleja lo que está implementado.

## Convención de endpoints de la API

Todas las rutas de la API deberán comenzar con el prefijo /api/ y utilizar nombres de entidades en plural, escritos en minúsculas.

### Formato general

`/api/entidades`

### Métodos HTTP

| Método | Uso | Ejemplo |
|---|---|---|
| `GET` | Consultar o listar inscripciones | `/api/inscripciones` |
| `POST` | Registrar una inscripción | `/api/inscripciones` |
| `PUT` | Reemplazar o actualizar una inscripción | `/api/inscripciones/{id}` |
| `PATCH` | Actualizar parcialmente una inscripción | `/api/inscripciones/{id}` |
| `DELETE` | Eliminar una inscripción | `/api/inscripciones/{id}` |

Para consultar un recurso específico, se utilizará su identificador en la ruta. Por ejemplo:

`GET /api/carreras/{id}`

### Criterios de nomenclatura

- Utilizar siempre el prefijo /api/.

- Nombrar las rutas con sustantivos en plural y en minúsculas.

- Utilizar el método HTTP correspondiente a cada operación.

- Evitar incluir verbos de acción en las rutas cuando el método HTTP ya indique la operación.

- Mantener una nomenclatura uniforme en todos los módulos.

- Documentar los parámetros, las respuestas y los permisos de cada endpoint en `endpoints.md` en el mismo commit que lo agrega.
- Las acciones que no son un simple CRUD llevan el verbo como último tramo (por ejemplo `POST /api/carreras/{id}/iniciar` o `POST /api/personas-duplicadas/{dni}/fusionar`).