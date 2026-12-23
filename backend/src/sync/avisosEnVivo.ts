//backend/src/sync/avisosEnVivo.ts
// Avisos en vivo con PowerSync (decisión [03], verificación 10). Los services avisan lo que escribe este equipo
// (notificarClasificacionActualizada), pero lo que baja por sync desde otra notebook no pasa por ningún service.
// Por eso, mientras hay sincronización, se escuchan los cambios del SDK en las tablas que muestra la pantalla de
// clasificación y se avisa a las carreras que tienen esa pantalla abierta.
// Solo avisa (SSE): no regenera los resultados por categoría, porque los calcula y los sube el equipo que cambió la
// clasificación, y si cada notebook los regenerara al recibirlos, subirían todas las mismas filas.
import { avisarClasificacionActualizada, carrerasConClientes } from "../services/clasificacionEnVivo.service";

export const TABLAS_EN_VIVO = ["Carrera", "EjecucionCarrera", "Clasificacion", "Resultado"];

// Corto a propósito: el aviso del service y el de este listener caen dentro de la espera del frontend
// (useClasificacionEnVivo junta los avisos de 300 ms en una sola recarga)
const ESPERA_MS = 100;

export type FuenteDeCambios = {
    onChange(
        handler: { onChange: (evento: { changedTables: string[] }) => void },
        opciones: { tables: string[]; throttleMs: number },
    ): () => void;
};

// Devuelve la función que deja de escuchar
export function escucharCambiosEnVivo(
    base: FuenteDeCambios,
    carreras: () => string[] = carrerasConClientes,
    avisar: (carreraId: string) => void = avisarClasificacionActualizada,
): () => void {
    return base.onChange(
        {
            onChange: () => {
                try {
                    for (const carreraId of carreras()) avisar(carreraId);
                } catch (error) {
                    console.error("No se pudieron enviar los avisos en vivo", error);
                }
            },
        },
        { tables: TABLAS_EN_VIVO, throttleMs: ESPERA_MS },
    );
}