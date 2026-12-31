//backend/src/sync/powersync.ts
// Única instancia de PowerSync del backend (decisión [08]). Abre el MISMO archivo SQLite que lee Prisma (decisión [03]).
// El frontend no se conecta a PowerSync: recibe el estado y los cambios en vivo por GET /api/sincronizacion/eventos
// (avisosSincronizacion.ts) y puede consultar el estado por GET /api/sincronizacion/estado.
import path from "node:path";
import { PowerSyncDatabase } from "@powersync/node";
import { modoBase } from "../db/modoBase";
import { crearDisparadorTrasSync, duplicadosDetectados, revisarDuplicados } from "./detectorDuplicados";
import { POWERSYNC } from "../config/powersync";
import { ConectorCap, type SesionSincronizacion } from "./conectorCap";
import { colorDeSincronizacion, type EstadoSincronizacion } from "./estadoSincronizacion";
import { crearEsquemaPowerSync } from "./esquemaPowerSync";
import { escucharCambiosEnVivo } from "./avisosEnVivo";
import { escucharSincronizacion } from "./avisosSincronizacion";
import { avisarCambiosLocales, avisarEstadoSincronizacion, hayClientesSincronizacion } from "../services/sincronizacionEnVivo.service";
import { configDesdeEntorno, emitirTokenSincronizacion, rolDeSincronizacion } from "./tokenSincronizacion";

let base: PowerSyncDatabase | null = null;
let sesion: SesionSincronizacion | null = null;
let conectadoComo: string | null = null;
let dejarDeEscuchar: (() => void) | null = null;
let dejarDeAvisar: (() => void) | null = null;

// Si leer la cola de subida tarda (por ejemplo, mientras el SDK abre la base sin conexión), el semáforo no espera
const ESPERA_COLA_MS = 1_000;

// Solo con BASE_LOCAL=powersync (con Prisma las escrituras no pasan por el SDK y no habría nada que subir).
// Además hay que configurar el servicio, la clave con que se firma el token y dónde se suben los cambios
export function sincronizacionHabilitada(): boolean {
    return modoBase() === "powersync" && Boolean(POWERSYNC.url && POWERSYNC.urlSubida && configDesdeEntorno());
}

export function archivoDeLaBase(): { dbFilename: string; dbLocation: string } {
    const url = process.env.DATABASE_URL || "file:./dev.db";
    if (!url.startsWith("file:")) throw new Error(`DATABASE_URL no es un archivo SQLite: ${url}`);
    const completa = path.resolve(process.cwd(), url.slice("file:".length));
    return { dbFilename: path.basename(completa), dbLocation: path.dirname(completa) };
}

export function obtenerPowerSync(): PowerSyncDatabase {
    if (!base) {
        base = new PowerSyncDatabase({ schema: crearEsquemaPowerSync(), database: archivoDeLaBase() });
        // Después de cada sincronización completada se revisa si quedó algún DNI repetido (solo avisa).
        // Al terminar la revisión se avisa el estado, que lleva la cantidad, para que el aviso al Administrador sea inmediato
        const disparar = crearDisparadorTrasSync(() => revisarDuplicados().then((cantidad) => {
            avisarEstadoActual();
            return cantidad;
        }));
        base.registerListener({ statusChanged: (estado) => { disparar(estado); } });
        // El semáforo y las pantallas abiertas se enteran al instante de cada cambio (también en el primer arranque)
        dejarDeAvisar = escucharSincronizacion(base, avisarEstadoActual, avisarCambiosLocales);
    }
    return base;
}

// Manda el estado actual a las pantallas abiertas (solo si hay alguna)
export function avisarEstadoActual(): void {
    if (!hayClientesSincronizacion()) return;
    estadoSincronizacion()
        .then(avisarEstadoSincronizacion)
        .catch((error) => console.error("No se pudo avisar el estado de la sincronización", error));
}

// Se llama al iniciar sesión (cualquier tipo de login). La conexión sigue abierta aunque la persona cierre sesión,
// para que la cola de subida se vacíe; si inicia sesión otra persona, se reconecta con sus credenciales.
// Nunca hace fallar el login: sin internet el SDK reintenta solo.
export async function iniciarSincronizacion(usuario: SesionSincronizacion): Promise<void> {
    if (!sincronizacionHabilitada() || !rolDeSincronizacion(usuario.roles)) return;

    sesion = usuario;
    avisarEstadoActual(); // con sesión, el semáforo deja de estar gris
    if (conectadoComo === usuario.id) return;

    const instancia = obtenerPowerSync();
    const config = configDesdeEntorno()!;
    const conector = new ConectorCap({
        urlPowerSync: POWERSYNC.url!,
        urlSubida: POWERSYNC.urlSubida!,
        sesionActual: () => sesion,
        emitirToken: (s) => emitirTokenSincronizacion(s.id, s.roles, config),
    });

    if (conectadoComo) await instancia.disconnect();
    await instancia.connect(conector);
    conectadoComo = usuario.id;
    // Desde que sincroniza pueden llegar cambios de otras notebooks: se avisan a las pantallas abiertas
    dejarDeEscuchar ??= escucharCambiosEnVivo(instancia);
}

export async function detenerSincronizacion(): Promise<void> {
    if (!base) return;
    dejarDeEscuchar?.();
    dejarDeEscuchar = null;
    dejarDeAvisar?.();
    dejarDeAvisar = null;
    await base.disconnect();
    await base.close();
    base = null;
    conectadoComo = null;
}

export async function estadoSincronizacion(): Promise<EstadoSincronizacion> {
    const habilitada = sincronizacionHabilitada();
    if (!habilitada || !base) {
        return {
            habilitada, haySesion: sesion !== null, conectado: false, conectando: false, subiendo: false, bajando: false,
            pendientesDeSubida: 0, error: null, color: colorDeSincronizacion({
                habilitada, haySesion: sesion !== null, conectado: false, conectando: false, subiendo: false, bajando: false,
                pendientesDeSubida: 0, error: null,
            }),
            ultimaSincronizacion: null,
            ...duplicadosDetectados(),
        };
    }

    const estado = base.currentStatus;
    const datos = {
        habilitada,
        haySesion: sesion !== null,
        conectado: estado.connected,
        conectando: estado.connecting,
        subiendo: estado.dataFlowStatus.uploading === true,
        bajando: estado.dataFlowStatus.downloading === true,
        pendientesDeSubida: await pendientesDeSubida(base),
        error: (estado.dataFlowStatus.uploadError ?? estado.dataFlowStatus.downloadError)?.message ?? null,
    };
    return {
        ...datos,
        color: colorDeSincronizacion(datos),
        ultimaSincronizacion: estado.lastSyncedAt?.toISOString() ?? null,
        ...duplicadosDetectados(),
    };
}

async function pendientesDeSubida(instancia: PowerSyncDatabase): Promise<number> {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const espera = new Promise<number>((resolver) => { temporizador = setTimeout(() => resolver(0), ESPERA_COLA_MS); });
    try {
        return await Promise.race([instancia.getUploadQueueStats().then((stats) => stats.count), espera]);
    } finally {
        clearTimeout(temporizador);
    }
}
