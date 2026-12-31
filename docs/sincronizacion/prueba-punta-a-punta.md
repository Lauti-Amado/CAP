# Prueba de punta a punta de la sincronización (entorno de pruebas)

Complementa `servicio-powersync-cloud.md` y `cerrar-spike-sync.md`. Corre la app completa con `BASE_LOCAL=powersync` contra el entorno de pruebas:
- la base de Neon `cap-sincronizacion-pruebas`;
- la instancia Development de PowerSync Cloud;
- el backend de la web corriendo en la misma PC, que recibe la subida.

No toca producción ni la base local de desarrollo.

## Qué se necesita
- La base de pruebas con las migraciones de la web, el seed de la web y las claves de respaldo (`completarClaves.script.ts`).
- El repo web en `feature/sistema-chips-tablas` y el repo CAP en una rama que tenga el schema alineado (`refactor/schema-alineado-web` o posterior).

## 1. Backend de la web en la PC (puerto 3100)
Las variables van en un archivo **fuera de los dos repos**, por ejemplo `~/web-pruebas.env`, porque el `.gitignore` de la web solo ignora `.env`:

```
PORT=3100
NODE_ENV=development
DATABASE_URL=<cadena directa de pruebas>
JWT_SECRET=<cualquier texto largo>
POWERSYNC_JWT_SECRET=<el mismo de backend/.env de CAP>
POWERSYNC_AUDIENCE=<la URL de la instancia de PowerSync>
CLAVES_RESPALDO_SECRET=<el mismo de backend/.env de CAP>
```

Desde `backend/` del repo web:
```bash
npx tsx --env-file="$HOME/web-pruebas.env" src/index.ts
```

## 2. Backend de CAP en modo PowerSync, con una base aparte
Las variables del comando pisan las de `backend/.env`. La base `pruebas-sync.db` es nueva, así que `dev.db` no se toca. Desde `backend/` del repo CAP:
```bash
BASE_LOCAL=powersync DATABASE_URL="file:./pruebas-sync.db" POWERSYNC_UPLOAD_URL=http://localhost:3100/api/sistema-chips/subida npm run dev
```
- **Primer arranque:** como no hay usuarios locales, sincroniza con el token de `Dispositivo` y descarga solo al personal.
- **Después:** levantar el frontend como siempre (`npm run dev` en `frontend/`) e iniciar sesión con `admin@cap.test`, la cuenta del seed de la web.

## 3. Comprobaciones
| # | Qué se hace | Qué se espera |
|---|---|---|
| 1 | Arrancar el backend de CAP sin usuarios locales | Se descarga el personal de la web: el login con `admin@cap.test` funciona |
| 2 | Iniciar sesión como Administrador | El semáforo pasa a verde. `GET /api/sincronizacion/estado` no tiene error. Aparecen las carreras de la web |
| 3 | Cambiar algo en la app (por ejemplo, una inscripción presencial) | En Neon aparece la fila, y `SubidaRechazada` queda vacía |
| 4 | Cambiar una fila en Neon (por ejemplo, el nombre de una carrera) | El cambio aparece en la app sin reiniciar |
| 5 | Detener el backend de la web, crear en la app una inscripción presencial con un DNI nuevo, y después insertar en Neon otra Persona con el mismo DNI | Tras la siguiente sincronización, el aviso de DNI duplicados (`dniDuplicados`) muestra 1 |
| 6 | Volver a levantar el backend de la web | La subida se aplica: la Persona de la notebook queda como alias en `AliasSincronizacion` y la inscripción se guarda en la Persona de la web |
| 7 | Fusionar los duplicados desde Administración > Personas duplicadas | El aviso vuelve a 0, y `SubidaRechazada` sigue vacía |

## Si algo falla
- **Semáforo en rojo:** el mensaje del semáforo dice si el token fue rechazado (revisar el KID, el secreto y la audiencia) o si la subida falló (revisar el backend de la web).
- **Algo no llegó a la web:** buscarlo en `SubidaRechazada`, con su motivo. Con el siguiente checkpoint, la notebook vuelve al dato de la web (decisión [03], verificación 8).
