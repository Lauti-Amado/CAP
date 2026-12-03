//backend/src/services/dorsal.service.ts
import { prisma } from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { actualizar as actualizarFila, eliminar as eliminarFila, insertar } from "../db/escritura";
import { randomUUID } from "node:crypto";
import type { Ejecutor } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import type {
    DorsalDTO,
    DorsalEnCarreraDTO,
} from "../dtos/dorsal.dto";
import {
    toDorsalDto,
    toDorsalEnCarreraDto,
} from "../dtos/dorsal.dto";
import type {
    CrearDorsal,
    ItemInventario,
} from "../validations/dorsal.validations";

type DorsalConChip = Prisma.DorsalGetPayload<{
    include: { chip: true };
}>;
const conChip = {
    chip: true,
} satisfies Prisma.DorsalInclude;
// El dorsal con su entrega en la carrera indicada (a lo sumo una: no se repite en la misma carrera)
const enCarrera = (carreraId: string) => ({
    chip: true,
    entregas: {
        where: { inscripcion: { distanciaCarrera: { idCarrera: carreraId } } },
        take: 1,
    },
}) satisfies Prisma.DorsalInclude;

const porNumero = (a: { numero: string }, b: { numero: string }) => Number(a.numero) - Number(b.numero);

// Piezas compartidas (las usa también la entrega de kits)

// El número de dorsal no es único en la base: la unicidad la da el id, derivado del número (estrategia D)
const idDorsal = (numero: string) => idDeterministico("Dorsal", numero);

type Escritura = (ejecutor: Ejecutor) => Promise<void>;

// Lo que una operación decide sobre dorsales y chips ANTES de escribir. Con PowerSync Prisma no ve lo escrito dentro de
// la transacción, así que las lecturas se hacen acá (con Prisma, más lo ya decidido en esta misma operación) y las
// escrituras se acumulan para aplicarlas todas juntas dentro de escribir():
//     const plan = new PlanDorsales();
//     const { dorsal } = await plan.dorsal("101");
//     await plan.asociarChip(dorsal, "ABC");
//     await escribir(async (ejecutor) => { await plan.aplicar(ejecutor); ... });
export class PlanDorsales {
    private dorsales = new Map<string, DorsalConChip>();
    private chips = new Map<string, string>(); // número de chip -> id del dorsal que lo va a tener
    private liberados = new Set<string>(); // números de chip que ya no usa el dorsal al que estaban asociados
    private escrituras: Escritura[] = [];

    // El dorsal físico se reutiliza entre carreras: si no existe se crea. `nuevo` solo es true la primera vez que se pide.
    async dorsal(numero: string): Promise<{ dorsal: DorsalConChip; nuevo: boolean }> {
        const conocido = this.dorsales.get(numero);
        if (conocido) return { dorsal: conocido, nuevo: false };

        const existente = await prisma.dorsal.findFirst({ where: { numero }, include: conChip });
        const dorsal = existente ?? this.crear(numero);
        this.dorsales.set(numero, dorsal);
        return { dorsal, nuevo: !existente };
    }

    private crear(numero: string): DorsalConChip {
        const dorsal: DorsalConChip = { id: idDorsal(numero), numero, chip: null };
        this.escrituras.push(async (ejecutor) => { await insertar(ejecutor, "Dorsal", { id: dorsal.id, numero }); });
        return dorsal;
    }

    // Integra el chip al dorsal: lo crea, o cambia el número si ya tenía uno
    async asociarChip(dorsal: DorsalConChip, numero: string): Promise<void> {
        if (dorsal.chip?.numero === numero) return;

        const dueño = this.chips.get(numero);
        const enUsoAca = dueño !== undefined && dueño !== dorsal.id;
        const enUsoEnBase = !this.liberados.has(numero) && !!(await prisma.chip.findFirst({ where: { numero, NOT: { dorsalId: dorsal.id } } }));
        if (enUsoAca || enUsoEnBase) throw new ErrorReglaDeNegocio(`El chip ${numero} ya está asociado a otro dorsal.`);

        if (dorsal.chip) {
            const chip = dorsal.chip;
            this.liberados.add(chip.numero);
            this.escrituras.push(async (ejecutor) => { await actualizarFila(ejecutor, "Chip", chip.id, { numero }); });
            dorsal.chip = { ...chip, numero };
        } else {
            const id = randomUUID();
            this.escrituras.push(async (ejecutor) => { await insertar(ejecutor, "Chip", { id, numero, dorsalId: dorsal.id }); });
            dorsal.chip = { id, numero, dorsalId: dorsal.id } as NonNullable<DorsalConChip["chip"]>;
        }
        this.chips.set(numero, dorsal.id);
    }

    async aplicar(ejecutor: Ejecutor): Promise<void> {
        for (const escritura of this.escrituras) await escritura(ejecutor);
    }
}

export async function listar(busqueda?: string): Promise<DorsalDTO[]> {
    const dorsales = await prisma.dorsal.findMany({
        where: busqueda ? { numero: { contains: busqueda } } : {},
        include: conChip,
    });
    return dorsales.sort(porNumero).map(toDorsalDto);
}

