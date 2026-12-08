//backend/src/services/clasificacion.reglas.ts
import type { EstadoCarrera, EstadoClasificacion, EstadoInscripcion, EstadoResultado } from "../generated/prisma/client";

// Estados de la carrera en los que existe una clasificación para cargar o corregir
export const ESTADOS_CARRERA_CLASIFICABLE: readonly EstadoCarrera[] = ["En_curso", "Finalizada"];

export function carreraAdmiteClasificacion(estado: EstadoCarrera): boolean {
    return ESTADOS_CARRERA_CLASIFICABLE.includes(estado);
}

// Para clasificar, el corredor debe haber retirado su kit (inscripción Confirmada con dorsal)
export function inscripcionHabilitada(inscripcion: { estado: EstadoInscripcion; tieneEntregaKit: boolean }): boolean {
    return inscripcion.estado === "Confirmada" && inscripcion.tieneEntregaKit;
}

export function puestoEnRango(puesto: number, totalParticipantes: number): boolean {
    return Number.isInteger(puesto) && puesto >= 1 && puesto <= totalParticipantes;
}

// Tiempo transcurrido desde la largada, en milisegundos
export function calcularTiempoDesdeLargada(ahora: Date, largada: Date): number {
    return ahora.getTime() - largada.getTime();
}

export function calcularProgreso(llegados: number, participantes: number): number {
    return participantes === 0 ? 0 : Math.round((llegados / participantes) * 100);
}

// Resumen de la carrera a partir de la cantidad de clasificaciones por estado
export function resumirConteos(conteos: Record<EstadoClasificacion, number>) {
    const participantes = Object.values(conteos).reduce((total, cantidad) => total + cantidad, 0);
    const largaron = participantes - conteos.No_largo;

    return {
        participantes,
        llegados: conteos.Finalizo,
        pendientes: conteos.Pendiente,
        noFinalizaron: conteos.No_finalizo,
        noLargaron: conteos.No_largo,
        descalificados: conteos.Descalificado,
        progreso: calcularProgreso(conteos.Finalizo, largaron),
    };
}

type CambioEstado = { permitido: true } | { permitido: false; motivo: string };

// Cambios manuales de estado (PATCH). "Finalizo" no pasa por acá: lo fija el registro de un resultado.
export function evaluarCambioEstado(
    actual: EstadoClasificacion,
    nuevo: EstadoClasificacion,
    tieneResultado: boolean
): CambioEstado {
    if (nuevo === "Descalificado") return { permitido: true };

    if (nuevo === "No_finalizo" || nuevo === "No_largo") {
        if (actual === "Descalificado") return { permitido: false, motivo: "El corredor está descalificado." };
        if (tieneResultado) return { permitido: false, motivo: "El corredor ya tiene un resultado registrado." };
        return { permitido: true };
    }

    return { permitido: false, motivo: `El estado ${nuevo} no se puede asignar manualmente.` };
}

type FilaOrdenable = {
    resultado: { puestoGeneral: number } | null;
    corredor: { apellido: string; nombre: string };
    distancia: { kilometraje: number; tipoDistancia: string };
};

// Orden de la tabla: por distancia y tipo (cada una tiene su clasificación); dentro de cada una,
// primero los que tienen resultado (por puesto) y luego el resto por apellido y nombre
export function compararPorPuesto(a: FilaOrdenable, b: FilaOrdenable): number {
    if (a.distancia.kilometraje !== b.distancia.kilometraje) {
        return a.distancia.kilometraje - b.distancia.kilometraje;
    }
    if (a.distancia.tipoDistancia !== b.distancia.tipoDistancia) {
        return a.distancia.tipoDistancia.localeCompare(b.distancia.tipoDistancia);
    }

    if (a.resultado && b.resultado) return a.resultado.puestoGeneral - b.resultado.puestoGeneral;
    if (a.resultado) return -1;
    if (b.resultado) return 1;
    return (
        a.corredor.apellido.localeCompare(b.corredor.apellido, "es") ||
        a.corredor.nombre.localeCompare(b.corredor.nombre, "es")
    );
}

export function normalizarDni(dni: string): string {
    return dni.replace(/\D/g, "");
}

