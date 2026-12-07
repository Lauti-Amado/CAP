//backend/src/services/plantillaCertificado.service.ts
import { prisma } from "../config/prisma";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { actualizar as actualizarFila, eliminar as eliminarFila, insertar } from "../db/escritura";
import { ejecutorDe } from "../db/ejecutorPrisma";
import { toPlantillaCertificadoDto, type PlantillaCertificadoDTO } from "../dtos/plantillaCertificado.dto";
import type { DatosPlantillaCertificado } from "../validations/plantillaCertificado.validations";

export async function listar(): Promise<PlantillaCertificadoDTO[]> {
    const plantillas = await prisma.plantillaCertificado.findMany({
        orderBy: [{ activa: "desc" }, { fechaHoraModificacion: "desc" }],
    });
    return plantillas.map(toPlantillaCertificadoDto);
}

const obtener = async (id: string) => toPlantillaCertificadoDto(await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id } }));

// La primera plantilla que se crea queda activa
export async function crear(datos: DatosPlantillaCertificado): Promise<PlantillaCertificadoDTO> {
    const id = await prisma.$transaction(async (tx) => {
        const hayActiva = (await tx.plantillaCertificado.count({ where: { activa: true } })) > 0;
        const fila = await insertar(ejecutorDe(tx), "PlantillaCertificado", { ...datos, activa: !hayActiva });
        return String(fila.id);
    });
    return obtener(id);
}

export async function actualizar(id: string, datos: DatosPlantillaCertificado): Promise<PlantillaCertificadoDTO> {
    if (!(await actualizarFila(ejecutorDe(prisma), "PlantillaCertificado", id, datos))) {
        throw new ErrorNoEncontrado("Plantilla no encontrada.");
    }
    return obtener(id);
}

// Solo una activa a la vez: si el id no existe se revierte todo
export async function activar(id: string): Promise<PlantillaCertificadoDTO> {
    await prisma.$transaction(async (tx) => {
        const ejecutor = ejecutorDe(tx);
        if (!(await actualizarFila(ejecutor, "PlantillaCertificado", id, { activa: true }))) {
            throw new ErrorNoEncontrado("Plantilla no encontrada.");
        }
        const otras = await tx.plantillaCertificado.findMany({ where: { activa: true, NOT: { id } }, select: { id: true } });
        for (const otra of otras) await actualizarFila(ejecutor, "PlantillaCertificado", otra.id, { activa: false });
    });
    return obtener(id);
}

export async function eliminar(id: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
        const plantilla = await tx.plantillaCertificado.findUnique({ where: { id } });
        if (!plantilla) throw new ErrorNoEncontrado("Plantilla no encontrada.");
        if (plantilla.activa) throw new ErrorReglaDeNegocio("No se puede eliminar la plantilla en uso.");
        if ((await tx.plantillaCertificado.count()) === 1) {
            throw new ErrorReglaDeNegocio("No se puede eliminar la última plantilla.");
        }
        await eliminarFila(ejecutorDe(tx), "PlantillaCertificado", id);
    });
}

// Estilo de la plantilla activa como params del mail (Brevo no acepta booleanos en la plantilla de forma cómoda)
export async function obtenerParametrosEstiloActivo(): Promise<Record<string, string | number>> {
    const activa = await prisma.plantillaCertificado.findFirst({ where: { activa: true } });
    if (!activa) return {};

    return {
        colorPrimario: activa.colorPrimario,
        colorSecundario: activa.colorSecundario,
        colorFondo: activa.colorFondo,
        fuente: activa.fuente,
        esquinasRedondeadas: activa.esquinasRedondeadas ? "si" : "no",
        sombras: activa.sombras ? "si" : "no",
        marcaDeAgua: activa.marcaDeAgua ? "si" : "no",
    };
}