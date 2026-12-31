# Prueba del programa instalado con PowerSync

La sincronización se probó de punta a punta con `npm run dev` (`prueba-punta-a-punta.md`) y el instalador se probó en Windows limpio con la base local de Prisma (`docs/setup/prueba-en-maquina-virtual.md`), pero nunca las dos cosas juntas. Esta prueba cubre lo que solo aparece en el programa instalado: que el instalador lleve los módulos nativos de PowerSync, que la base se cree en la carpeta de datos, que el primer arranque sincronice sin usuarios locales y que las pantallas y el semáforo se actualicen solos (`avisos-en-vivo.md`).

Se hace en la PC de desarrollo, con la app instalada: así llega a la web local sin configurar red. Se repite antes del pase a producción y cada vez que cambie algo de la sincronización o del arranque de Electron.

**Resultado (31/12/2026):** todo OK, con la versión de `develop` que incluye el refresco en vivo y los dos arreglos de "Problemas encontrados".

## Antes de empezar
- **El instalador sale de `develop`** (`npm run dist`, el `.exe` queda en `release/`). Si se prueba algo que todavía no está mergeado, se arma en una rama local que lo junte con `develop` y que **nunca se sube**.
- **La app instalada y `npm run dev` no se pueden abrir a la vez:** tienen el mismo nombre y la segunda no arranca.
- **Dónde queda cada cosa:**
  - programa: `%LOCALAPPDATA%\Programs\sistema-clasificacion-cap\CAP.exe`;
  - datos: `%APPDATA%\sistema-clasificacion-cap` (`production.db`, `secrets.json`, `rfid.json` y `logs\cap.log`).

## 1. Prender el servicio de pruebas
1. En PowerSync Cloud, en la instancia **Development** del proyecto de pruebas, desplegar las Sync Streams (**Deploy**). La instancia hace la descarga completa desde cero. Esperar a que figure como activa.
2. Levantar la web en la PC, como en `prueba-punta-a-punta.md` (puerto 3100):
   ```bash
   cd ~/UTN-DS26-Grupo-1/backend
   npx tsx --env-file="$HOME/web-pruebas.env" src/index.ts
   ```
   Dejar esa terminal abierta.

## 2. Generar la configuración con PowerSync
En otra terminal, en la raíz del repo CAP. Las variables escritas antes del comando tienen prioridad sobre `backend/.env`:
```bash
cd ~/CAP
BASE_LOCAL=powersync POWERSYNC_UPLOAD_URL=http://localhost:3100/api/sistema-chips/subida npm run config:exportar
```
La salida tiene que listar `BASE_LOCAL`, `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET` y `POWERSYNC_UPLOAD_URL`. `POWERSYNC_AUDIENCE` puede faltar: el backend usa `POWERSYNC_URL` como audiencia, que en PowerSync Cloud es lo mismo. Si falta alguno de los otros, revisar `backend/.env`.

`cap-config.json` tiene secretos: no se manda por chat ni se sube al repo. Se borra al terminar.

## 3. Instalar y hacer el primer arranque desde la terminal
El primer arranque es el que más puede fallar, y un cierre sin aviso no siempre deja rastro en `cap.log`. Por eso se abre desde la terminal: así se ve todo lo que imprime la app.
1. Cerrar CAP del todo (sin procesos `CAP` en el Administrador de tareas).
2. En `%APPDATA%\sistema-clasificacion-cap`, para que sea un primer arranque de verdad:
   - borrar `production.db` (con sus `-wal` y `-shm`) y `secrets.json`. Si se quiere volver después a la base de Prisma, en lugar de borrarlos se renombran (`secrets.json.prisma`, y la base la guarda la app sola como `.bak`);
   - si existe `rfid.json`, renombrarlo a `rfid.json.apartado`: sin lector no hace falta, y así la prueba no depende de la CloudBox.
3. Ejecutar el instalador. Se instala y abre la app sola: en la ventana de configuración, tocar **Salir**, así no se guarda nada y el próximo sigue siendo el primer arranque.
4. Abrir la app desde la terminal:
   ```bash
   cd "$LOCALAPPDATA/Programs/sistema-clasificacion-cap"
   ELECTRON_ENABLE_LOGGING=1 ./CAP.exe 2>&1 | tee ~/cap-primer-arranque.txt
   ```
5. **Usar un archivo de configuración** → el `cap-config.json` del paso 2. Sin usuarios locales, la app sincroniza con el token de arranque (`Dispositivo`), baja el personal y muestra el login.

