# Servicio de PowerSync en PowerSync Cloud con Neon

Complementa las decisiones [08] y [13], y `cerrar-spike-sync.md`. Explica cómo se levanta el servicio que conecta la base web (Postgres en Neon) con las notebooks. No hace falta Docker.

## Por qué un proyecto de Neon aparte para las pruebas
Activar la replicación lógica en Neon tiene tres consecuencias:
- **Vale para todo el proyecto**, incluidas sus branches.
- **No se puede deshacer.**
- **Reinicia las computadoras de la base**, lo que corta las conexiones activas.

Además, mientras PowerSync está conectado la base no se suspende por inactividad, y eso consume horas de cómputo.

Por eso las pruebas (y el cierre del spike) se hacen en un **proyecto de Neon nuevo, solo para pruebas**. El proyecto de producción de la web se habilita recién cuando se ponga en marcha la sincronización real, y eso se coordina con el equipo de la web.

## 1. Base de pruebas en Neon
1. En https://console.neon.tech creá un proyecto nuevo, por ejemplo `cap-sincronizacion-pruebas`, en **AWS US East 1 (N. Virginia)**, la misma región que producción. Cuando pregunte qué más necesita la app, elegí **Just Postgres for now**. Cuando ofrezca comandos para conectar la app, elegí **I'll connect it later**: esos comandos escriben la cadena con la contraseña en un archivo de la app.
2. En **Connect**, desactivá **Connection pooling** y copiá la cadena de conexión directa (la que no tiene `-pooler` en el host).
3. Desde `backend/` del repo web, con esa cadena en la variable de entorno, aplicá las migraciones de la web y las del sistema de chips:
   ```bash
   DATABASE_URL="<cadena directa>" npx prisma migrate deploy
   ```
4. **Settings > Postgres > Logical replication > Enable.** Para comprobarlo, corré `SHOW wal_level;` en el **SQL Editor**: tiene que devolver `logical`.
5. En el **SQL Editor**, borrá el ejemplo que trae (crea la tabla `playing_with_neon`, que entraría en la publicación) y creá el usuario de PowerSync y la publicación. La publicación tiene que llamarse `powersync`, y la contraseña la elegís vos (no la compartas por el grupo):
   ```sql
   CREATE ROLE powersync_role WITH REPLICATION BYPASSRLS LOGIN PASSWORD '<contraseña larga>';
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO powersync_role;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO powersync_role;
   CREATE PUBLICATION powersync FOR ALL TABLES;
   ```
   Para comprobarlo, `SELECT pubname FROM pg_publication;` tiene que devolver `powersync`, y `SELECT rolname, rolreplication FROM pg_roles WHERE rolname = 'powersync_role';` tiene que mostrar `t`.

## 2. Instancia en PowerSync Cloud
1. Creá la cuenta en https://dashboard.powersync.com y un proyecto, por ejemplo `cap-sincronizacion-pruebas`. Dejá tildada solo la instancia **Development**, en región **US**. La región no se puede cambiar después.
2. **Connect Postgres Manually** (no la configuración guiada de Supabase). Pegá la cadena directa en **URI**. Después:
   - cambiá **Username** a `powersync_role` y **Password** a su contraseña;
   - dejá **SSL Mode** en `verify-full`, los certificados vacíos y **Replication Slot Failover** sin tildar;
   - tocá **Test Connection** y después **Save Connection**.
3. **Sync Streams.** Pegá el YAML de `sync-rules.md` tal cual, tocá **Validate** y, si no quedan errores ni avisos de tablas no encontradas o de alias, tocá **Deploy**. Las tablas y columnas con mayúsculas van entre comillas (ver "A validar en el servicio de PowerSync" en `sync-rules.md`).
4. **Client Auth > HS256 Authentication Tokens**, con el **+**:
   - **KID:** un nombre corto, por ejemplo `cap-1`. Es el valor de `POWERSYNC_JWT_KID`.
   - **Secreto:** `POWERSYNC_JWT_SECRET` se genera al azar, nunca a mano. Por ejemplo, 32 bytes en hexadecimal, que se pegan en el `.env` sin problemas de caracteres:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
     El backend firma con ese texto, así que en el dashboard va el mismo texto en *base64url*. Se convierte en tu terminal, sin pegarlo en ningún chat:
     ```bash
     node -e "console.log(Buffer.from(process.argv[1]).toString('base64url'))" "<POWERSYNC_JWT_SECRET>"
     ```
   - **JWT Audience:** si no se configura una, el `aud` tiene que ser la URL de la instancia (**Connect** en la barra de arriba). Es el valor de `POWERSYNC_AUDIENCE`, o de `POWERSYNC_URL` si no se define la audiencia.
   - Tocá **Save and Deploy**.
5. Anotá la URL de la instancia: es `POWERSYNC_URL`.

## 3. Variables de la notebook de prueba
En `backend/.env` (no se sube al repo):
- `POWERSYNC_URL`: la URL de **Connect**, exactamente igual (sin `/` al final si no la tiene), porque es también la audiencia del token
- `POWERSYNC_JWT_SECRET`: el texto original en hexadecimal, no la versión base64url
- `POWERSYNC_JWT_KID`
- `POWERSYNC_AUDIENCE`: solo si se configura una audiencia propia en el dashboard

El secreto de la instancia de pruebas no se reutiliza en producción: para producción se genera otro.

Con eso se corre el spike (`cerrar-spike-sync.md`).

## Cuando no se está probando
Esto mismo se usa en producción entre carreras (`pase-a-produccion.md`, "En cada carrera").

Mientras PowerSync está conectado, Neon no suspende la base y consume horas del plan (decisión [13]).
- **En Neon,** en **Computes > Edit**, el tamaño del proyecto de pruebas queda fijo en **0.25 CU**, mínimo y máximo. Así nunca consume más de unas 6 CU-hours por día.
- **Al terminar de probar,** en PowerSync, **Settings > Deprovision Instance**. Detiene la replicación y borra lo sincronizado, pero conserva la configuración (conexión, Sync Streams y Client Auth).
- **Después de desaprovisionar,** en el SQL Editor de Neon, `SELECT slot_name, active FROM pg_replication_slots;` solo tiene que mostrar `wal_proposer_slot` activo. Ese slot es interno de Neon: no se toca. Si queda otro slot con `active = f` (el de PowerSync), se borra con `SELECT pg_drop_replication_slot('<slot_name>');`. Un slot inactivo hace que Neon guarde todo el historial de cambios y ocupe almacenamiento.
- **Para volver a probar,** se vuelve a desplegar las Sync Streams (**Deploy**). La instancia arranca y hace la descarga completa desde cero. Las notebooks de prueba se vuelven a sincronizar solas.

## Pendiente
- La verificación 8 del spike necesita al menos una `ClaveRespaldo` con `claveCifrada` en la base de pruebas. Se puede cargar recién cuando exista la subida o la generación de claves en la web.
- La duración máxima del token que acepta el servicio: el backend firma tokens de 1 hora.
