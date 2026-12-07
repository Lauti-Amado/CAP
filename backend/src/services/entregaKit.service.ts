//backend/src/services/entregaKit.service.ts
import { prisma } from "../config/prisma";
import type { EstadoCarrera, Prisma } from "../generated/prisma/client";
import { actualizar as actualizarFila, eliminarDonde, insertar } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { toEntregaKitDto, toEntregaRecienteDto, toCorredorEntregaKitDto, type EntregaKitDTO, type EntregaRecienteDTO, type CorredorEntregaKitDTO,} from "../dtos/dorsal.dto";
import { PlanDorsales } from "./dorsal.service";
import type { EntregarKit } from "../validations/dorsal.validations";
import { requiereAptoMedico, vencimientoVigente } from "../rules/aptoMedico.rules";
import { estaPagada } from "../rules/compra.rules";
import { registrarModificacion } from "./registroModificacion.service";

// Estados de la carrera en los que se puede entregar (o deshacer) un kit
const ESTADOS_ENTREGA_KITS: readonly EstadoCarrera[] = ["Entrega_kits"];

const vencimientoApto = (i: InscripcionParaEntrega) =>
    vencimientoVigente(i.corredor.aptosMedicos, i.distanciaCarrera.carrera.fechaHoraCarrera);

const conDorsal = { dorsal: { include: { chip: true } } } satisfies Prisma.EntregaKitInclude;

export const inscripcionParaEntregaInclude = {
    detalleCompra: { include: { compra: true } },
    corredor: { include: { aptosMedicos: true } },
    distanciaCarrera: { include: { distancia: true, carrera: true } },
    entregaKit: true,
} satisfies Prisma.InscripcionInclude;

const inscripcionParaBusquedaInclude = {
        detalleCompra: {
        include: {
            compra: {
                include: {
                    detallesCompra: {
                        include: { detalleProducto: { include: { producto: true } } },
                    },
                },
            },
        },
    },
    corredor: {
        include: {
            persona: true,
            aptosMedicos: true,
        },
    },
    distanciaCarrera: {
        include: {
            distancia: true,
            carrera: true,
        },
    },
    equipo: true,
    entregaKit: {
        include: {
            dorsal: {
                include: {
                    chip: true,
                },
            },
        },
    },
} satisfies Prisma.InscripcionInclude;

export type InscripcionParaEntrega = Prisma.InscripcionGetPayload<{
    include: typeof inscripcionParaEntregaInclude;
}>;

// Reglas de negocio

export function motivosNoHabilitado(i: InscripcionParaEntrega): string[] {
    const motivos: string[] = [];
    const { carrera, distancia } = i.distanciaCarrera;

    if (!ESTADOS_ENTREGA_KITS.includes(carrera.estado)) {
        motivos.push("La carrera no está en etapa de entrega de kits.");
    }
    if (i.estado === "Anulada") motivos.push("La inscripción está anulada.");
    if (!estaPagada(i.detalleCompra.compra)) motivos.push("La inscripción no está paga.");
    if (requiereAptoMedico(distancia.kilometraje, distancia.tipoDistancia) && !vencimientoApto(i)) {
        motivos.push("Falta un apto médico vigente para esta carrera.");
    }
    return motivos;
}

// Casos de uso

export async function entregarKit(inscripcionId: string, datos: EntregarKit, usuarioId: string): Promise<EntregaKitDTO> {
    // Leer, decidir y escribir juntos en la cola: dos entregas del mismo dorsal no pasan la verificación a la vez
    const entregaId = await enCola(async () => {
        const inscripcion = await prisma.inscripcion.findUnique({
            where: { id: inscripcionId },
            include: inscripcionParaEntregaInclude,
        });
        if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
        if (inscripcion.entregaKit) {
            throw new ErrorReglaDeNegocio("Esta inscripción ya tiene un kit entregado.");
        }

        const motivos = motivosNoHabilitado(inscripcion);
        if (motivos.length > 0) throw new ErrorReglaDeNegocio(motivos.join(" "));

        const plan = new PlanDorsales();
        const { dorsal } = await plan.dorsal(datos.numero);

        // En una misma carrera el dorsal no puede repetirse
        const enUso = await prisma.entregaKit.findFirst({
            where: {
                dorsalId: dorsal.id,
                inscripcion: { distanciaCarrera: { idCarrera: inscripcion.distanciaCarrera.idCarrera } },
            },
        });
        if (enUso) throw new ErrorReglaDeNegocio(`El dorsal ${datos.numero} ya fue entregado en esta carrera.`);

        if (datos.chipNumero !== undefined) await plan.asociarChip(dorsal, datos.chipNumero);

        const carreraId = inscripcion.distanciaCarrera.idCarrera;
        return escribir(async (ejecutor) => {
            await plan.aplicar(ejecutor);
            const entrega = await insertar(ejecutor, "EntregaKit", { inscripcionId, dorsalId: dorsal.id });
            await actualizarFila(ejecutor, "Inscripcion", inscripcionId, { estado: "Confirmada" });

            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId,
                entidad: "EntregaKit",
                entidadId: String(entrega.id),
                accion: "Creacion",
                cambios: [
                    { campo: "dorsal", anterior: null, nuevo: datos.numero },
                    { campo: "chip", anterior: null, nuevo: datos.chipNumero },
                ],
            });
            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId,
                entidad: "Inscripcion",
                entidadId: inscripcionId,
                accion: "Modificacion",
                cambios: [{ campo: "estado", anterior: inscripcion.estado, nuevo: "Confirmada" }],
            });

            return String(entrega.id);
        });
    });

    return toEntregaKitDto(await prisma.entregaKit.findUniqueOrThrow({ where: { id: entregaId }, include: conDorsal }));
}

