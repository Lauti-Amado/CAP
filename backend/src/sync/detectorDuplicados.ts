//backend/src/sync/detectorDuplicados.ts
// Detector de Personas con el mismo DNI (docs/integracion/fusion-persona-dni-web.md). Las vistas de PowerSync no hacen
// cumplir el @unique, así que después de bajar datos puede aparecer un DNI repetido. El detector SOLO AVISA: deja la
// cantidad a la vista del Administrador (estado de sincronización) y la fusión sigue siendo manual desde su pantalla.
// Nunca lanza errores ni modifica datos.
import { modoBase } from "../db/modoBase";

export type BuscarDuplicados = () => Promise<{ dni: string; cantidad: number }[]>;

let cantidad = 0;
let ultimaRevision: Date | null = null;
let enCurso: Promise<number> | null = null;
let pedidaDeNuevo = false;

async function buscarConPrisma(): ReturnType<BuscarDuplicados> {
    const { buscarDnisDuplicados } = await import("../services/personaFusion.service.js");
    return buscarDnisDuplicados();
}

export function duplicadosDetectados(): { dniDuplicados: number; ultimaRevisionDuplicados: string | null } {
    return { dniDuplicados: cantidad, ultimaRevisionDuplicados: ultimaRevision?.toISOString() ?? null };
}

// Revisa una vez. Si llega otro pedido mientras revisa (por ejemplo, otra sincronización), repite al terminar para no
// quedarse con datos viejos, pero nunca corre dos revisiones a la vez.
export function revisarDuplicados(buscar: BuscarDuplicados = buscarConPrisma, ahora: () => Date = () => new Date()): Promise<number> {
    if (enCurso) {
        pedidaDeNuevo = true;
        return enCurso;
    }
    enCurso = (async () => {
        try {
            do {
                pedidaDeNuevo = false;
                try {
                    const duplicados = await buscar();
                    cantidad = duplicados.length;
                    ultimaRevision = ahora();
                } catch (error) {
                    console.error("No se pudo revisar si hay DNI duplicados", error);
                }
            } while (pedidaDeNuevo);
            return cantidad;
        } finally {
            enCurso = null;
        }
    })();
    return enCurso;
}

// Solo con la base de PowerSync: con la de Prisma el @unique del DNI ya impide los duplicados
export function revisarDuplicadosAlArrancar(buscar?: BuscarDuplicados): Promise<number> {
    if (modoBase() !== "powersync") return Promise.resolve(0);
    return revisarDuplicados(buscar);
}

// Para el listener de estado del SDK: revisa cada vez que termina una sincronización (cambia lastSyncedAt)
// y no mientras todavía está bajando datos.
export function crearDisparadorTrasSync(revisar: () => Promise<number> = () => revisarDuplicados()) {
    let ultima: number | null = null;
    return (estado: { lastSyncedAt?: Date | undefined; dataFlowStatus?: { downloading?: boolean } }): boolean => {
        const marca = estado.lastSyncedAt?.getTime() ?? null;
        if (marca === null || marca === ultima || estado.dataFlowStatus?.downloading === true) return false;
        ultima = marca;
        void revisar();
        return true;
    };
}

// Solo para los tests
export function reiniciarDetector(): void {
    cantidad = 0;
    ultimaRevision = null;
    enCurso = null;
    pedidaDeNuevo = false;
}