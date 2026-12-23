//backend/src/sync/powersync.ts
// Única instancia de PowerSync del backend (decisión [08]). Abre el MISMO archivo SQLite que lee Prisma (decisión [03]).
// El frontend no se conecta a PowerSync: consulta el estado por GET /api/sincronizacion/estado.
import path from "node:path";
import { PowerSyncDatabase } from "@powersync/node";
import { modoBase } from "../db/modoBase";
import { crearDisparadorTrasSync, duplicadosDetectados } from "./detectorDuplicados";
import { POWERSYNC } from "../config/powersync";
import { ConectorCap, type SesionSincronizacion } from "./conectorCap";
import { colorDeSincronizacion, type EstadoSincronizacion } from "./estadoSincronizacion";
import { crearEsquemaPowerSync } from "./esquemaPowerSync";
import { escucharCambiosEnVivo } from "./avisosEnVivo";
import { configDesdeEntorno, emitirTokenSincronizacion, rolDeSincronizacion } from "./tokenSincronizacion";

let base: PowerSyncDatabase | null = null;
let sesion: SesionSincronizacion | null = null;
let conectadoComo: string | null = null;
let dejarDeEscuchar: (() => void) | null = null;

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
        // Después de cada sincronización completada se revisa si quedó algún DNI repetido (solo avisa)
        const disparar = crearDisparadorTrasSync();
        base.registerListener({ statusChanged: (estado) => { disparar(estado); } });
    }
    return base;
}

// Se llama al iniciar sesión (cualquier tipo de login). La conexión sigue abierta aunque la persona cierre sesión,
// para que la cola de subida se vacíe; si inicia sesión otra persona, se reconecta con sus credenciales.
// Nunca hace fallar el login: sin internet el SDK reintenta solo.
export async function iniciarSincronizacion(usuario: SesionSincronizacion): Promise<void> {
    if (!sincronizacionHabilitada() || !rolDeSincronizacion(usuario.roles)) return;

    sesion = usuario;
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
        pendientesDeSubida: (await base.getUploadQueueStats()).count,
        error: (estado.dataFlowStatus.uploadError ?? estado.dataFlowStatus.downloadError)?.message ?? null,
    };
    return {
        ...datos,
        color: colorDeSincronizacion(datos),
        ultimaSincronizacion: estado.lastSyncedAt?.toISOString() ?? null,
        ...duplicadosDetectados(),
    };
}