export async function obtenerEntrega(inscripcionId: string): Promise<EntregaKitDTO> {
    const entrega = await prisma.entregaKit.findUnique({ where: { inscripcionId }, include: conDorsal });
    if (!entrega) throw new ErrorNoEncontrado("La inscripción no tiene un kit entregado.");
    return toEntregaKitDto(entrega);
}

export function deshacerEntrega(inscripcionId: string, usuarioId: string): Promise<void> {
    return enCola(() => deshacerEntregaSinCola(inscripcionId, usuarioId));
}

async function deshacerEntregaSinCola(inscripcionId: string, usuarioId: string): Promise<void> {
    const inscripcion = await prisma.inscripcion.findUnique({
        where: { id: inscripcionId },
        include: {
            entregaKit: { include: { dorsal: { include: { chip: true } } } },
            clasificacion: true,
            distanciaCarrera: { include: { carrera: true } },
        },
    });
    if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
    if (!inscripcion.entregaKit) throw new ErrorNoEncontrado("La inscripción no tiene un kit entregado.");
    if (!ESTADOS_ENTREGA_KITS.includes(inscripcion.distanciaCarrera.carrera.estado)) {
        throw new ErrorReglaDeNegocio("Solo se puede deshacer la entrega durante la etapa de entrega de kits.");
    }
    if (inscripcion.clasificacion) {
        throw new ErrorReglaDeNegocio("No se puede deshacer: el corredor ya tiene una clasificación registrada.");
    }

    // El Dorsal y su Chip se conservan: son piezas físicas reutilizables
    const entregaKit = inscripcion.entregaKit; // ya se verificó arriba que existe
    await escribir(async (ejecutor) => {
        await eliminarDonde(ejecutor, "EntregaKit", { inscripcionId });
        await actualizarFila(ejecutor, "Inscripcion", inscripcionId, { estado: "Pagada" });

        const carreraId = inscripcion.distanciaCarrera.idCarrera;
        await registrarModificacion(ejecutor, {
            usuarioId,
            carreraId,
            entidad: "EntregaKit",
            entidadId: entregaKit.id,
            accion: "Eliminacion",
            cambios: [
                { campo: "dorsal", anterior: entregaKit.dorsal.numero, nuevo: null },
                { campo: "chip", anterior: entregaKit.dorsal.chip?.numero, nuevo: null },
            ],
        });
        await registrarModificacion(ejecutor, {
            usuarioId,
            carreraId,
            entidad: "Inscripcion",
            entidadId: inscripcionId,
            accion: "Modificacion",
            cambios: [{ campo: "estado", anterior: inscripcion.estado, nuevo: "Pagada" }],
        });
    });
}

export async function entregasRecientes(carreraId: string, limite: number): Promise<EntregaRecienteDTO[]> {
    const entregas = await prisma.entregaKit.findMany({
        where: { inscripcion: { distanciaCarrera: { idCarrera: carreraId } } },
        orderBy: { fechaHoraEntrega: "desc" },
        take: limite,
        include: {
            ...conDorsal,
            inscripcion: {
                include: {
                    corredor: { include: { persona: true } },
                    distanciaCarrera: { include: { distancia: true } },
                },
            },
        },
    });
    return entregas.map(toEntregaRecienteDto);
}

export async function buscarCorredorPorDni(
    carreraId: string,
    dni: string
): Promise<CorredorEntregaKitDTO> {
    const inscripcion = await prisma.inscripcion.findFirst({
        where: {
            estado: { not: "Anulada" },
            corredor: { persona: { dni } },
            distanciaCarrera: { idCarrera: carreraId },
        },
        include: inscripcionParaBusquedaInclude,
    });

    if (!inscripcion) {
        throw new ErrorNoEncontrado(
            "No se encontró una inscripción para este corredor en la carrera seleccionada."
        );
    }

    const motivos = motivosNoHabilitado(inscripcion);

    return toCorredorEntregaKitDto(
        inscripcion,
        vencimientoApto(inscripcion),
        motivos.length === 0,
        motivos
    );
}