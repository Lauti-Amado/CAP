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
Se corrieron el 30/12/2026 y todas dieron lo esperado.

| # | Qué se hace | Qué se espera | Resultado |
|---|---|---|---|
| 1 | Arrancar el backend de CAP sin usuarios locales | Se descarga el personal de la web (usuario, Persona y roles): el login con `admin@cap.test` funciona | OK, después de agregar la Persona del personal a `usuarios_personal` (ver "Problemas encontrados") |
| 2 | Iniciar sesión como Administrador | El semáforo pasa de rojo a verde y aparecen las carreras de la web | OK. Mientras el semáforo está en rojo, la descarga todavía no terminó |
| 3 | Desactivar y volver a activar una cuenta Clasificador desde Administración | En Neon, el usuario pasa a `Inactivo`, sus 8 claves disponibles a `Invalidada`, y vuelve a `Activo` con 8 claves `Disponible` nuevas. `SubidaRechazada` queda vacía | OK |
| 4 | Cambiar en Neon el nombre de una carrera | El cambio llega a la notebook sin reiniciar el backend | OK. Las pantallas de clasificación se actualizan solas; el resto, al recargar |
| 5 | Pasar una carrera a `Entrega_kits` en Neon. Detener la web, crear en la app una inscripción presencial para una Persona nueva, crear en Neon otra Persona con el mismo DNI y volver a levantar la web | La Persona de la notebook queda como alias en `AliasSincronizacion`; el Corredor y la inscripción (`Pagada`) quedan en la Persona de la web | OK |
| 6 | Mirar la base local y Administración | La notebook queda con una sola Persona con ese DNI, la de la web, y no aparece el aviso de Personas duplicadas | OK |

### Conclusión sobre los DNI duplicados
Con la sincronización, dos Personas con el mismo DNI no llegan a convivir en una notebook:
- PowerSync no aplica una descarga mientras el equipo tenga cambios sin subir;
- al subirlos, la web traduce la Persona repetida a la suya (`fusion-persona-dni-web.md`);
- con el siguiente checkpoint, la notebook se queda con la de la web.

La fusión desde Administración > Personas duplicadas queda como red de seguridad.

## Problemas encontrados
- **El personal bajaba sin su Persona.** En el primer arranque el login fallaba con un error interno, porque la sesión se arma con la Persona del usuario y el token de `Dispositivo` no la descargaba. Se agregó a la stream `usuarios_personal` (`sync-rules.md`).
- **Una escritura local antes del primer inicio de sesión traba la descarga.** Con `rfid.json` configurado, el backend crea la fila `LectorRFID` al arrancar. Esa escritura no se puede subir con el token de `Dispositivo` (la web responde 403), y PowerSync no aplica la descarga mientras haya cambios sin subir. Resultado: no baja el personal y nadie puede iniciar sesión ("Could not apply checkpoint due to local data"). Para la prueba se apartó `rfid.json`.

## Si algo falla
- **Semáforo en rojo:** el mensaje del semáforo dice si el token fue rechazado (revisar el KID, el secreto y la audiencia) o si la subida falló (revisar el backend de la web).
- **Algo no llegó a la web:** buscarlo en `SubidaRechazada`, con su motivo. Con el siguiente checkpoint, la notebook vuelve al dato de la web (decisión [03], verificación 8).
- **"Could not apply checkpoint due to local data" en el primer arranque:** hay una escritura local antes del primer inicio de sesión (ver "Problemas encontrados").
