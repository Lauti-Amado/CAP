//electron/actualizaciones.ts
//Actualizaciones automáticas (decisión [05]): la app busca versiones nuevas en las releases públicas de
//Lauti-Amado/CAP-releases, las descarga en segundo plano y las instala al cerrarse. Nunca reinicia sola:
//una carrera no se puede cortar a la mitad.
import { app, Notification } from 'electron';
import electronUpdater from 'electron-updater';
import log from 'electron-log/main';
import { IS_DEV } from './server.js';

const { autoUpdater } = electronUpdater;

const CADA_6_HORAS = 6 * 60 * 60 * 1000;
//Si el instalador no llega a lanzarse, la app se cierra igual
const ESPERA_MAXIMA_INSTALACION_MS = 10_000;

let versionDescargada: string | null = null;

export function iniciarActualizaciones(): void {
  if (IS_DEV) return;

  autoUpdater.logger = log;
  autoUpdater.autoDownload = true;
  //La instala instalarYCerrar(), después de apagar el backend, para no cortar la base a mitad de una escritura
  autoUpdater.autoInstallOnAppQuit = false;
  //Con la barra de progreso visible, electron-updater vuelve a abrir la app al terminar si no se desactiva aparte:
  //no se reabre porque se cerró a propósito
  autoUpdater.autoRunAppAfterInstall = false;

  autoUpdater.on('update-downloaded', (info) => {
    versionDescargada = info.version;
    avisar(info.version);
  });
  //Sin internet o sin releases publicadas no es un error de la app: se vuelve a intentar más tarde
  autoUpdater.on('error', (error) => log.warn(`No se pudo buscar actualizaciones: ${error.message}`));

  buscar();
  setInterval(buscar, CADA_6_HORAS);
}

function buscar(): void {
  autoUpdater.checkForUpdates().catch(() => {
    //el detalle ya lo registra el evento 'error'
  });
}

function avisar(version: string): void {
  if (!Notification.isSupported()) return;
  new Notification({
    title: 'Hay una versión nueva de CAP',
    body: `La versión ${version} se instala la próxima vez que cierres la app. Esperá a que termine antes de volver a abrirla.`,
  }).show();
}

export function hayActualizacionDescargada(): boolean {
  return versionDescargada !== null;
}

//Lanza el instalador y cierra la app. El instalador muestra su barra de progreso, así se ve que hay que esperar:
//si se abre la app antes de que termine, faltan archivos y da error. No la vuelve a abrir: se cerró a propósito
export function instalarYCerrar(): void {
  log.info(`Instalando la versión ${versionDescargada} al cerrar.`);
  setTimeout(() => app.exit(0), ESPERA_MAXIMA_INSTALACION_MS);
  try {
    autoUpdater.quitAndInstall(false, false);
  } catch (error) {
    log.error('No se pudo lanzar la actualización:', error);
    app.exit(0);
  }
}
