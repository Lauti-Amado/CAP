//electron/configuracion.ts
import { app, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

//Variables que puede traer el archivo de configuración; cualquier otra se ignora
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

function leerArchivo(ruta: string): Configuracion {
  let datos: Record<string, unknown>;
  try {
    datos = JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('El archivo no se puede leer o no tiene el formato correcto.');
  }

  const configuracion: Configuracion = {};
  for (const variable of VARIABLES) {
    const valor = datos?.[variable];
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

async function pedirConfiguracion(): Promise<Configuracion | null> {
  while (true) {
    const { response } = await dialog.showMessageBox({
      type: 'info',
      title: 'Configurar CAP',
      message: 'Este equipo todavía no está configurado',
      detail: 'Elegí el archivo cap-config.json que te dio el administrador del sistema. Se pide una sola vez.',
      buttons: ['Elegir archivo', 'Salir'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0) return null;

    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Elegir cap-config.json',
      filters: [{ name: 'Configuración de CAP', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) continue;

    try {
      return leerArchivo(filePaths[0]);
    } catch (error: any) {
      dialog.showErrorBox('No se pudo usar el archivo', error.message);
    }
  }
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