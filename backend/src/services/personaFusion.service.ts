//backend/src/services/personaFusion.service.ts
// Lecturas para la fusión de Personas por DNI (ver docs/integracion/fusion-persona-dni-web.md).
// El ejecutor del plan (escrituras) todavía no existe: depende del resultado del spike de convivencia
// entre Prisma y PowerSync (docs/decisiones/03-convivencia-prisma-powersync.md).
import { prisma } from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { enCola, escribir } from "../db/transaccion";
import {
    elegirParDeFusion,
    planificarFusion,
    type OperacionFusion,
    type PersonaResumen,
    type ResolucionesInscripcion,
} from "../rules/fusionPersonas.rules";
import { ejecutarFusion } from "../utils/ejecutarFusion.util";

type Tx = Prisma.TransactionClient;

export type DniDuplicado = { dni: string; cantidad: number };

// Con el @unique de la base no debería haber DNIs repetidos, pero las vistas de PowerSync no lo hacen cumplir
export async function buscarDnisDuplicados(): Promise<DniDuplicado[]> {
    const grupos = await prisma.persona.groupBy({
        by: ["dni"],
        _count: { _all: true },
        having: { dni: { _count: { gt: 1 } } },
    });
    return grupos.map((grupo) => ({ dni: grupo.dni, cantidad: grupo._count._all }));
}

export async function listarPersonasPorDni(tx: Tx, dni: string): Promise<{ id: string; fechaHoraCreacion: Date }[]> {
    return tx.persona.findMany({
        where: { dni },
        select: { id: true, fechaHoraCreacion: true },
        orderBy: { fechaHoraCreacion: "asc" },
    });
}

// Foto de una Persona con todo lo que la referencia, lista para planificarFusion
export async function cargarResumenPersona(tx: Tx, personaId: string): Promise<PersonaResumen> {
    const persona = await tx.persona.findUnique({
        where: { id: personaId },
        select: {
            id: true,
            usuario: { select: { id: true } },
            corredor: {
                select: {
                    id: true,
                    afiliacion: { select: { id: true } },
                    aptosMedicos: { select: { id: true } },
                    inscripciones: {
                        select: {
                            id: true,
                            idCarrera: true,
                            estado: true,
                            entregaKit: { select: { id: true } },
                            clasificacion: { select: { id: true } },
                            certificadoCarrera: { select: { id: true } },
                            detalleCompra: {
                                select: {
                                    compra: {
                                        select: {
                                            id: true,
                                            estado: true,
                                            metodoPago: true,
                                            detallesCompra: { select: { idDetalleProducto: true, cantidad: true } },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
            corredoresContactoEmergencia: { select: { id: true } },
        },
    });
    if (!persona) throw new ErrorNoEncontrado("Persona no encontrada.");

    return {
        id: persona.id,
        usuarioId: persona.usuario?.id ?? null,
        corredor: persona.corredor && {
            id: persona.corredor.id,
            afiliacionId: persona.corredor.afiliacion?.id ?? null,
            aptosMedicosIds: persona.corredor.aptosMedicos.map((apto) => apto.id),
            inscripciones: persona.corredor.inscripciones.map((inscripcion) => ({
                id: inscripcion.id,
                idCarrera: inscripcion.idCarrera,
                estado: inscripcion.estado,
                tieneEntregaKit: inscripcion.entregaKit !== null,
                tieneClasificacion: inscripcion.clasificacion !== null,
                tieneCertificado: inscripcion.certificadoCarrera !== null,
                compra: {
                    id: inscripcion.detalleCompra.compra.id,
                    estado: inscripcion.detalleCompra.compra.estado,
                    metodoPago: inscripcion.detalleCompra.compra.metodoPago,
                    productos: inscripcion.detalleCompra.compra.detallesCompra.flatMap((detalle) =>
                        detalle.idDetalleProducto ? [{ varianteId: detalle.idDetalleProducto, cantidad: detalle.cantidad }] : []
                    ),
                },
            })),
        },
        contactoDeCorredoresIds: persona.corredoresContactoEmergencia.map((corredor) => corredor.id),
    };
}

type Conflicto = Extract<OperacionFusion, { tipo: "conflicto" }>;

export type DatosFusion = {
    canonicaId?: string;
    duplicadaId?: string;
    resoluciones: ResolucionesInscripcion;
};

// Foto de las dos Personas del par y el plan sin resoluciones: lo que el Administrador necesita para decidir
export async function previsualizar(dni: string, canonicaId?: string, duplicadaId?: string) {
    return prisma.$transaction(async (tx) => {
        const personas = await listarPersonasPorDni(tx, dni);
        const par = elegirPar(personas, canonicaId, duplicadaId);

        const canonica = await cargarResumenPersona(tx, par.canonicaId);
        const duplicada = await cargarResumenPersona(tx, par.duplicadaId);
        const datos = await tx.persona.findMany({
            where: { id: { in: [par.canonicaId, par.duplicadaId] } },
            select: { id: true, nombre: true, apellido: true, telefono: true, fechaHoraCreacion: true },
        });
        // Nombres de las carreras en las que están inscriptas, para mostrarlas en lugar de sus ids
        const idsCarreras = [...new Set([canonica, duplicada].flatMap((p) => p.corredor?.inscripciones.map((i) => i.idCarrera) ?? []))];
        const carreras = await tx.carrera.findMany({ where: { id: { in: idsCarreras } }, select: { id: true, nombre: true } });
        const plan = planificarFusion(canonica, duplicada);

        return {
            dni,
            personas: personas.map((persona) => persona.id),
            canonica: { ...datos.find((d) => d.id === par.canonicaId), resumen: canonica },
            duplicada: { ...datos.find((d) => d.id === par.duplicadaId), resumen: duplicada },
            carreras,
            conflictos: plan.filter((operacion): operacion is Conflicto => operacion.tipo === "conflicto"),
        };
    });
}

export type ResultadoFusion = { fusionada: true } | { fusionada: false; conflictos: Conflicto[] };

// Todo en una operación en cola (estrategia T): se lee, se planifica y se escribe todo junto; si quedan conflictos
// sin resolver no se escribe nada
export function fusionar(dni: string, datos: DatosFusion, usuarioId: string): Promise<ResultadoFusion> {
    return enCola(async (): Promise<ResultadoFusion> => {
        const plan = await prisma.$transaction(async (tx) => {
            const personas = await listarPersonasPorDni(tx, dni);
            const par = elegirPar(personas, datos.canonicaId, datos.duplicadaId);

            const canonica = await cargarResumenPersona(tx, par.canonicaId);
            const duplicada = await cargarResumenPersona(tx, par.duplicadaId);
            return planificarFusion(canonica, duplicada, datos.resoluciones);
        });

        const conflictos = plan.filter((operacion): operacion is Conflicto => operacion.tipo === "conflicto");
        if (conflictos.length > 0) return { fusionada: false, conflictos };

        await escribir((ejecutor) => ejecutarFusion(ejecutor, plan, usuarioId));
        return { fusionada: true };
    });
}

function elegirPar(personas: { id: string }[], canonicaId?: string, duplicadaId?: string) {
    if (personas.length < 2) throw new ErrorNoEncontrado("No hay Personas duplicadas con ese DNI.");
    try {
        return elegirParDeFusion(personas, canonicaId, duplicadaId);
    } catch (error) {
        throw new ErrorReglaDeNegocio(error instanceof Error ? error.message : "Par de Personas inválido.");
    }
}