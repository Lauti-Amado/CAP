//electron/main.ts
import { app } from 'electron';
import { crearVentanaPrincipal, crearPantallaCarga, restaurarVentana, tieneVentana } from './window.js';
import { iniciarLogs } from './logger.js';
import { inicializarBackend, apagarBackend } from './server.js';
import { asegurarConfiguracion } from './configuracion.js';
import { iniciarActualizaciones, hayActualizacionDescargada, instalarYCerrar } from './actualizaciones.js';

iniciarLogs();

//Windows necesita el mismo id que usa el instalador (build.appId) para mostrar las notificaciones
app.setAppUserModelId('com.cap.clasificacion');

let cerrando = false;
app.on('before-quit', (evento) => {
  if (cerrando) return;
  evento.preventDefault();
  cerrando = true;
  apagarBackend()
    .catch(console.error)
    .finally(() => {
      if (hayActualizacionDescargada()) instalarYCerrar();
      else app.exit(0);
    });
});

//Previene que el usuario abra la app más de una vez y ejecute más de un server y BD
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

let iniciada = false;
//Entre la ventana de configuración (primer arranque) y la pantalla de carga hay un momento sin ninguna ventana.
//Ese momento no es un cierre: hasta que existe la pantalla de carga, quedarse sin ventanas no cierra la app
let hayVentanaDeLaApp = false;
app.on('second-instance', () => {
  if (iniciada) restaurarVentana();
});

app.whenReady().then(async () => {
  if (!(await asegurarConfiguracion())) {
    app.quit();
    return;
  }

  crearPantallaCarga();
  hayVentanaDeLaApp = true;
  if (!(await inicializarBackend())) return;
  crearVentanaPrincipal();
  iniciada = true;
  iniciarActualizaciones();

  app.on('activate', () => {
    if (!tieneVentana()) crearVentanaPrincipal();
  });

});

app.on('window-all-closed', () => {
  //Al cerrar la ventana de configuración: si se configuró, la app sigue; si se eligió salir, ya llamó a app.quit()
  if (!hayVentanaDeLaApp) return;
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
