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

`npm run dist`: compila backend, frontend y Electron, reconstruye `better-sqlite3` para Electron, copia a `backend/node_modules-produccion` solo las dependencias que usa el backend y genera el instalador en `release/` (por ejemplo `CAP Setup 1.0.0.exe`). Al terminar vuelve a dejar `better-sqlite3` listo para el modo desarrollo. No publica nada: sirve para probar en este equipo.

`npm run dist:publicar`: lo mismo, pero sube el instalador a `CAP-releases`. Lo usa GitHub Actions (ver "Repartir una versión"); no hace falta correrlo a mano.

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
- **Actualizar:** es automático (decisión [05], "Actualizaciones automáticas"). La app busca versiones nuevas en `Lauti-Amado/CAP-releases` al arrancar y cada 6 horas, las descarga, avisa con una notificación y las instala al cerrarse. Mientras se instala se ve una barra de progreso: hay que esperar a que termine antes de volver a abrirla. Conserva la base, los secretos y los respaldos, y aplica las migraciones pendientes al abrir.
  - A mano también funciona: ejecutar el instalador de la versión nueva con la app cerrada.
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

## PUBLICACIÓN AUTOMÁTICA (UNA SOLA VEZ)
1. **Repo de releases:** en GitHub, crear el repo **público** `Lauti-Amado/CAP-releases` con un README (tiene que tener al menos un commit). No lleva código: solo las releases con los instaladores.
2. **Token:** en GitHub, *Settings* → *Developer settings* → *Personal access tokens* → *Fine-grained tokens* → *Generate new token*:
   - *Repository access*: *Only select repositories* → `CAP-releases`;
   - *Permissions* → *Contents*: *Read and write*;
   - vencimiento: el máximo que permita. Anotar la fecha para renovarlo.
3. **Secret:** en el repo `CAP`, *Settings* → *Secrets and variables* → *Actions* → *New repository secret*, con el nombre `CAP_RELEASES_TOKEN` y el token como valor. El token no se pega en ningún otro lado: ni en el chat, ni en el repo, ni en `.env`.

Si el token vence, el workflow falla al publicar: se genera otro igual y se reemplaza el valor del secret.

## REPARTIR UNA VERSIÓN
Recién cuando la versión se va a instalar en las notebooks del CAP:

1. Con todo mergeado en `develop`, subir el número de versión. El comando actualiza `package.json` y `package-lock.json`, hace el commit y crea la etiqueta, todavía solo en este equipo:
   - `npm version patch -m "chore(release): %s"` para correcciones (`1.0.0` → `1.0.1`).
   - `npm version minor -m "chore(release): %s"` para funcionalidades nuevas (`1.0.0` → `1.1.0`).
2. `git push --follow-tags` para subir el commit y la etiqueta. GitHub Actions (*Actions* → *Publicar instalador*) arma el instalador y lo deja como **borrador** en las releases de `CAP-releases`. Tarda unos minutos.
3. Descargar el `.exe` del borrador y probarlo en Windows 10 y 11 (ver arriba). Para probar la actualización, instalar primero la versión anterior y comprobar que, al publicar, se actualiza sola.
4. Si funciona, en el borrador elegir **Latest** en *Release label* y tocar **Publish release**. Tiene que quedar con el cartel verde *Latest*: la app solo ve la release marcada como última, y GitHub no siempre la marca solo. Desde ese momento, las notebooks la descargan la próxima vez que se abren (o dentro de las 6 horas, si están abiertas) y la instalan al cerrarse.
5. Si algo falla: borrar el borrador y su etiqueta en `CAP-releases`, corregir en una rama y repetir desde el paso 1 con la versión siguiente. Una etiqueta ya subida a `CAP` no se reutiliza.

**Notebooks nuevas, o la primera versión que trae las actualizaciones:** se instala a mano con el `.exe` de la release, en un pendrive. Al abrirla por primera vez, un Administrador inicia sesión para configurarla. **Nunca** subir `cap-config.json` a una release.

Copiado desde un pendrive, Windows no muestra el aviso *Windows protegió su PC*. Si el `.exe` se descargó de internet, se puede quitar el aviso antes de instalar: clic derecho → *Propiedades* → tildar *Desbloquear*.
