# Endpoints - Rutas del backend

Todas las rutas están implementadas y montadas en `backend/src/app.ts`. Esta lista se verifica contra las rutas reales: si se agrega, cambia o elimina una ruta, hay que actualizarla (ver "Cómo mantener esta lista").

**Permisos:** salvo que se indique otra cosa, toda ruta pide sesión (cookie `token`). En la columna *Permiso*, "Admin" es el rol Administrador, "Clasif." el rol Clasificador y "Ambos" cualquiera de los dos. Los errores de validación responden `400`; sin sesión, `401`; sin permiso, `403`.
 Un usuario `Inactivo` pierde la sesión: cualquier ruta con sesión le responde `401`, aunque su token siga vigente.

#### Autenticación (`/api/auth`)

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `POST` | `/api/auth/login` | Público | Iniciar sesión con email y contraseña. Un usuario `Inactivo` recibe `403` (solo si la contraseña es correcta) |
| `POST` | `/api/auth/contingencia` | Público | Iniciar sesión con email y clave de respaldo de uso único (solo Clasificadores activos). Bloquea el email tras 5 fallos durante 15 minutos |
| `POST` | `/api/auth/logout` | Público | Cerrar sesión |
| `GET` | `/api/auth/yo` | Con sesión | Obtener el usuario autenticado |

#### Usuarios (solo Administrador)

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/usuarios?pagina={n}` | Admin | Listar los usuarios del personal, paginados de a 10 |
| `GET` | `/api/usuarios/{id}` | Admin | Consultar un usuario |
| `PATCH` | `/api/usuarios/{id}` | Admin | Reemplazar sus roles. Body: `{ "roles": ["Administrador", "Clasificador"] }` (al menos uno). Si la cuenta pasa a ser Clasificador sin rol Administrador y está activa, recibe 8 claves de respaldo; si deja de serlo, se anulan las disponibles |
| `PATCH` | `/api/usuarios/{id}/estado` | Admin | Poner un usuario `Activo` o `Inactivo`. Body: `{ "estado": "Inactivo" }`. Al desactivarlo se anulan sus claves de respaldo disponibles; al reactivar a un Clasificador sin rol Administrador se le genera un juego nuevo de 8. Nadie puede desactivarse a sí mismo (`409`) |

#### Claves de respaldo (solo Administrador)

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/claves-respaldo/cuentas` | Admin | Listar las cuentas de clasificadores con la cantidad de claves disponibles de cada una |
| `GET` | `/api/claves-respaldo?usuarioId={id}` | Admin | Consultar las claves de respaldo de una cuenta |
| `PUT` | `/api/claves-respaldo?usuarioId={id}` | Admin | Anular las claves disponibles de una cuenta y generar un juego nuevo de 8 |

#### Carreras

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/carreras?anio={aaaa}` | Ambos | Listar carreras, opcionalmente de un año |
| `GET` | `/api/carreras/{id}` | Ambos | Consultar el detalle de una carrera, su lugar y sus distancias |
| `GET` | `/api/carreras/{id}/detalle` | Ambos | Detalle con la cantidad de inscriptos, inscriptos confirmados (pagados o con kit retirado), kits entregados y clasificados |
| `GET` | `/api/carreras/{id}/actividad?limite={n}` | Ambos | Últimos movimientos de una carrera (kits entregados, inscripciones presenciales y lecturas RFID), los más recientes primero. `limite` de 1 a 50 (10 por defecto) |
| `GET` | `/api/carreras/{id}/modificaciones?entidad={e}&entidadId={id}&usuarioId={id}&pagina={n}&limite={n}` | Admin | Historial de modificaciones manuales (trazabilidad), paginado y con las más recientes primero. `limite` hasta 100 (50 por defecto) |
| `POST` | `/api/carreras/{id}/iniciar` | Admin | Iniciar la carrera: pasa a `En_curso` y crea la clasificación `Pendiente` de cada corredor con kit |
| `POST` | `/api/carreras/{id}/finalizar` | Admin | Finalizar la carrera: pasa a `Finalizada` y guarda la hora de fin |

#### Inscripciones

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/inscripciones` | Ambos | Listar inscripciones, paginadas. Filtros: `carreraId`, `dni` (parcial), `kilometraje`, `tipoDistancia`, `pagado`, `estado`, `anio`, `pagina`, `limite` (hasta 100). Incluye `requisitosPendientes` (`pago` y `aptoMedico`) |
| `GET` | `/api/inscripciones/{id}` | Ambos | Consultar una inscripción |
| `GET` | `/api/carreras/{id}/inscripciones/opciones` | Ambos | Opciones para el formulario de nueva inscripción: datos de la carrera, cupo (máximo y ocupados), distancias con su precio y productos disponibles |
| `GET` | `/api/contactos-emergencia?dni={dni}` | Ambos | Buscar una persona por DNI para usarla como contacto de emergencia |
| `POST` | `/api/carreras/{id}/inscripciones` | Ambos | Crear una inscripción presencial (corredor, distancia, equipo, productos, pago y apto médico) |
| `PUT` | `/api/inscripciones/{id}` | Ambos | Modificar una inscripción (el DNI y la fecha de inscripción no cambian) |
| `DELETE` | `/api/inscripciones/{id}` | Ambos | Anular una inscripción |
| `POST` | `/api/inscripciones/{id}/apto-medico` | Ambos | Cargar un apto médico aprobado. Body: `{ "fechaVencimiento": "AAAA-MM-DD" }`; debe cubrir la fecha de la carrera. Obligatorio desde 10 km (competitiva o participativa); en distancias menores es opcional |
| `POST` | `/api/inscripciones/{id}/pago` | Ambos | Registrar el pago en el lugar de una inscripción pendiente, solo en `Entrega_kits`: la compra pasa a `Pagada` como `Pago_presencial` y se emite su comprobante (`204`) |

