//electron/server.ts
import { app, dialog } from 'electron';
import path from 'path';
import net from 'net';
import { aplicarMigraciones } from './migraciones.js';
import { cargarVariables } from './configuracion.js';

export const IS_DEV = !app.isPackaged;
export let PUERTO = 3000;
let backend: { apagar: () => Promise<void> } | null = null;

function puertoLibre(preferido: number): Promise<number> {
  return new Promise((resolve) => {
    const probar = net.createServer();
    probar.once('error', () => {
      const alt = net.createServer();
      alt.listen(0, '127.0.0.1', () => {
        const p = (alt.address() as net.AddressInfo).port;
        alt.close(() => resolve(p));
      });
    });
    probar.listen(preferido, '127.0.0.1', () => probar.close(() => resolve(preferido)));
  });
}

export function esperarPuerto(host: string, port: number, timeoutMs = 30000): Promise<void> {
  const limite = Date.now() + timeoutMs;
  return new Promise((ok, fallar) => {
    const intentar = () => {
      const s = net.connect({ host, port });
      s.once('connect', () => { s.destroy(); ok(); });
      s.once('error', () => {
        s.destroy();
        if (Date.now() > limite) fallar(new Error(`No respondió ${host}:${port}`));
        else setTimeout(intentar, 250);
      });
    };
    intentar();
  });
}

//Devuelve false si el backend no pudo arrancar
export async function inicializarBackend(): Promise<boolean> {
  if (IS_DEV) {
    console.log('Modo DEVELOP: backend y Vite corren con npm run dev.');
    await Promise.all([esperarPuerto('localhost', 5173), esperarPuerto('127.0.0.1', 3000)]);
    return true;
  }

  try {
    const raiz = app.getAppPath();
    const dbPath = path.join(app.getPath('userData'), 'production.db');

    PUERTO = await puertoLibre(3000);

    // Tienen que estar ANTES del import: env.ts y app.ts las leen al cargarse
    process.env.IS_PACKAGED = 'true';
    process.env.PORT = String(PUERTO);
    process.env.FRONTEND_URL = `http://127.0.0.1:${PUERTO}`;
    process.env.DATABASE_URL = `file:${dbPath}`;
    process.env.BACKUP_DIR = path.join(app.getPath('documents'), 'CAP', 'backups');
    // Configuración RFID de esta notebook (dirección de la CloudBox y parámetros de lectura), en la carpeta de datos
    process.env.RFID_CONFIG = path.join(app.getPath('userData'), 'rfid.json');
        cargarVariables();

    // Con BASE_LOCAL=powersync el esquema lo crea PowerSync al arrancar el backend (inicializarBaseLocal):
    // las migraciones de Prisma no se aplican (crearían tablas reales donde PowerSync necesita vistas).
    if (process.env.BASE_LOCAL !== 'powersync') aplicarMigraciones(dbPath, raiz);

    // @ts-ignore - existe recién después de npm run build
    backend = await import('../backend/dist/index.js');
    await esperarPuerto('127.0.0.1', PUERTO);
    return true;
  } catch (error: any) {
    console.error('Inicialización fallida', error);
    dialog.showErrorBox('Inicialización de servidor fallida', `Error: ${error.message}\n\nLogs: ${app.getPath('userData')}\\logs`);
    app.quit();
    return false;
  }
}

export async function apagarBackend(): Promise<void> {
  await backend?.apagar();
}