export async function obtener(id: string): Promise<DorsalDTO> {
    const dorsal = await prisma.dorsal.findUnique({ where: { id }, include: conChip });
    if (!dorsal) throw new ErrorNoEncontrado("Dorsal no encontrado.");
    return toDorsalDto(dorsal);
}

export async function crear(datos: CrearDorsal): Promise<DorsalDTO> {
    const id = await enCola(async () => {
        const plan = new PlanDorsales();
        const { dorsal, nuevo } = await plan.dorsal(datos.numero);
        if (!nuevo) throw new ErrorReglaDeNegocio(`El dorsal ${datos.numero} ya existe.`);

        if (datos.chipNumero !== undefined) await plan.asociarChip(dorsal, datos.chipNumero);
        await escribir((ejecutor) => plan.aplicar(ejecutor));
        return dorsal.id;
    });

    return obtener(id);
}

export function cargarInventario(items: ItemInventario[]) {
    return enCola(async () => {
        const plan = new PlanDorsales();
        let creados = 0;
        let existentes = 0;

        for (const item of items) {
            const { dorsal, nuevo } = await plan.dorsal(item.numero);
            if (nuevo) creados++;
            else existentes++;

            if (item.chipNumero !== undefined) await plan.asociarChip(dorsal, item.chipNumero);
        }

        // Todo el inventario se guarda junto: si algo falla no queda cargado a medias
        await escribir((ejecutor) => plan.aplicar(ejecutor));
        return { creados, existentes };
    });
}

export async function vincularChip(dorsalId: string, chipNumero: string): Promise<DorsalDTO> {
    await enCola(async () => {
        const dorsal = await prisma.dorsal.findUnique({ where: { id: dorsalId }, include: conChip });
        if (!dorsal) throw new ErrorNoEncontrado("Dorsal no encontrado.");

        const plan = new PlanDorsales();
        await plan.asociarChip(dorsal, chipNumero);
        await escribir((ejecutor) => plan.aplicar(ejecutor));
    });

    return obtener(dorsalId);
}

export function desvincularChip(dorsalId: string): Promise<DorsalDTO> {
    return enCola(async () => {
        const dorsal = await prisma.dorsal.findUnique({ where: { id: dorsalId }, include: conChip });
        if (!dorsal) throw new ErrorNoEncontrado("Dorsal no encontrado.");
        if (!dorsal.chip) return toDorsalDto(dorsal); // ya no tenía chip

        // Sobre las vistas de PowerSync no hay cascada: si el chip ya leyó algo, no se toca (y no quedan lecturas sueltas)
        const lecturas = await prisma.lecturaRFID.count({ where: { chipId: dorsal.chip.id } });
        if (lecturas > 0) throw new ErrorReglaDeNegocio("No se puede desvincular: el chip ya registró lecturas.");

        const chipId = dorsal.chip.id;
        await escribir((ejecutor) => eliminarFila(ejecutor, "Chip", chipId));
        return toDorsalDto({ ...dorsal, chip: null });
    });
}

// Para mostrar el chip (y avisar si ya se entregó en esta carrera) mientras se escribe el número
export async function consultarEnCarrera(carreraId: string, numero: string): Promise<DorsalEnCarreraDTO> {
    const dorsal = await prisma.dorsal.findFirst({ where: { numero }, include: enCarrera(carreraId) });
    if (!dorsal) throw new ErrorNoEncontrado(`El dorsal ${numero} no está en el inventario.`);
    return toDorsalEnCarreraDto(dorsal);
}

// Dorsales ya entregados en la carrera
export async function listarEntregadosEnCarrera(carreraId: string, busqueda?: string): Promise<DorsalEnCarreraDTO[]> {
    const carrera = await prisma.carrera.findUnique({ where: { id: carreraId }, select: { id: true } });
    if (!carrera) throw new ErrorNoEncontrado("Carrera no encontrada.");

    const dorsales = await prisma.dorsal.findMany({
        where: {
            entregas: { some: { inscripcion: { distanciaCarrera: { idCarrera: carreraId } } } },
            ...(busqueda ? { numero: { contains: busqueda } } : {}),
        },
        include: enCarrera(carreraId),
    });
    return dorsales.sort(porNumero).map(toDorsalEnCarreraDto);
}

// Del chip leído al dorsal y su entrega en la carrera.
// entrega === null: el chip es de un dorsal que no se entregó en esta carrera.
export async function identificarPorChip(carreraId: string, chipNumero: string): Promise<DorsalEnCarreraDTO> {
    const dorsal = await prisma.dorsal.findFirst({
        where: { chip: { numero: chipNumero } },
        include: enCarrera(carreraId),
    });
    if (!dorsal) throw new ErrorNoEncontrado(`El chip ${chipNumero} no está asociado a ningún dorsal.`);
    return toDorsalEnCarreraDto(dorsal);
}