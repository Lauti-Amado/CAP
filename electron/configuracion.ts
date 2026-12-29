//electron/configuracion.ts
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { URL_ACTIVACION } from './web.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

//Variables que puede traer la configuración (de la web o de un archivo); cualquier otra se ignora
const VARIABLES = [
  'CLAVES_RESPALDO_SECRET',
  'BASE_LOCAL',
  'POWERSYNC_URL',
  'POWERSYNC_JWT_SECRET',
  'POWERSYNC_AUDIENCE',
  'POWERSYNC_JWT_KID',
  'POWERSYNC_UPLOAD_URL',
  'BREVO_API_KEY',
  'BREVO_TEMPLATE_CERTIFICADO_ID',
] as const;

type Configuracion = Partial<Record<(typeof VARIABLES)[number], string>>;
type Secretos = Configuracion & { JWT_SECRET?: string };

const rutaSecretos = () => path.join(app.getPath('userData'), 'secrets.json');

function leerSecretos(): Secretos {
  try {
    return JSON.parse(fs.readFileSync(rutaSecretos(), 'utf8')) ?? {};
  } catch {
    return {}; // no existe o está mal escrito: se vuelve a pedir la configuración
  }
}

function guardarSecretos(secretos: Secretos): void {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(rutaSecretos(), JSON.stringify(secretos, null, 2), { mode: 0o600 });
}

//32 bytes en hexadecimal, como lo usa claveRespaldo.util.ts
function secretoValido(valor: unknown): boolean {
  return typeof valor === 'string' && /^[0-9a-f]{64}$/i.test(valor);
}

//Valida lo que llega del archivo o de la web: solo se toman las variables conocidas
function validarConfiguracion(datos: unknown): Configuracion {
  const origen = (datos ?? {}) as Record<string, unknown>;
  const configuracion: Configuracion = {};
  for (const variable of VARIABLES) {
    const valor = origen[variable];
    if (typeof valor === 'string' && valor.trim()) configuracion[variable] = valor.trim();
  }

  if (!secretoValido(configuracion.CLAVES_RESPALDO_SECRET)) {
    throw new Error('Falta CLAVES_RESPALDO_SECRET o no tiene 64 caracteres hexadecimales.');
  }
  if (
    configuracion.BASE_LOCAL === 'powersync' &&
    !(configuracion.POWERSYNC_URL && configuracion.POWERSYNC_JWT_SECRET && configuracion.POWERSYNC_UPLOAD_URL)
  ) {
    throw new Error('Con BASE_LOCAL=powersync faltan datos de PowerSync.');
  }
  return configuracion;
}

function leerArchivo(ruta: string): Configuracion {
  let datos: unknown;
  try {
    datos = JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('El archivo no se puede leer o no tiene el formato correcto.');
  }
  return validarConfiguracion(datos);
}

const MENSAJES_ACTIVACION: Record<number, string> = {
  400: 'Completá el email y la contraseña.',
  401: 'El email o la contraseña no son correctos.',
  403: 'Esa cuenta no es de Administrador o está desactivada.',
  429: 'Demasiados intentos fallidos. Esperá unos minutos y volvé a probar.',
};

//Contrato en docs/integracion/activacion-equipos-web.md. Solo HTTPS, salvo un servidor de prueba en este mismo equipo
export async function activarConWeb(email: string, password: string, url: string = URL_ACTIVACION): Promise<Configuracion> {
  const destino = new URL(url);
  const local = destino.hostname === '127.0.0.1' || destino.hostname === 'localhost';
  if (destino.protocol !== 'https:' && !local) throw new Error('La dirección de activación tiene que usar HTTPS.');

  let respuesta: Response;
  try {
    respuesta = await fetch(destino, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, equipo: os.hostname(), version: app.getVersion() }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error('No hay conexión con el sistema web. La primera vez se necesita internet.');
  }

  if (!respuesta.ok) {
    throw new Error(MENSAJES_ACTIVACION[respuesta.status] ?? `El sistema web no pudo configurar el equipo (error ${respuesta.status}).`);
  }

  let cuerpo: { configuracion?: unknown };
  try {
    cuerpo = await respuesta.json();
  } catch {
    throw new Error('El sistema web respondió algo que no se puede leer.');
  }
  return validarConfiguracion(cuerpo.configuracion);
}

type Resultado = { ok: true } | { ok: false; error: string };

//Ventana propia antes de que exista el backend: inicia sesión contra la web (o, sin internet, usa un archivo exportado)
function pedirConfiguracion(): Promise<Configuracion | null> {
  return new Promise((resolve) => {
    const ventana = new BrowserWindow({
      width: 520,
      height: 640,
      resizable: false,
      autoHideMenuBar: true,
      title: 'Configurar CAP',
      webPreferences: {
        preload: path.join(__dirname, '../electron/preloadActivacion.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    let terminado = false;
    const terminar = (configuracion: Configuracion | null) => {
      if (terminado) return;
      terminado = true;
      ipcMain.removeHandler('activacion:activar');
      ipcMain.removeHandler('activacion:archivo');
      ipcMain.removeAllListeners('activacion:salir');
      if (!ventana.isDestroyed()) ventana.destroy();
      resolve(configuracion);
    };

    ipcMain.handle('activacion:activar', async (_evento, email: unknown, password: unknown): Promise<Resultado> => {
      if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        return { ok: false, error: MENSAJES_ACTIVACION[400] };
      }
      try {
        const configuracion = await activarConWeb(email.trim(), password);
        terminar(configuracion);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: (error as Error).message };
      }
    });

    ipcMain.handle('activacion:archivo', async (): Promise<Resultado> => {
      const { canceled, filePaths } = await dialog.showOpenDialog(ventana, {
        title: 'Elegir cap-config.json',
        filters: [{ name: 'Configuración de CAP', extensions: ['json'] }],
        properties: ['openFile'],
      });
      if (canceled || !filePaths[0]) return { ok: false, error: '' };
      try {
        terminar(leerArchivo(filePaths[0]));
        return { ok: true };
      } catch (error) {
        return { ok: false, error: (error as Error).message };
      }
    });

    ipcMain.on('activacion:salir', () => terminar(null));
    ventana.on('closed', () => terminar(null));

    ventana.loadFile(path.join(__dirname, '../electron/ventanaActivacion.html'));
  });
}

//Devuelve false si el equipo no está configurado y el usuario eligió salir
export async function asegurarConfiguracion(): Promise<boolean> {
  if (!app.isPackaged) return true; // en desarrollo se usa backend/.env

  const secretos = leerSecretos();
  if (secretoValido(secretos.CLAVES_RESPALDO_SECRET)) return true;

  const configuracion = await pedirConfiguracion();
  if (!configuracion) return false;

  guardarSecretos({ ...secretos, ...configuracion });
  return true;
}

//Tiene que llamarse ANTES de importar el backend: env.ts y powersync.ts leen las variables al cargarse
export function cargarVariables(): void {
  const secretos = leerSecretos();
  if (!secretos.JWT_SECRET) {
    secretos.JWT_SECRET = crypto.randomBytes(48).toString('hex'); // único por instalación y persistente
    guardarSecretos(secretos);
  }

  process.env.JWT_SECRET = secretos.JWT_SECRET;
  for (const variable of VARIABLES) {
    const valor = secretos[variable];
    if (valor) process.env[variable] = valor;
  }
}