#### Entrega de kits y dorsales

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/carreras/{id}/corredores?dni={dni}` | Ambos | Buscar un corredor inscripto en la carrera por DNI. Incluye `requisitosPendientes` (`pago` y `aptoMedico`) |
| `GET` | `/api/carreras/{id}/entregas-recientes?limite={n}` | Ambos | Últimas entregas de kit de la carrera (`limite` de 1 a 50, 5 por defecto) |
| `POST` | `/api/inscripciones/{id}/entrega-kit` | Ambos | Registrar la entrega de un kit y asignar el dorsal |
| `GET` | `/api/inscripciones/{id}/entrega-kit` | Ambos | Consultar la entrega de kit de una inscripción |
| `DELETE` | `/api/inscripciones/{id}/entrega-kit` | Ambos | Deshacer la entrega de un kit (`204`) |
| `GET` | `/api/dorsales?busqueda={texto}` | Ambos | Listar el inventario de dorsales, cada uno con su chip |
| `POST` | `/api/dorsales` | Admin | Crear un dorsal |
| `POST` | `/api/dorsales/inventario` | Admin | Cargar un inventario de dorsales de una vez |
| `GET` | `/api/dorsales/{id}` | Ambos | Consultar un dorsal |
| `PUT` | `/api/dorsales/{id}/chip` | Ambos | Vincular un chip al dorsal. Body: `{ "chipNumero": "..." }` |
| `DELETE` | `/api/dorsales/{id}/chip` | Ambos | Desvincular el chip del dorsal |
| `GET` | `/api/carreras/{id}/dorsales?busqueda={texto}` | Ambos | Listar los dorsales usados en una carrera |
| `GET` | `/api/carreras/{id}/dorsales/{numero}` | Ambos | Consultar un dorsal dentro de una carrera |
| `GET` | `/api/carreras/{id}/chips/{numero}` | Ambos | Identificar un chip (lectura RFID): su dorsal y su entrega en la carrera |

#### Clasificación y resultados

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/carreras/{id}/clasificacion` | Ambos | Clasificación de la carrera, paginada. Filtros: `estado`, `busqueda` (nombre, apellido, DNI o dorsal), `distancia`, `sexo`, `categoria`, `pagina`, `limite` (hasta 100, 20 por defecto) |
| `GET` | `/api/carreras/{id}/clasificacion/tiempo-real?limite={n}` | Ambos | Datos para la vista de clasificación en tiempo real |
| `GET` | `/api/carreras/{id}/clasificacion/eventos` | Ambos | Conexión de avisos en vivo (Server-Sent Events): emite un evento `clasificacion` cada vez que cambia la clasificación, y el frontend vuelve a pedir los datos |
| `GET` | `/api/clasificaciones/{id}` | Ambos | Consultar la clasificación de una inscripción |
| `PATCH` | `/api/clasificaciones/{id}` | Ambos | Cambiar el estado a mano. Body: `{ "estado": "Descalificado" \| "No_finalizo" \| "No_largo" }` |
| `PUT` | `/api/clasificaciones/{id}/resultado` | Ambos | Registrar o corregir el resultado. Body: `{ "puestoGeneral", "tiempoLlegada"?, "estado"? }` (tiempo en milisegundos; si se omite al crear, se calcula desde la largada) |
| `POST` | `/api/carreras/{id}/clasificacion/importar` | Ambos | Importar puestos y tiempos desde Excel. Body: `{ "distancia"?, "filas": [{ "filaNumero", "dni"?, "dorsal"?, "puesto"?, "tiempoLlegada"? }] }` (hasta 5000 filas, tiempo en milisegundos). Identifica a cada corredor por DNI o dorsal o, si no hay ninguno, por el puesto ya cargado. Si una fila no es válida no se importa ninguna. Registra la trazabilidad de cada cambio |
| `POST` | `/api/carreras/{id}/resultados-categoria` | Ambos | Generar los puestos de todas las categorías de la carrera (se hace una vez terminada la clasificación general) |
| `POST` | `/api/carreras/{id}/categorias/{categoriaId}/resultados` | Ambos | Generar los puestos de una sola categoría |

