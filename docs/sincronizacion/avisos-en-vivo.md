# Avisos en vivo: semáforo y recarga de pantallas

Con la sincronización, los datos de una notebook cambian sin que nadie toque esa notebook: bajan de la web, de otra notebook, o llegan completos en la primera bajada después del login. Sin avisos, una pantalla abierta mostraba lo que había al abrirla hasta que se volvía a entrar, y el semáforo tardaba hasta 15 segundos en cambiar.

Ahora el backend avisa al instante y el frontend se actualiza solo, sin ruedita ni parpadeo.

## Backend
- **`GET /api/sincronizacion/eventos`** (Server-Sent Events, con sesión): una sola conexión por ventana.
  - `estado`: lo mismo que `GET /api/sincronizacion/estado`. Se manda al conectarse y cada vez que cambia algo del semáforo (conexión, subida, bajada, error, cambios pendientes, sesión).
  - `cambios`: `{ "tablas": ["Carrera", "Inscripcion", ...] }`, cada vez que cambian filas de la base local, ya sea porque bajaron por la sincronización o porque las escribió este equipo. Los nombres son los de `schema.prisma`.
- **`sync/avisosSincronizacion.ts`** escucha el SDK de PowerSync desde que se abre la base (también en el primer arranque, antes del login): `statusChanged` para el estado y `onChange` sobre todas las tablas para los cambios. Junta las ráfagas (200 ms) en un solo aviso. PowerSync guarda cada tabla como `ps_data__<Tabla>`: los nombres se traducen antes de avisar.
- **`services/sincronizacionEnVivo.service.ts`** guarda las conexiones abiertas y les escribe los eventos. No manda filas: cada pantalla vuelve a pedir lo suyo a la API, que sigue siendo la única fuente de verdad.
- Con `BASE_LOCAL=prisma` no hay sincronización: el estado llega gris una vez y no hay avisos de cambios. Las pantallas siguen recargando después de sus propias acciones, como antes.
- El aviso propio de la clasificación (`/api/carreras/{id}/clasificacion/eventos`) sigue igual: cubre las escrituras de este equipo en modo Prisma.

## Frontend
- **`context/SincronizacionContext.tsx`** abre la conexión una vez para todo el sistema (debajo de `PrivateRoute`) y reparte los avisos.
  - Si la conexión se corta y vuelve, avisa a todas las pantallas que recarguen, por si se perdió algún aviso.
  - Escucha también los eventos `online`/`offline` de Windows: sin red, el semáforo pasa a rojo al instante, sin esperar a que PowerSync note que se cortó la conexión.
- **`useEstadoSincronizacion`** y **`useDniDuplicados`** leen del contexto: ya no consultan cada 15 y 60 segundos.
- **`useRecargaEnVivo(tablas, recargar)`** vuelve a ejecutar `recargar` cuando cambian las tablas que muestra la pantalla. Junta los avisos de 300 ms en una sola recarga.
- **`useVersionEnVivo(tablas)`**, para pantallas que cargan en un `useEffect`: se suma `version` a las dependencias del efecto y, adentro, `esRecargaEnVivo()` indica si esa ejecución viene de un aviso.
- **`utils/tablasEnVivo.ts`** tiene los grupos de tablas de cada pantalla (carreras, inscripciones, clasificación, categorías, usuarios, certificados).

## Reglas para que la recarga no se note
1. **Sin ruedita:** en una recarga en vivo no se pone `cargando` en `true`.
2. **Sin borrar lo que se muestra:** si la recarga falla, se deja lo último que se cargó y no se muestra el error.
3. **Sin pisar lo que se está escribiendo:**
   - en los formularios con `react-hook-form` (roles, puesto manual, modificar clasificación), una recarga no hace `reset` si el formulario ya tiene cambios (`isDirty`);
   - en Nueva inscripción solo se recargan las opciones (cupos y stock), nunca lo que se completó;
   - el formulario de asignación del kit guarda su propio estado.
4. **Sin recargas en cadena:** `CarreraProvider` conserva los objetos de las carreras que no cambiaron. Así, las pantallas que dependen de "la carrera actual" no vuelven a cargar todo cada vez que llega un aviso.

**Pantalla nueva que muestre datos de la base:** usar `useRecargaEnVivo` o `useVersionEnVivo` con el grupo de tablas que corresponda, cumpliendo estas reglas.