**Mensajes de la terminal que son normales:** `No published versions on GitHub` (no hay releases publicadas), `ERR_INTERNET_DISCONNECTED` y `[PowerSync]: Sync error TypeError: fetch failed` (sin wifi), `Failed to read DnsConfig` (aviso de Chromium). No es normal un `Cannot find module`, un error de un `.node` o que la terminal vuelva al prompt sola.

## 4. Qué comprobar
| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Primer arranque (paso 3) | Aparece el login y la app no se cierra sola |
| 2 | Iniciar sesión con `admin@cap.test` (la cuenta del seed de la web) y abrir **Carreras** | Las carreras de Neon de pruebas aparecen solas a los pocos segundos, sin reiniciar. La nube pasa a verde |
| 3 | Con **Carreras** abierta, cambiar en Neon el nombre de una carrera, **sin refrescar** | El nombre nuevo aparece solo |
| 4 | Desactivar y volver a activar una cuenta Clasificador desde **Administración** | La pantalla se actualiza al instante y la nube pasa un momento a amarillo. En Neon, el usuario queda `Activo` con 8 claves `Disponible` nuevas y `SubidaRechazada` vacía (consultas de `prueba-punta-a-punta.md`) |
| 5 | Con CAP abierto, desconectar el wifi | La nube se pone roja al instante |
| 6 | Volver a conectar el wifi | Vuelve a verde sola en unos segundos |
| 7 | Cerrar CAP con la X (sin cerrar sesión), desconectar el wifi y abrirlo desde el menú Inicio | Entra directo con la sesión guardada y la nube está roja, no "no disponible". Al conectar el wifi, vuelve a verde |
| 8 | Cerrar sesión, cerrar CAP y abrirlo sin wifi; iniciar sesión | Entra con los datos que ya tenía y la nube está roja |
| 9 | Revisar la terminal y `logs\cap.log` | Sin errores de módulos ni de PowerSync, salvo los normales de arriba |

Si algo falla, anotar el número de paso y copiar lo que salió en la terminal en ese momento (sin secretos).

## Problemas encontrados (30/12/2026, ya corregidos)
- **La app se cerraba sola en el primer arranque** (paso 1), justo después de guardar la base vieja como `.bak` y sin dejar ningún error. Al cerrarse la ventana de configuración no quedaba ninguna ventana abierta antes de la pantalla de carga, y `window-all-closed` cerraba la app. Con la base de Prisma la pantalla de carga llegaba a abrirse antes; con PowerSync, el arranque tarda más. Corregido en `electron/main.ts`: hasta que existe la pantalla de carga, quedarse sin ventanas no cierra la app.
- **Carreras quedaba vacía en el primer login** hasta reiniciar (paso 2): la pantalla cargaba antes de que terminara la primera bajada. Corregido con el refresco en vivo (`avisos-en-vivo.md`), que también hace que la nube cambie al instante (pasos 5 y 6).
- **Al reabrir con la sesión guardada, la notebook no sincronizaba** (paso 7): la sincronización arrancaba solo con el login, y al reabrir no hay login sino `GET /api/auth/yo`. La nube mostraba "no disponible", y no se subía ni se bajaba nada hasta volver a iniciar sesión. Corregido en `auth.controller.ts`: `yo` también arranca la sincronización.

## Al terminar
1. Cerrar CAP.
2. En PowerSync, **Settings > Deprovision Instance**. El slot de PowerSync se borra solo; en el SQL Editor de Neon de pruebas, `SELECT slot_name, active FROM pg_replication_slots;` tiene que mostrar solo `wal_proposer_slot` y `wal_retention_slot`, que son internos de Neon y no se tocan.
3. Cortar la web local (Ctrl+C en su terminal).
4. Borrar el `cap-config.json` de la raíz del repo.
5. Si se quiere volver la app instalada a la base de Prisma, en `%APPDATA%\sistema-clasificacion-cap`:
   - borrar `secrets.json` y `production.db` (con sus `-wal` y `-shm`, si existen): es la base de PowerSync de la prueba;
   - renombrar `secrets.json.prisma` a `secrets.json`;
   - renombrar `production.db.prisma-<fecha>.bak` a `production.db` (y, si existen, `…bak-wal` y `…bak-shm` a `production.db-wal` y `production.db-shm`);
   - si se apartó `rfid.json`, devolverle el nombre.
