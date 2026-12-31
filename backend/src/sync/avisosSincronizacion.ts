//backend/src/sync/avisosSincronizacion.ts
// Conecta el SDK de PowerSync con los avisos en vivo del frontend (services/sincronizacionEnVivo.service.ts):
// cada cambio de estado y cada cambio de filas de la base local se avisa al instante a las pantallas abiertas,
// para que el semáforo y los datos se actualicen sin que nadie refresque.
import { COLUMNAS_POWERSYNC } from "./columnasPowerSync.generated";

// Varios cambios seguidos (por ejemplo, la primera bajada completa) se juntan en un solo aviso
const ESPERA_CAMBIOS_MS = 200;
const ESPERA_ESTADO_MS = 150;

export const TABLAS_SINCRONIZADAS = Object.keys(COLUMNAS_POWERSYNC);

export type FuenteDeSincronizacion = {
    registerListener(listener: { statusChanged?: (estado: unknown) => void }): () => void;
    onChange(
        handler: { onChange: (evento: { changedTables: string[] }) => void },
        opciones: { tables: string[]; throttleMs: number },
    ): () => void;
};

// PowerSync guarda cada tabla como ps_data__<tabla> (o ps_data_local__<tabla>) y expone una vista con el nombre real
export function nombresDeTablas(cambiadas: string[], conocidas: string[] = TABLAS_SINCRONIZADAS): string[] {
    const reales = new Set<string>();
    for (const nombre of cambiadas) {
        const sinPrefijo = nombre.replace(/^ps_data_local__/, "").replace(/^ps_data__/, "");
        if (conocidas.includes(sinPrefijo)) reales.add(sinPrefijo);
    }
    return [...reales];
}

export function escucharSincronizacion(
    base: FuenteDeSincronizacion,
    avisarEstado: () => void,
    avisarCambios: (tablas: string[]) => void,
): () => void {
    let temporizadorEstado: ReturnType<typeof setTimeout> | undefined;
    const dejarEstado = base.registerListener({
        statusChanged: () => {
            clearTimeout(temporizadorEstado);
            temporizadorEstado = setTimeout(avisarEstado, ESPERA_ESTADO_MS);
        },
    });
    const dejarCambios = base.onChange(
        {
            onChange: ({ changedTables }) => {
                try {
                    avisarCambios(nombresDeTablas(changedTables));
                    // La cantidad de cambios pendientes de subida también es parte del semáforo
                    avisarEstado();
                } catch (error) {
                    console.error("No se pudieron avisar los cambios de la base local", error);
                }
            },
        },
        { tables: TABLAS_SINCRONIZADAS, throttleMs: ESPERA_CAMBIOS_MS },
    );
    return () => {
        clearTimeout(temporizadorEstado);
        dejarEstado();
        dejarCambios();
    };
}
