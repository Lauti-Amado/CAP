//backend/src/rules/fusionPersonas.rules.ts
// Plan de fusión de dos Personas con el mismo DNI (ver docs/integracion/fusion-persona-dni-web.md).
// Es una función pura: recibe una foto de cada Persona y devuelve las operaciones a realizar, sin tocar la base.
// Quien ejecute el plan debe respetar el orden y no ejecutar nada si hay conflictos (ver tieneConflictos).
import type { EstadoCompra, EstadoInscripcion, MetodoPago } from "../generated/prisma/client";

export type CompraResumen = {
    id: string;
    estado: EstadoCompra;
    metodoPago: MetodoPago;
    // Productos comprados (los DetalleCompra con variante): sirven para reponer el stock si se anula
    productos: { varianteId: string; cantidad: number }[];
};

export type InscripcionResumen = {
    id: string;
    idCarrera: string;
    estado: EstadoInscripcion;
    tieneEntregaKit: boolean;
    tieneClasificacion: boolean;
    tieneCertificado: boolean;
    compra: CompraResumen | null;
};

export type CorredorResumen = {
    id: string;
    afiliacionId: string | null;
    aptosMedicosIds: string[];
    inscripciones: InscripcionResumen[];
};

export type PersonaResumen = {
    id: string;
    usuarioId: string | null;
    corredor: CorredorResumen | null;
    // Corredores (de cualquier persona) que la tienen como contacto de emergencia
    contactoDeCorredoresIds: string[];
};

export type MotivoConflicto =
    | "AMBAS_TIENEN_USUARIO"
    | "AMBOS_SON_SOCIOS"
    | "INSCRIPCION_REPETIDA_EN_CARRERA"
    | "INSCRIPCION_DESCARTADA_CON_DATOS"
    | "CONTACTO_DE_EMERGENCIA_PROPIO";

// Qué inscripción conserva el Administrador en cada carrera repetida (clave: idCarrera).
// Sin resolución para una carrera, la repetición sigue siendo un conflicto.
export type ResolucionesInscripcion = Record<string, "canonica" | "duplicada">;

export type OperacionFusion =
    | {
          tipo: "repuntar";
          tabla: "Corredor" | "Usuario" | "AptoMedico" | "Afiliacion" | "Inscripcion";
          campo: string;
          id: string;
          hacia: string;
      }
    | { tipo: "eliminar"; tabla: "Persona" | "Corredor"; id: string }
    // La inscripción descartada se elimina (la unicidad idCorredor+idCarrera no admite dos filas) y, si fue una
    // compra presencial, se anula la Compra y se repone el stock. El pago queda registrado.
    | { tipo: "descartarInscripcion"; inscripcionId: string; carreraId: string; estado: EstadoInscripcion; compra: CompraResumen | null }
    | { tipo: "conflicto"; motivo: MotivoConflicto; detalle: Record<string, string> };

export function tieneConflictos(plan: OperacionFusion[]): boolean {
    return plan.some((operacion) => operacion.tipo === "conflicto");
}

// Orden de preferencia para quedarse con una inscripción repetida: con kit entregado, luego Pagada, luego el resto
function prioridad(inscripcion: InscripcionResumen): number {
    if (inscripcion.tieneEntregaKit || inscripcion.estado === "Confirmada") return 4;
    if (inscripcion.estado === "Pagada") return 3;
    if (inscripcion.estado === "En_proceso") return 2;
    return 1;
}

// Una inscripción con kit entregado, clasificación o certificado tiene datos que no se pueden perder en silencio
function tieneDatos(inscripcion: InscripcionResumen): boolean {
    return inscripcion.tieneEntregaKit || inscripcion.tieneClasificacion || inscripcion.tieneCertificado;
}

// Gana la Persona canónica (la que ya existe en el servidor); la duplicada se elimina al final
export function planificarFusion(
    canonica: PersonaResumen,
    duplicada: PersonaResumen,
    resoluciones: ResolucionesInscripcion = {}
): OperacionFusion[] {
    if (canonica.id === duplicada.id) {
        throw new Error("La Persona canónica y la duplicada no pueden ser la misma.");
    }

    const plan: OperacionFusion[] = [];
    const corredorCanonico = canonica.corredor;
    const corredorDuplicado = duplicada.corredor;
    const seFusionanCorredores = corredorCanonico !== null && corredorDuplicado !== null;
    const corredorDuplicadoPasaALaCanonica = corredorDuplicado !== null && corredorCanonico === null;

    // 1. Corredores que tienen a la duplicada como contacto de emergencia
    for (const corredorId of duplicada.contactoDeCorredoresIds) {
        if (seFusionanCorredores && corredorId === corredorDuplicado.id) continue; // ese corredor se elimina
        const quedaComoCorredorDeLaCanonica =
            corredorId === corredorCanonico?.id ||
            (corredorDuplicadoPasaALaCanonica && corredorId === corredorDuplicado.id);
        if (quedaComoCorredorDeLaCanonica) {
            plan.push({ tipo: "conflicto", motivo: "CONTACTO_DE_EMERGENCIA_PROPIO", detalle: { corredorId } });
            continue;
        }
        plan.push({ tipo: "repuntar", tabla: "Corredor", campo: "contactoEmergenciaId", id: corredorId, hacia: canonica.id });
    }

    // 2. Usuario
    if (duplicada.usuarioId) {
        if (canonica.usuarioId) {
            plan.push({
                tipo: "conflicto",
                motivo: "AMBAS_TIENEN_USUARIO",
                detalle: { usuarioCanonicoId: canonica.usuarioId, usuarioDuplicadoId: duplicada.usuarioId },
            });
        } else {
            plan.push({ tipo: "repuntar", tabla: "Usuario", campo: "personaId", id: duplicada.usuarioId, hacia: canonica.id });
        }
    }

    // 3. Corredor
    if (corredorDuplicado) {
        if (!corredorCanonico) {
            plan.push({ tipo: "repuntar", tabla: "Corredor", campo: "personaId", id: corredorDuplicado.id, hacia: canonica.id });
        } else {
            plan.push(...planificarFusionDeCorredores(corredorCanonico, corredorDuplicado, resoluciones));
        }
    }

    // 4. La duplicada se elimina al final, cuando nada la referencia
    plan.push({ tipo: "eliminar", tabla: "Persona", id: duplicada.id });
    return plan;
}