export function normalizarDorsal(dorsal: string): string {
    return dorsal.trim().replace(/^#/, "");
}

export type ClasificacionParaImportar = {
    id: string;
    estado: EstadoClasificacion;
    idDistancia: string;
    kilometraje: number;
    inscripcionEstado: EstadoInscripcion;
    dorsal: string | null;
    dni: string;
    resultado: {
        puestoGeneral: number;
        tiempoLlegada: number | null;
        estado: EstadoResultado;
    } | null;
};

export type FilaImportacionEntrada = {
    filaNumero: number;
    puesto?: number | null;
    dorsal?: string | null;
    dni?: string | null;
    tiempoLlegada?: number | null;
};

export type OperacionImportacion = {
    clasificacionId: string;
    idDistancia: string;
    puestoGeneral: number;
    tiempoLlegada: number | null;
    estadoResultado: EstadoResultado;
};

type ResultadoPlanImportacion =
    | { ok: true; operaciones: OperacionImportacion[] }
    | { ok: false; motivo: string };

/**
 * Resuelve cada fila importada del Excel contra las clasificaciones existentes de la carrera
 * y valida unicidad de puesto y tiempo por distancia sobre el estado final.
 */
export function planificarImportacionResultados(
    clasificaciones: ClasificacionParaImportar[],
    filas: FilaImportacionEntrada[],
    distanciaFiltro?: number
): ResultadoPlanImportacion {
    const porDni = new Map<string, ClasificacionParaImportar[]>();
    const porDorsal = new Map<string, ClasificacionParaImportar[]>();
    const totalPorDistancia = new Map<string, number>();

    for (const c of clasificaciones) {
        totalPorDistancia.set(c.idDistancia, (totalPorDistancia.get(c.idDistancia) ?? 0) + 1);

        const dniKey = normalizarDni(c.dni);
        if (dniKey) {
            const lista = porDni.get(dniKey) ?? [];
            lista.push(c);
            porDni.set(dniKey, lista);
        }

        if (c.dorsal) {
            const dorsalKey = normalizarDorsal(c.dorsal);
            if (dorsalKey) {
                const lista = porDorsal.get(dorsalKey) ?? [];
                lista.push(c);
                porDorsal.set(dorsalKey, lista);
            }
        }
    }

    const candidatosDistancia = distanciaFiltro !== undefined
        ? clasificaciones.filter((c) => c.kilometraje === distanciaFiltro)
        : clasificaciones;

    const operaciones: OperacionImportacion[] = [];
    const clasificacionesUsadas = new Set<string>();

    for (let i = 0; i < filas.length; i++) {
        const fila = filas[i];
        const dniNorm = fila.dni && fila.dni !== "-" ? normalizarDni(fila.dni) : "";
        const dorsalNorm = fila.dorsal && fila.dorsal !== "-" ? normalizarDorsal(fila.dorsal) : "";
        const tieneIdentificador = Boolean(dniNorm || dorsalNorm);

        let seleccionada: ClasificacionParaImportar | undefined;
        let puestoGeneral: number | undefined;

        if (tieneIdentificador) {
            let coincidenciasDni: ClasificacionParaImportar[] = [];
            let coincidenciasDorsal: ClasificacionParaImportar[] = [];

            if (dniNorm) {
                coincidenciasDni = porDni.get(dniNorm) ?? [];
                if (coincidenciasDni.length === 0) {
                    return { ok: false, motivo: `Fila ${fila.filaNumero}: No se encontró ningún corredor habilitado con DNI ${fila.dni}.` };
                }
            }

            if (dorsalNorm) {
                coincidenciasDorsal = porDorsal.get(dorsalNorm) ?? [];
                if (coincidenciasDorsal.length === 0) {
                    return { ok: false, motivo: `Fila ${fila.filaNumero}: No se encontró ningún corredor habilitado con dorsal ${fila.dorsal}.` };
                }
            }

            if (dniNorm && dorsalNorm) {
                const matchComun = coincidenciasDni.find((c) => coincidenciasDorsal.some((d) => d.id === c.id));
                if (!matchComun) {
                    return { ok: false, motivo: `Fila ${fila.filaNumero}: El DNI ${fila.dni} no coincide con el dorsal ${fila.dorsal}.` };
                }
                seleccionada = matchComun;
            } else {
                const lista = dniNorm ? coincidenciasDni : coincidenciasDorsal;
                if (lista.length > 1) {
                    const filtrada = distanciaFiltro !== undefined
                        ? lista.filter((c) => c.kilometraje === distanciaFiltro)
                        : lista;
                    if (filtrada.length !== 1) {
                        return { ok: false, motivo: `Fila ${fila.filaNumero}: Hay más de un corredor que coincide con ese identificador. Indicá el DNI o especificá la distancia.` };
                    }
                    seleccionada = filtrada[0];
                } else {
                    seleccionada = lista[0];
                }
            }

            puestoGeneral = fila.puesto ?? seleccionada.resultado?.puestoGeneral ?? (i + 1);
        } else {
            // Modo tiempos / puesto: asocia la posición de la fila (1, 2, 3...) con el puesto en la carrera
            const puestoObjetivo = fila.puesto ?? (i + 1);
            const coincidenciasPuesto = candidatosDistancia.filter(
                (c) => c.resultado?.puestoGeneral === puestoObjetivo
            );

            if (coincidenciasPuesto.length === 0) {
                return {
                    ok: false,
                    motivo: `Fila ${fila.filaNumero}: No se encontró un corredor con puesto ${puestoObjetivo}${distanciaFiltro ? ` en ${distanciaFiltro}K` : ""}. Cargá los puestos primero o incluí DNI/Dorsal en el Excel.`,
                };
            }
            if (coincidenciasPuesto.length > 1) {
                return {
                    ok: false,
                    motivo: `Fila ${fila.filaNumero}: Hay múltiples distancias con el puesto ${puestoObjetivo}. Incluí Dorsal o DNI en el Excel para identificar a cada corredor.`,
                };
            }

            seleccionada = coincidenciasPuesto[0];
            puestoGeneral = puestoObjetivo;
        }

        if (clasificacionesUsadas.has(seleccionada.id)) {
            return { ok: false, motivo: `Fila ${fila.filaNumero}: El corredor (DNI ${seleccionada.dni}) aparece repetido en el archivo.` };
        }
        clasificacionesUsadas.add(seleccionada.id);

        if (!inscripcionHabilitada({ estado: seleccionada.inscripcionEstado, tieneEntregaKit: seleccionada.dorsal !== null })) {
            return { ok: false, motivo: `Fila ${fila.filaNumero}: El corredor (DNI ${seleccionada.dni}) no está habilitado para clasificar.` };
        }
        if (seleccionada.estado === "Descalificado") {
            return { ok: false, motivo: `Fila ${fila.filaNumero}: El corredor (DNI ${seleccionada.dni}) está descalificado y no puede recibir resultados.` };
        }

        const totalDist = totalPorDistancia.get(seleccionada.idDistancia) ?? 0;
        if (!puestoEnRango(puestoGeneral, totalDist)) {
            return {
                ok: false,
                motivo: `Fila ${fila.filaNumero}: El puesto ${puestoGeneral} debe estar entre 1 y ${totalDist} para esta distancia.`,
            };
        }

        const tiempoFinal = fila.tiempoLlegada !== undefined
            ? fila.tiempoLlegada
            : (seleccionada.resultado?.tiempoLlegada ?? null);

        operaciones.push({
            clasificacionId: seleccionada.id,
            idDistancia: seleccionada.idDistancia,
            puestoGeneral,
            tiempoLlegada: tiempoFinal,
            estadoResultado: seleccionada.resultado?.estado ?? "Oficial",
        });
    }

    // Validar unicidad de puesto y tiempo por distancia sobre el estado final (lote + no modificados)
    const puestosPorDistancia = new Map<string, Map<number, string>>();
    const tiemposPorDistancia = new Map<string, Map<number, string>>();

    const registrarUso = (idDistancia: string, puesto: number, tiempo: number | null, origen: string): string | null => {
        let puestos = puestosPorDistancia.get(idDistancia);
        if (!puestos) {
            puestos = new Map();
            puestosPorDistancia.set(idDistancia, puestos);
        }
        if (puestos.has(puesto)) {
            return `El puesto ${puesto} queda duplicado en la misma distancia (${origen}).`;
        }
        puestos.set(puesto, origen);

        if (tiempo !== null) {
            let tiempos = tiemposPorDistancia.get(idDistancia);
            if (!tiempos) {
                tiempos = new Map();
                tiemposPorDistancia.set(idDistancia, tiempos);
            }
            if (tiempos.has(tiempo)) {
                return `Hay dos corredores con el mismo tiempo en la misma distancia (${origen}).`;
            }
            tiempos.set(tiempo, origen);
        }
        return null;
    };

    for (const c of clasificaciones) {
        if (clasificacionesUsadas.has(c.id) || !c.resultado) continue;
        const err = registrarUso(c.idDistancia, c.resultado.puestoGeneral, c.resultado.tiempoLlegada, `corredor DNI ${c.dni}`);
        if (err) return { ok: false, motivo: err };
    }

    for (const op of operaciones) {
        const err = registrarUso(op.idDistancia, op.puestoGeneral, op.tiempoLlegada, `puesto ${op.puestoGeneral}`);
        if (err) return { ok: false, motivo: err };
    }

    return { ok: true, operaciones };
}