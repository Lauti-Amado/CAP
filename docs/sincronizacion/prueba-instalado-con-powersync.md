# Prueba del programa instalado con PowerSync

La sincronización se probó de punta a punta con `npm run dev` (`prueba-punta-a-punta.md`) y el instalador se probó en Windows limpio con la base local de Prisma (`docs/setup/prueba-en-maquina-virtual.md`), pero nunca las dos cosas juntas. Esta prueba cubre lo que solo aparece en el programa instalado: que el instalador lleve los módulos nativos de PowerSync, que la base se cree en la carpeta de datos y que el primer arranque sincronice sin usuarios locales.

Se hace en la PC de desarrollo, con la app instalada: así llega a la web local sin configurar red. Se repite antes del pase a producción y cada vez que cambie algo de la sincronización.

## Antes de empezar
- **La versión instalada tiene que incluir todo lo de la sincronización.** Sirve una versión generada desde `develop` con estas ramas mergeadas: `refactor/schema-alineado-web` (schema igual al de la web), `fix/lector-rfid-primera-pasada` y `feature/actualizacion-automatica`. Si todavía no están en `develop`, se arma el instalador en una rama local que las junte (`npm run dist`) y se instala el `.exe` de `release/`.
- **La app instalada abre con la base de Prisma** (por ejemplo, la de la prueba de actualizaciones). Esta prueba la pasa a PowerSync, y al terminar se vuelve atrás (ver "Al terminar").
- **La app instalada y `npm run dev` no se pueden abrir a la vez:** tienen el mismo nombre y la segunda no arranca.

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
La salida tiene que listar `BASE_LOCAL`, `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET` y `POWERSYNC_UPLOAD_URL` (y `POWERSYNC_AUDIENCE` y `POWERSYNC_JWT_KID` si están en `backend/.env`). Si no aparecen, falta alguno de los tres obligatorios de PowerSync en `backend/.env`.

`cap-config.json` tiene secretos: no se manda por chat ni se sube al repo.

## 3. Pasar la app instalada a PowerSync
1. Cerrar CAP del todo (sin procesos `CAP` en el Administrador de tareas).
2. En el Explorador, abrir `%APPDATA%\sistema-clasificacion-cap` y:
   - renombrar `secrets.json` a `secrets.json.prisma`, para que la app vuelva a pedir la configuración;
   - si existe `rfid.json`, renombrarlo a `rfid.json.apartado`. Sin lector no hace falta, y así la prueba no depende de la CloudBox.
3. Abrir CAP. Pide la configuración: **Usar un archivo de configuración** → el `cap-config.json` del paso 2.
4. La app renombra la base de Prisma a `production.db.prisma-<fecha>.bak` y crea la de PowerSync. Como no hay usuarios locales, sincroniza con el token de arranque (`Dispositivo`) y baja el personal.

## 4. Qué comprobar
| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Abrir CAP por primera vez con PowerSync | Aparece el login, sin errores. En la carpeta de datos queda el `.bak` de la base de Prisma |
| 2 | Iniciar sesión con `admin@cap.test` (la cuenta del seed de la web) | Entra. El semáforo de la barra pasa a verde |
| 3 | Abrir Carreras | Aparecen las carreras de Neon de pruebas |
| 4 | Cambiar algo en Neon (por ejemplo, el nombre de una carrera) y refrescar | El cambio aparece en la app |
| 5 | Desactivar y volver a activar una cuenta Clasificador desde Administración | En Neon, el usuario pasa a `Inactivo` y vuelve a `Activo` con 8 claves `Disponible` nuevas; `SubidaRechazada` queda vacía (consultas de `prueba-punta-a-punta.md`) |
| 6 | Cerrar CAP y volver a abrirlo | No pide la configuración, se inicia sesión y los datos siguen |
| 7 | Desconectar el wifi con CAP abierto | La app sigue funcionando y el semáforo pasa a rojo. Al reconectar, vuelve a verde |
| 8 | Revisar `logs\cap.log` | Sin errores de módulos (`Cannot find module`, `.node`) ni de PowerSync |

Si algo falla, anotar el número de paso y copiar las últimas líneas de `cap.log` (sin secretos).

## Al terminar
1. Cerrar CAP.
2. En PowerSync, **Settings > Deprovision Instance**, y en el SQL Editor de Neon de pruebas borrar el slot inactivo de PowerSync (`servicio-powersync-cloud.md`, "Cuando no se está probando"). El `wal_proposer_slot` no se toca.
3. Cortar la web local (Ctrl+C en su terminal).
4. Para volver la app instalada a la base de Prisma, en `%APPDATA%\sistema-clasificacion-cap`:
   - borrar `secrets.json` y `production.db` (con sus `-wal` y `-shm`, si existen): es la base de PowerSync de la prueba;
   - renombrar `secrets.json.prisma` a `secrets.json`;
   - renombrar `production.db.prisma-<fecha>.bak` a `production.db` (y, si existen, `…bak-wal` y `…bak-shm` a `production.db-wal` y `production.db-shm`);
   - si se apartó `rfid.json`, devolverle el nombre.
5. Borrar el `cap-config.json` de la raíz del repo.
