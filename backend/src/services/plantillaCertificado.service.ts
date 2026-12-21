//backend/src/services/plantillaCertificado.service.ts
import { prisma } from "../config/prisma";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { actualizar as actualizarFila, eliminar as eliminarFila, insertar } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { toPlantillaCertificadoDto, type PlantillaCertificadoDTO } from "../dtos/plantillaCertificado.dto";
import type { EntradaPlantillaCertificado } from "../validations/plantillaCertificado.validations";

export async function listar(): Promise<PlantillaCertificadoDTO[]> {
    const plantillas = await prisma.plantillaCertificado.findMany({
        orderBy: [{ activa: "desc" }, { fechaHoraModificacion: "desc" }],
    });
    return plantillas.map(toPlantillaCertificadoDto);
}

const obtener = async (id: string) => toPlantillaCertificadoDto(await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id } }));

// La primera plantilla que se crea queda activa
// `bloques` se guarda como JSON en una sola columna de texto. La validación ya la hizo la ruta (plantillaCertificadoSchema)
const aFila = ({ bloques, ...datos }: EntradaPlantillaCertificado) => ({ ...datos, bloques: JSON.stringify(bloques ?? []) });

export async function crear(entrada: EntradaPlantillaCertificado): Promise<PlantillaCertificadoDTO> {
    const datos = aFila(entrada);
    const id = await enCola(async () => {
        const hayActiva = (await prisma.plantillaCertificado.count({ where: { activa: true } })) > 0;
        const fila = await escribir((ejecutor) => insertar(ejecutor, "PlantillaCertificado", { ...datos, activa: !hayActiva }));
        return String(fila.id);
    });
    return obtener(id);
}

export async function actualizar(id: string, entrada: EntradaPlantillaCertificado): Promise<PlantillaCertificadoDTO> {
    const datos = aFila(entrada);
    if (!(await escribir((ejecutor) => actualizarFila(ejecutor, "PlantillaCertificado", id, datos)))) {
        throw new ErrorNoEncontrado("Plantilla no encontrada.");
    }
    return obtener(id);
}

// Solo una activa a la vez: si el id no existe se revierte todo
export async function activar(id: string): Promise<PlantillaCertificadoDTO> {
    await enCola(async () => {
        const otras = await prisma.plantillaCertificado.findMany({ where: { activa: true, NOT: { id } }, select: { id: true } });
        await escribir(async (ejecutor) => {
            if (!(await actualizarFila(ejecutor, "PlantillaCertificado", id, { activa: true }))) {
                throw new ErrorNoEncontrado("Plantilla no encontrada.");
            }
            for (const otra of otras) await actualizarFila(ejecutor, "PlantillaCertificado", otra.id, { activa: false });
        });
    });
    return obtener(id);
}

export function eliminar(id: string): Promise<void> {
    return enCola(async () => {
        const plantilla = await prisma.plantillaCertificado.findUnique({ where: { id } });
        if (!plantilla) throw new ErrorNoEncontrado("Plantilla no encontrada.");
        if (plantilla.activa) throw new ErrorReglaDeNegocio("No se puede eliminar la plantilla en uso.");
        if ((await prisma.plantillaCertificado.count()) === 1) {
            throw new ErrorReglaDeNegocio("No se puede eliminar la última plantilla.");
        }
        await escribir((ejecutor) => eliminarFila(ejecutor, "PlantillaCertificado", id));
    });
}

// La plantilla en uso, o null si todavía no se creó ninguna
export async function obtenerActiva(): Promise<PlantillaCertificadoDTO | null> {
    const activa = await prisma.plantillaCertificado.findFirst({ where: { activa: true } });
    return activa ? toPlantillaCertificadoDto(activa) : null;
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