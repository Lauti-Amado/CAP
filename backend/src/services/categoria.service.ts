//backend/src/services/categoria.service.ts
import { prisma } from "../config/prisma";
import { actualizar as actualizarFila, eliminar as eliminarFila, eliminarDonde, insertar } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import {
    categoriaInclude,
    toCategoriaDTO,
    type CategoriaDTO,
} from "../dtos/categoria.dto";

type DatosCategoria = {
    nombre: string;
    descripcion: string;
    criterios: {
        nombre: string;
        valor: string;
    }[];
};

// Categorías predeterminadas que no pueden modificarse ni eliminarse.
const CATEGORIAS_PROTEGIDAS = ["Edad CAP", "Discapacidades", "Sexo"];

function esCategoriaProtegida(nombre: string): boolean {
    return CATEGORIAS_PROTEGIDAS.some(
        (nombreProtegido) =>
            nombreProtegido.toLowerCase() === nombre.trim().toLowerCase()
    );
}

// Lista todas las categorías configuradas.
export async function listar(): Promise<CategoriaDTO[]> {
    const categorias = await prisma.categoria.findMany({
        include: categoriaInclude,
        orderBy: { nombre: "asc" },
    });

    return categorias.map(toCategoriaDTO);
}

// Obtiene una categoría por su ID.
export async function obtenerPorId(id: string): Promise<CategoriaDTO> {
    const categoria = await prisma.categoria.findUnique({
        where: { id },
        include: categoriaInclude,
    });

    if (!categoria) {
        throw new ErrorNoEncontrado("Categoría no encontrada.");
    }

    return toCategoriaDTO(categoria);
}

// Crea una categoría con sus criterios.
const obtener = async (id: string) =>
    toCategoriaDTO(await prisma.categoria.findUniqueOrThrow({ where: { id }, include: categoriaInclude }));

export async function crear(datos: DatosCategoria): Promise<CategoriaDTO> {
    // Leer, decidir y escribir van juntos en la cola: dos pedidos con el mismo nombre no pasan la verificación a la vez
    const id = await enCola(async () => {
        const existente = await prisma.categoria.findFirst({
            where: { nombre: datos.nombre },
        });

        if (existente) {
            throw new ErrorReglaDeNegocio(
                "Ya existe una categoría con ese nombre."
            );
        }

        return escribir(async (ejecutor) => {
            const categoria = await insertar(ejecutor, "Categoria", { nombre: datos.nombre, descripcion: datos.descripcion });
            for (const criterio of datos.criterios) {
                await insertar(ejecutor, "CriterioCategoria", { ...criterio, categoriaId: String(categoria.id) });
            }
            return String(categoria.id);
        });
    });

    return obtener(id);
}

// Actualiza una categoría y sus criterios.
export async function actualizar(
    id: string,
    datos: DatosCategoria
): Promise<CategoriaDTO> {
    await enCola(() => actualizarSinCola(id, datos));
    return obtener(id);
}

async function actualizarSinCola(id: string, datos: DatosCategoria): Promise<void> {
    const categoriaActual = await prisma.categoria.findUnique({
        where: { id },
    });

    if (!categoriaActual) {
        throw new ErrorNoEncontrado("Categoría no encontrada.");
    }

    if (esCategoriaProtegida(categoriaActual.nombre)) {
        throw new ErrorReglaDeNegocio(
            "No se puede modificar una categoría predeterminada."
        );
    }

    const existente = await prisma.categoria.findFirst({
        where: { nombre: datos.nombre, NOT: { id } },
    });

    if (existente) {
        throw new ErrorReglaDeNegocio(
            "Ya existe otra categoría con ese nombre."
        );
    }

    await escribir(async (ejecutor) => {
        await eliminarDonde(ejecutor, "CriterioCategoria", { categoriaId: id });
        await actualizarFila(ejecutor, "Categoria", id, { nombre: datos.nombre, descripcion: datos.descripcion });
        for (const criterio of datos.criterios) {
            await insertar(ejecutor, "CriterioCategoria", { ...criterio, categoriaId: id });
        }
    });
}

// Elimina una categoría si no es predeterminada ni tiene resultados asociados.
export function eliminar(id: string): Promise<void> {
    return enCola(() => eliminarSinCola(id));
}

async function eliminarSinCola(id: string): Promise<void> {
    const categoria = await prisma.categoria.findUnique({
        where: { id },
    });

    if (!categoria) {
        throw new ErrorNoEncontrado("Categoría no encontrada.");
    }

    if (esCategoriaProtegida(categoria.nombre)) {
        throw new ErrorReglaDeNegocio(
            "No se puede eliminar una categoría predeterminada."
        );
    }

    const resultadosAsociados = await prisma.resultadoCategoria.count({
        where: { categoriaId: id },
    });

    if (resultadosAsociados > 0) {
        throw new ErrorReglaDeNegocio(
            "No se puede eliminar una categoría que ya tiene resultados asociados."
        );
    }

    // Los criterios son parte de la categoría: se borran junto con ella (la base no lo hace sola)
    await escribir(async (ejecutor) => {
        await eliminarDonde(ejecutor, "CriterioCategoria", { categoriaId: id });
        await eliminarFila(ejecutor, "Categoria", id);
    });
}