//electron/window.ts
import { app, BrowserWindow, screen, type Rectangle } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { IS_DEV, PUERTO } from './server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let ventanaPrincipal: BrowserWindow | null = null;
let ventanaCarga: BrowserWindow | null = null;

//Tamaño, posición y si estaba maximizada al cerrar, para abrir la ventana como la dejó el usuario
type EstadoVentana = { bounds: Rectangle; maximizada: boolean };
const TAMANIO_INICIAL = { width: 1200, height: 800 };

//La barra de título la dibuja la página (BarraVentana.tsx); Electron solo pone encima los botones de la ventana.
//Color y alto tienen que coincidir con COLOR_BARRA_VENTANA y ALTO_BARRA_VENTANA del frontend
const BARRA_TITULO = { color: '#157347', symbolColor: '#ffffff', height: 32 };
const rutaEstadoVentana = () => path.join(app.getPath('userData'), 'ventana.json');

function leerEstadoVentana(): EstadoVentana | null {
    try {
        const estado = JSON.parse(fs.readFileSync(rutaEstadoVentana(), 'utf8')) as EstadoVentana;
        const { x, y, width, height } = estado.bounds;
        if (![x, y, width, height].every(Number.isFinite)) return null;

        //Si se desconectó el monitor donde estaba, se vuelve a la posición por defecto
        const pantalla = screen.getDisplayMatching(estado.bounds).workArea;
        const visible =
            x < pantalla.x + pantalla.width && x + width > pantalla.x &&
            y < pantalla.y + pantalla.height && y + height > pantalla.y;
        return visible ? estado : null;
    } catch {
        return null; // primera vez o archivo dañado: tamaño por defecto
    }
}

function guardarEstadoVentana(ventana: BrowserWindow): void {
    const estado: EstadoVentana = { bounds: ventana.getNormalBounds(), maximizada: ventana.isMaximized() };
    try {
        fs.writeFileSync(rutaEstadoVentana(), JSON.stringify(estado));
    } catch (error) {
        console.error('No se pudo guardar el tamaño de la ventana:', error);
    }
}

export function crearPantallaCarga(): void {
    ventanaCarga = new BrowserWindow({
        width: 700,
        height: 300,
        transparent: true,
        frame: false,
        alwaysOnTop: true
    });

    const pathVentanaCarga = IS_DEV
        ? path.join(__dirname, '../electron/ventanaCarga.html')
        : path.join(__dirname, '../electron/ventanaCarga.html');

    ventanaCarga.loadFile(pathVentanaCarga);
}

export function crearVentanaPrincipal(): void {
    const estado = leerEstadoVentana();
    ventanaPrincipal = new BrowserWindow({
        ...(estado?.bounds ?? TAMANIO_INICIAL),
        minWidth: 1024,
        minHeight: 768,
        show: false,
        titleBarStyle: 'hidden',
        titleBarOverlay: BARRA_TITULO,
        autoHideMenuBar: true, //Se puede ver con alt
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        }
    });

    //Cargar la pantalla
    if (IS_DEV) {
        ventanaPrincipal.loadURL('http://localhost:5173');
        //ventanaPrincipal.webContents.openDevTools();      <-- para debuggear
    } else {
        ventanaPrincipal.loadURL(`http://127.0.0.1:${PUERTO}`);
    }

    ventanaPrincipal.once('ready-to-show', () => {
        if (estado?.maximizada) ventanaPrincipal?.maximize();
        if (IS_DEV) {
            setTimeout(() => {
                if (ventanaCarga) {
                    ventanaCarga.close();
                    ventanaCarga = null;
                }
                ventanaPrincipal?.show();
            }, 0); //Cambiar valor para agregar delay de la pantalla de carga (para ver cómo queda; sino dejar en 0)
        } else {
            if (ventanaCarga) {
                ventanaCarga.close();
                ventanaCarga = null;
            }
            ventanaPrincipal?.show();
        }
    });

    //Cerrar la ventana
    ventanaPrincipal.on('close', () => {
        if (ventanaPrincipal) guardarEstadoVentana(ventanaPrincipal);
    });
    ventanaPrincipal.on('closed', () => {
        ventanaPrincipal = null;
    });
}

export function restaurarVentana(): void {
    if (ventanaPrincipal) {
        if (ventanaPrincipal.isMinimized()) ventanaPrincipal.restore();
        ventanaPrincipal.focus();
    } else {
        crearVentanaPrincipal();
    }
}

export function tieneVentana(): boolean {
    return BrowserWindow.getAllWindows().length > 0;
}