# Instalación y ejecución
`frontend`, `backend` y el root directory tienen dependencias por separado, lo que quiere decir que cada una maneja su propio `package.json`. 

En el `package.json` del directorio root se encuentran varios scripts para instalar e inicializar el sistema cómodamente.

## EJECUCIÓN
Estando adentro del directorio root (`CAP/`), ejecutar:

`npm run install-all`: descarga TODAS las dependencias del sistema (front + back + electron). Es lo primero que debe hacerse.

`npm run dev`: inicializa en la terminal la app de escritorio electron, que abre la app de escritorio como un proceso y que también levanta front + back

`npm run dev:frontend`: inicializa en la terminal el frontend, abriendo la app en un puerto de la PC. A continuación, ingresa a la dirección en un navegador web para visualizar la interfaz gráfica de la app.

`npm run dev:backend`: inicializa en la terminal el server backend, ocupando un puerto de la PC.


## GENERAR EL INSTALADOR (.exe)
Estando en el directorio root (`CAP/`), en Windows:

`npm run dist`: compila backend, frontend y Electron, reconstruye `better-sqlite3` para Electron, copia a `backend/node_modules-produccion` solo las dependencias que usa el backend y genera el instalador en `release/` (por ejemplo `CAP Setup 1.0.0.exe`). Al terminar vuelve a dejar `better-sqlite3` listo para el modo desarrollo.

Si `electron-builder` falla, ejecutar `npm run rebuild:node` para que `npm run dev:backend` siga funcionando.

## CONFIGURAR UN EQUIPO NUEVO
La primera vez que se abre la app instalada, pide iniciar sesión con una cuenta de Administrador del sistema web (necesita internet). La web devuelve la configuración del equipo y no se vuelve a pedir (`integracion/activacion-equipos-web.md`). Hasta que la web publique ese endpoint, los equipos se configuran con un archivo.

Sin internet, se puede usar un archivo: `npm run config:exportar` genera `cap-config.json` en el directorio root con los valores de `backend/.env`, y en la ventana se elige "Usar un archivo de configuración". Contiene secretos: no se sube al repositorio y se borra del pendrive al terminar.

`npm run activacion:prueba`: simula la web en este equipo, para probar la activación antes de que exista el endpoint real.

## LECTOR RFID (CLOUDBOX)
El lector se activa con un archivo `rfid.json` que tiene la dirección de la CloudBox. Se carga desde Administración > Configuración RFID, o a mano: en el instalado va en la carpeta de datos; en desarrollo, en `backend/rfid.json` (hay un ejemplo en `backend/rfid.example.json`). Sin ese archivo, la clasificación es manual. Detalle en `docs/rfid/cloudbox.md`.

`npm run cloudbox:prueba`: simula una CloudBox en este equipo (`127.0.0.1:4011`, el del ejemplo), que manda pasadas inventadas. Con `-- --epcs <EPC>` usa chips cargados en la base local.

`npm run cloudbox:consola -- <ip> <puerto>`: se conecta a una CloudBox (real o el simulador), deja escribir comandos y muestra lo que llega tal cual. Es para la primera prueba con el equipo y guarda todo en `cloudbox-captura.txt`.

## ACTUALIZAR Y DESINSTALAR
- **Aviso de Windows:** el instalador no está firmado. Si se descargó de internet, Windows muestra *Windows protegió su PC*: *Más información* → *Ejecutar de todas formas*.
- **Actualizar:** ejecutar el instalador de la versión nueva con la app cerrada. Conserva la base, los secretos y los respaldos, y aplica las migraciones pendientes al abrir. Cada versión que se reparte sube el número de `version` en `package.json`.
- **Desinstalar:** desde *Configuración* → *Aplicaciones*. **No borra los datos**: `%APPDATA%\sistema-clasificacion-cap` (base, `secrets.json` y logs) y `Documentos\CAP\backups` quedan. Si se reinstala, no vuelve a pedir la configuración. Para dejar el equipo limpio hay que borrar esas carpetas a mano.

## PROBAR EL INSTALADOR EN UNA MÁQUINA LIMPIA
Si no hay otra PC disponible, se puede usar una máquina virtual: ver `prueba-en-maquina-virtual.md`.

Antes de entregar un instalador hay que probarlo en un Windows 10 y un Windows 11 sin Node, Git ni el proyecto:
1. Instalar y abrir la app: no debe mostrar errores de arranque.
2. Verificar que se crearon `production.db` y `logs/cap.log` en la carpeta de datos de la app (`%APPDATA%`).
3. Iniciar sesión. Mientras los usuarios no lleguen por sincronización, con la base de prueba (`prueba-en-maquina-virtual.md`, parte C).
4. Cerrar la app y abrirla de nuevo: no se repiten las migraciones y los datos siguen.
5. Abrir la app dos veces: la segunda trae la ventana al frente.
6. Cerrar la ventana: no debe quedar ningún proceso `CAP.exe` en el Administrador de tareas.
7. Ejecutar el instalador otra vez con la app cerrada: no pide la configuración y los datos siguen.

## REPARTIR UNA VERSIÓN
Recién cuando la versión se va a instalar en las notebooks del CAP:

1. Con todo mergeado en `develop`, subir el número de versión. El comando actualiza `package.json` y `package-lock.json`, hace el commit y crea la etiqueta, todavía solo en este equipo:
   - `npm version patch -m "chore(release): %s"` para correcciones (`1.0.0` → `1.0.1`).
   - `npm version minor -m "chore(release): %s"` para funcionalidades nuevas (`1.0.0` → `1.1.0`).
2. `npm run dist` y probar el instalador en Windows 10 y 11 (ver arriba). Si algo falla, deshacer la versión con `git tag -d vX.Y.Z` y `git reset --hard HEAD~1`, corregir y volver al paso 1.
3. `git push --follow-tags` para subir el commit y la etiqueta.
4. Subir el `.exe` a una *Release* de GitHub con esa etiqueta. **Nunca** subir `cap-config.json`.
5. Llevar el `.exe` a cada notebook en un pendrive. Al abrirlo por primera vez, un Administrador inicia sesión para configurarla (o, mientras la web no tenga el endpoint, se elige `cap-config.json`, que viaja en el mismo pendrive y se borra al terminar).

Copiado desde un pendrive, Windows no muestra el aviso *Windows protegió su PC*. Si el `.exe` se descargó de internet, se puede quitar el aviso antes de instalar: clic derecho → *Propiedades* → tildar *Desbloquear*.