function planificarFusionDeCorredores(canonico: CorredorResumen, duplicado: CorredorResumen, resoluciones: ResolucionesInscripcion): OperacionFusion[] {
    const plan: OperacionFusion[] = [];

    for (const aptoId of duplicado.aptosMedicosIds) {
        plan.push({ tipo: "repuntar", tabla: "AptoMedico", campo: "corredorId", id: aptoId, hacia: canonico.id });
    }

    if (duplicado.afiliacionId) {
        if (canonico.afiliacionId) {
            plan.push({
                tipo: "conflicto",
                motivo: "AMBOS_SON_SOCIOS",
                detalle: { afiliacionCanonicaId: canonico.afiliacionId, afiliacionDuplicadaId: duplicado.afiliacionId },
            });
        } else {
            plan.push({ tipo: "repuntar", tabla: "Afiliacion", campo: "afiliadoId", id: duplicado.afiliacionId, hacia: canonico.id });
        }
    }

    const inscripcionesCanonicas = new Map(canonico.inscripciones.map((i) => [i.idCarrera, i]));
    for (const inscripcion of duplicado.inscripciones) {
        const repetida = inscripcionesCanonicas.get(inscripcion.idCarrera);
        if (!repetida) {
            plan.push({ tipo: "repuntar", tabla: "Inscripcion", campo: "idCorredor", id: inscripcion.id, hacia: canonico.id });
            continue;
        }

        const decision = Object.hasOwn(resoluciones, inscripcion.idCarrera) ? resoluciones[inscripcion.idCarrera] : undefined;
        if (!decision) {
            plan.push({
                tipo: "conflicto",
                motivo: "INSCRIPCION_REPETIDA_EN_CARRERA",
                detalle: {
                    idCarrera: inscripcion.idCarrera,
                    inscripcionCanonicaId: repetida.id,
                    inscripcionDuplicadaId: inscripcion.id,
                    sugerida: prioridad(inscripcion) > prioridad(repetida) ? "duplicada" : "canonica",
                },
            });
            continue;
        }

        const conservada = decision === "canonica" ? repetida : inscripcion;
        const descartada = decision === "canonica" ? inscripcion : repetida;
        if (tieneDatos(descartada)) {
            plan.push({
                tipo: "conflicto",
                motivo: "INSCRIPCION_DESCARTADA_CON_DATOS",
                detalle: {
                    idCarrera: inscripcion.idCarrera,
                    inscripcionDescartadaId: descartada.id,
                    inscripcionConservadaId: conservada.id,
                },
            });
            continue;
        }

        // Primero se elimina la descartada y recién después se repunta la que se conserva (si era la del corredor duplicado)
        plan.push({
            tipo: "descartarInscripcion",
            inscripcionId: descartada.id,
            carreraId: descartada.idCarrera,
            estado: descartada.estado,
            compra: descartada.compra,
        });
        if (conservada === inscripcion) {
            plan.push({ tipo: "repuntar", tabla: "Inscripcion", campo: "idCorredor", id: inscripcion.id, hacia: canonico.id });
        }
    }

    plan.push({ tipo: "eliminar", tabla: "Corredor", id: duplicado.id });
    return plan;
}

// Elige qué Persona gana y cuál se elimina entre las que comparten un DNI. `personas` viene de la más antigua a la más
// nueva. Por defecto gana la más antigua (la mejor aproximación local a "la que llegó primero al servidor"); el
// Administrador puede invertirlo indicando los ids. Con más de dos Personas hay que indicar el par.
export function elegirParDeFusion(
    personas: { id: string }[],
    canonicaId?: string,
    duplicadaId?: string
): { canonicaId: string; duplicadaId: string } {
    if (personas.length < 2) throw new Error("No hay Personas duplicadas con ese DNI.");
    const ids = personas.map((persona) => persona.id);
    for (const id of [canonicaId, duplicadaId]) {
        if (id !== undefined && !ids.includes(id)) throw new Error("La Persona indicada no tiene ese DNI.");
    }
    if (canonicaId !== undefined && canonicaId === duplicadaId) {
        throw new Error("La Persona canónica y la duplicada deben ser distintas.");
    }

    if (personas.length > 2) {
        if (!canonicaId || !duplicadaId) {
            throw new Error("Hay más de dos Personas con ese DNI: indicá cuál es la canónica y cuál la duplicada.");
        }
        return { canonicaId, duplicadaId };
    }

    const [masAntigua, masNueva] = ids as [string, string];
    const canonica = canonicaId ?? (duplicadaId === masAntigua ? masNueva : masAntigua);
    return { canonicaId: canonica, duplicadaId: canonica === masAntigua ? masNueva : masAntigua };
}