#### Categorías (solo Administrador)

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/categorias` | Admin | Listar las categorías |
| `GET` | `/api/categorias/{id}` | Admin | Consultar una categoría |
| `POST` | `/api/categorias` | Admin | Crear una categoría con sus criterios |
| `PUT` | `/api/categorias/{id}` | Admin | Actualizar una categoría |
| `DELETE` | `/api/categorias/{id}` | Admin | Eliminar una categoría |

#### Certificados

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/carreras/{id}/certificados/candidatos?busqueda={texto}` | Admin | Socios que finalizaron la carrera y pueden recibir certificado (hasta 20) |
| `GET` | `/api/carreras/{id}/certificados/pendientes` | Admin | Certificados en cola por falta de conexión |
| `POST` | `/api/carreras/{id}/certificados/pendientes/reintentar` | Admin | Reintentar el envío de la cola; corta en el primer "sin conexión" |
| `POST` | `/api/inscripciones/{id}/certificado` | Admin | Enviar el certificado de un corredor. `200` si se envió, `202` si quedó en cola sin conexión |
| `GET` | `/api/plantillas-certificado` | Admin | Listar las plantillas |
| `POST` | `/api/plantillas-certificado` | Admin | Crear una plantilla |
| `PUT` | `/api/plantillas-certificado/{id}` | Admin | Modificar una plantilla |
| `PATCH` | `/api/plantillas-certificado/{id}/activar` | Admin | Activar una plantilla (solo una está activa) |
| `DELETE` | `/api/plantillas-certificado/{id}` | Admin | Eliminar una plantilla (no la activa ni la última) |

#### Personas duplicadas (solo Administrador)

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/personas-duplicadas` | Admin | Listar los DNI con más de una persona |
| `GET` | `/api/personas-duplicadas/{dni}?canonicaId={id}&duplicadaId={id}` | Admin | Previsualizar la fusión: las dos personas, qué tiene cada una y los conflictos pendientes. Con más de dos personas hay que indicar el par |
| `POST` | `/api/personas-duplicadas/{dni}/fusionar` | Admin | Ejecutar la fusión. Si quedan conflictos sin resolver responde `409` y no escribe nada |

#### Sincronización

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/sincronizacion/estado` | Con sesión | Estado para el semáforo de la barra: gris, verde, amarillo o rojo, con la cola de subida y el último error. Incluye `dniDuplicados` (cantidad de DNI con más de una Persona, para avisar al Administrador) y `ultimaRevisionDuplicados` |
| `GET` | `/api/sincronizacion/eventos` | Con sesión | Conexión de avisos en vivo (Server-Sent Events) para todo el frontend: emite `estado` (lo mismo que `/estado`) apenas se conecta y en cada cambio, y `cambios` (`{ tablas }`) cada vez que cambian filas de la base local, por la sincronización o por este equipo. Las pantallas vuelven a pedir sus datos (`docs/sincronizacion/avisos-en-vivo.md`) |

#### Lector RFID

| Método | Ruta | Permiso | Propósito |
|---|---|---|---|
| `GET` | `/api/rfid/configuracion` | Admin | Consultar la configuración RFID de esta notebook (`rfid.json`) |
| `PUT` | `/api/rfid/configuracion` | Admin | Guardar la configuración RFID y volver a conectar con la CloudBox. Body: `{ "cloudbox": { "host": "192.168.1.10", "puerto": 8080 }, "codigoLector": 1, "lecturasMinimas": 1, "bounceSegundos": 5, "minutosSinLecturas": 5 }` (`host` vacío o `null` apaga el lector). Devuelve el estado |
| `GET` | `/api/rfid/estado` | Ambos | Estado de la conexión con la CloudBox y del lector: `configurado`, `conexion`, `lector`, `ultimaPasada`, la última lectura de cada antena, `sinLecturasRecientes`, `diferenciaHoraMs` y `sesion` (`docs/rfid/cloudbox.md`) |

## Cómo mantener esta lista
Al agregar, cambiar o eliminar una ruta, actualizar este archivo en el mismo commit. Para comprobar que coincide con el código, mirar las rutas declaradas en `backend/src/routes/*.routes.ts` y su montaje en `backend/src/app.ts`.

## Rutas que no existen
Las versiones anteriores de este archivo listaban rutas que nunca se implementaron: `/api/corredores`, `/api/distancias`, `/api/lugares`, `/api/equipos`, `/api/entregas-kit/{id}`, `POST /api/inscripciones`, `PATCH /api/carreras/{id}` y `PATCH /api/inscripciones/{id}`. Las distancias y el lugar llegan dentro de la carrera (`GET /api/carreras/{id}`) y las distancias con su precio, dentro de las opciones del formulario de inscripción.