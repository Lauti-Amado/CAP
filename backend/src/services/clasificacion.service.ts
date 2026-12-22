//backend/src/services/clasificacion.service.ts

//NO importa otros services de negocio (solo el registro de trazabilidad, que no tiene lógica propia)
// ni sabe de dónde viene un resultado: lo carga una persona (manual) hoy y podrá hacerlo la captura RFID,
// llamando a las mismas funciones.
import { prisma } from "../config/prisma";
import { EstadoClasificacion, Prisma } from "../generated/prisma/client";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { clasificacionInclude, toClasificacionDto, type ClasificacionDTO, type ClasificacionTiempoRealDTO} from "../dtos/clasificacion.dto";
import { toPaginaDto, type PaginaDTO } from "../dtos/pagina.dto";
import type { FiltrosClasificacion, ImportarResultados, RegistrarResultado } from "../validations/clasificacion.validations";
import * as reglas from "./clasificacion.reglas";
import { actualizar as actualizarFila, esViolacionDeUnicidad, insertar, insertarVarias } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";
import { registrarModificacion } from "./registroModificacion.service";
import { notificarClasificacionActualizada } from "../events/clasificacion.events";

const deCarrera = (carreraId: string) =>
    ({ inscripcion: { distanciaCarrera: { idCarrera: carreraId } } }) satisfies Prisma.ClasificacionWhereInput;

const deDistancia = (idCarrera: string, idDistancia: string) =>
    ({ inscripcion: { idCarrera, idDistancia } }) satisfies Prisma.ClasificacionWhereInput;

async function obtenerCarrera(carreraId: string) {
    const carrera = await prisma.carrera.findUnique({
        where: { id: carreraId },
        select: { id: true, estado: true, fechaHoraCarrera: true },
    });
    if (!carrera) throw new ErrorNoEncontrado("Carrera no encontrada.");
    return carrera;
}

// Devuelve la carrera, asegurándose de que sus corredores tengan una clasificación "Pendiente"
// si la carrera ya largó (a partir de ahí no se entregan más kits, así que el listado es estable).
async function carreraConClasificaciones(carreraId: string) {
    const carrera = await obtenerCarrera(carreraId);
    if (reglas.carreraAdmiteClasificacion(carrera.estado)) await sincronizarPendientes(carrera.id);
    return carrera;
}

function condicionBusqueda(busqueda: string): Prisma.ClasificacionWhereInput {
    return {
        OR: [
            { inscripcion: { corredor: { persona: { dni: { contains: busqueda } } } } },
            { inscripcion: { corredor: { persona: { nombre: { contains: busqueda } } } } },
            { inscripcion: { corredor: { persona: { apellido: { contains: busqueda } } } } },
            { inscripcion: { entregaKit: { dorsal: { numero: { contains: busqueda } } } } },
        ],
    };
}

// Construye el where de Prisma a partir de los filtros opcionales (reutilizado en listar y exportar)
function construirWhere(carreraId: string, filtros: FiltrosClasificacion): Prisma.ClasificacionWhereInput {
    return {
        ...deCarrera(carreraId),
        ...(filtros.estado    ? { estado: filtros.estado } : {}),
        ...(filtros.busqueda  ? condicionBusqueda(filtros.busqueda) : {}),
        ...(filtros.sexo      ? { inscripcion: { corredor: { sexo: filtros.sexo } } } : {}),
        ...(filtros.distancia ? { inscripcion: { distanciaCarrera: { distancia: { kilometraje: filtros.distancia } } } } : {}),
        ...(filtros.categoria ? {
            resultado: {
                resultadosCategoria: {
                    some: { categoria: { nombre: { contains: filtros.categoria } } },
                },
            },
        } : {}),
    };
}

// Crea la clasificación "Pendiente" de cada inscripción confirmada (con kit entregado) que todavía no la tenga.
// Es idempotente: se puede llamar cuantas veces haga falta. Devuelve cuántas creó.
export function sincronizarPendientes(carreraId: string): Promise<number> {
    // En cola: leer lo que falta y crearlo van juntos, así dos pedidos simultáneos no crean la misma clasificación
    return enCola(async () => {
        const faltantes = await prisma.inscripcion.findMany({
            where: {
                estado: "Confirmada",
                entregaKit: { isNot: null },
                distanciaCarrera: { idCarrera: carreraId },
                clasificacion: { is: null },
            },
            select: { id: true },
        });
        if (faltantes.length === 0) return 0;

        try {
            // Id determinístico: la misma inscripción da siempre la misma clasificación
            await escribir((ejecutor) => insertarVarias(ejecutor, "Clasificacion", faltantes.map((inscripcion) => ({
                id: idDeterministico("Clasificacion", inscripcion.id),
                inscripcionId: inscripcion.id,
            }))));
            return faltantes.length;
        } catch (error) {
            // Otra request ya las creó en simultáneo
            if (esViolacionDeUnicidad(error)) return 0;
            throw error;
        }
    });
}

// Todas las clasificaciones de una carrera paginadas, con filtros opcionales
export async function listarPorCarrera(carreraId: string, filtros: FiltrosClasificacion): Promise<PaginaDTO<ClasificacionDTO>> {
    await carreraConClasificaciones(carreraId);

    const where = construirWhere(carreraId, filtros);
    const { pagina, limite } = filtros;
    const skip = (pagina - 1) * limite;

    const [total, clasificaciones] = await Promise.all([
        prisma.clasificacion.count({ where }),
        prisma.clasificacion.findMany({
            where,
            include: clasificacionInclude,
            skip,
            take: limite,
        }),
    ]);

    const datos = clasificaciones.map(toClasificacionDto).sort(reglas.compararPorPuesto);
    return toPaginaDto(datos, total, pagina, limite);
}

// Datos de la vista de clasificación en tiempo real: resumen + últimas llegadas
export async function obtenerTiempoReal(carreraId: string, limite: number): Promise<ClasificacionTiempoRealDTO> {
    const carrera = await carreraConClasificaciones(carreraId);

    const [grupos, llegadas] = await Promise.all([
        prisma.clasificacion.groupBy({
            by: ["estado"],
            where: deCarrera(carreraId),
            _count: { _all: true },
        }),
        prisma.clasificacion.findMany({
            where: { ...deCarrera(carreraId), resultado: { isNot: null } },
            orderBy: { resultado: { fechaHoraCreacion: "desc" } },
            take: limite,
            include: clasificacionInclude,
        }),
    ]);

    const conteos = Object.fromEntries(
        Object.values(EstadoClasificacion).map((estado) => [estado, 0])
    ) as Record<EstadoClasificacion, number>;
    for (const grupo of grupos) conteos[grupo.estado] = grupo._count._all;

    return {
        carrera: { id: carrera.id, estado: carrera.estado, fechaHoraCarrera: carrera.fechaHoraCarrera },
        resumen: reglas.resumirConteos(conteos),
        llegadas: llegadas.map(toClasificacionDto),
    };
}

export async function obtenerPorId(id: string): Promise<ClasificacionDTO> {
    const clasificacion = await prisma.clasificacion.findUnique({
        where: { id },
        include: clasificacionInclude,
    });
    if (!clasificacion) throw new ErrorNoEncontrado("Clasificación no encontrada.");
    return toClasificacionDto(clasificacion);
}

// Cambio manual de estado (por ejemplo, descalificar a un corredor)
export async function cambiarEstado(id: string, nuevoEstado: EstadoClasificacion, usuarioId: string): Promise<ClasificacionDTO> {
    const carreraId = await enCola(async () => {
        const clasificacion = await prisma.clasificacion.findUnique({
            where: { id },
            include: {
                resultado: { select: { id: true } },
                inscripcion: { select: { distanciaCarrera: { select: { carrera: { select: { id: true, estado: true } } } } } },
            },
        });
        if (!clasificacion) throw new ErrorNoEncontrado("Clasificación no encontrada.");

        const carrera = clasificacion.inscripcion.distanciaCarrera.carrera;
        if (!reglas.carreraAdmiteClasificacion(carrera.estado)) {
            throw new ErrorReglaDeNegocio("La carrera no está en curso ni finalizada.");
        }

        if (clasificacion.estado !== nuevoEstado) {
            const cambio = reglas.evaluarCambioEstado(clasificacion.estado, nuevoEstado, clasificacion.resultado !== null);
            if (!cambio.permitido) throw new ErrorReglaDeNegocio(cambio.motivo);

            await escribir(async (ejecutor) => {
                await actualizarFila(ejecutor, "Clasificacion", id, { estado: nuevoEstado });

                await registrarModificacion(ejecutor, {
                    usuarioId,
                    carreraId: carrera.id,
                    entidad: "Clasificacion",
                    entidadId: id,
                    accion: "Modificacion",
                    cambios: [{ campo: "estado", anterior: clasificacion.estado, nuevo: nuevoEstado }],
                });
            });
        }

        return carrera.id;
    });

    const dto = toClasificacionDto(await prisma.clasificacion.findUniqueOrThrow({ where: { id }, include: clasificacionInclude }));
    notificarClasificacionActualizada({ carreraId });
    return dto;
}

// Registra (o corrige) el resultado de un corredor. Deja la clasificación en "Finalizo".
// `ahora` se recibe como parámetro para no depender del reloj dentro de la lógica.
export async function registrarResultado(
    id: string,
    datos: RegistrarResultado,
    usuarioId: string,
    ahora: Date = new Date()
): Promise<ClasificacionDTO> {
    const carreraId = await enCola(async () => {
        const clasificacion = await prisma.clasificacion.findUnique({
            where: { id },
            include: {
                resultado: true,
                inscripcion: {
                    select: {
                        estado: true,
                        idCarrera: true,
                        idDistancia: true,
                        entregaKit: { select: { id: true } },
                        distanciaCarrera: { select: { carrera: { select: { id: true, estado: true, fechaHoraCarrera: true, ejecucion: { select: { fechaHoraInicio: true } } } } } },
                    },
                },
            },
        });
        if (!clasificacion) throw new ErrorNoEncontrado("Clasificación no encontrada.");

        const { inscripcion } = clasificacion;
        const carrera = inscripcion.distanciaCarrera.carrera;

        if (!reglas.carreraAdmiteClasificacion(carrera.estado)) {
            throw new ErrorReglaDeNegocio("La carrera no está en curso ni finalizada.");
        }
        if (!reglas.inscripcionHabilitada({ estado: inscripcion.estado, tieneEntregaKit: inscripcion.entregaKit !== null })) {
            throw new ErrorReglaDeNegocio("El corredor no está habilitado para clasificar (kit no entregado o inscripción anulada).");
        }
        if (clasificacion.estado === "Descalificado") {
            throw new ErrorReglaDeNegocio("El corredor está descalificado: no se le puede registrar un resultado.");
        }

        // Tiempo: el informado (o null explícito), el que ya tenía, o el que transcurrió desde la largada
        let tiempoLlegada: number | null;
        if (datos.tiempoLlegada !== undefined) {
            tiempoLlegada = datos.tiempoLlegada;
        } else if (clasificacion.resultado) {
            tiempoLlegada = clasificacion.resultado.tiempoLlegada;
        } else if (carrera.estado === "En_curso") {
            //Hora real de largada (las carreras viejas la tenían en fechaHoraCarrera)
            const largada = carrera.ejecucion?.fechaHoraInicio ?? carrera.fechaHoraCarrera;
            tiempoLlegada = reglas.calcularTiempoDesdeLargada(ahora, largada);
            if (tiempoLlegada <= 0) {
                throw new ErrorReglaDeNegocio("No se pudo calcular el tiempo: la carrera todavía no largó. Informá el tiempo de llegada o enviá null.");
            }
        } else {
            throw new ErrorReglaDeNegocio("La carrera ya finalizó: informá el tiempo de llegada o enviá null para registrarlo sin tiempo.");
        }

        const totalParticipantes = await prisma.clasificacion.count({
            where: deDistancia(inscripcion.idCarrera, inscripcion.idDistancia),
        });
        if (!reglas.puestoEnRango(datos.puestoGeneral, totalParticipantes)) {
            throw new ErrorReglaDeNegocio(`El puesto debe estar entre 1 y ${totalParticipantes} para esta distancia.`);
        }

        // Puesto y tiempo únicos dentro de la misma distancia y tipo
        const otrosResultados = {
            clasificacionId: { not: id },
            clasificacion: deDistancia(inscripcion.idCarrera, inscripcion.idDistancia),
        } satisfies Prisma.ResultadoWhereInput;

        const puestoTomado = await prisma.resultado.findFirst({
            where: { ...otrosResultados, puestoGeneral: datos.puestoGeneral },
            select: { id: true },
        });
                if (puestoTomado) throw new ErrorReglaDeNegocio(`El puesto ${datos.puestoGeneral} ya fue asignado a otro corredor de esta distancia.`);

        if (tiempoLlegada !== null) {
            const tiempoTomado = await prisma.resultado.findFirst({
                where: { ...otrosResultados, tiempoLlegada },
                select: { id: true },
            });
            if (tiempoTomado) throw new ErrorReglaDeNegocio("Ese tiempo ya fue asignado a otro corredor.");
        }

        const estadoResultado = datos.estado ?? clasificacion.resultado?.estado ?? "Oficial";

        // Una sola fila por clasificación (unique clasificacionId): se usa lo que ya se leyó antes de escribir
        const valoresResultado = { tiempoLlegada, puestoGeneral: datos.puestoGeneral, estado: estadoResultado };
        await escribir(async (ejecutor) => {
            let resultadoId: string;
            if (clasificacion.resultado) {
                resultadoId = clasificacion.resultado.id;
                await actualizarFila(ejecutor, "Resultado", resultadoId, valoresResultado, { ahora });
            } else {
                resultadoId = String((await insertar(ejecutor, "Resultado", { id: idDeterministico("Resultado", id), clasificacionId: id, ...valoresResultado }, { ahora })).id);
            }
            await actualizarFila(ejecutor, "Clasificacion", id, { estado: "Finalizo" }, { ahora });

            // Trazabilidad: qué cambió en el resultado y en el estado de la clasificación
            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "Resultado",
                entidadId: resultadoId,
                accion: clasificacion.resultado ? "Modificacion" : "Creacion",
                cambios: [
                    { campo: "tiempoLlegada", anterior: clasificacion.resultado?.tiempoLlegada, nuevo: tiempoLlegada },
                    { campo: "puestoGeneral", anterior: clasificacion.resultado?.puestoGeneral, nuevo: datos.puestoGeneral },
                    { campo: "estado", anterior: clasificacion.resultado?.estado, nuevo: estadoResultado },
                ],
                ahora,
            });
            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "Clasificacion",
                entidadId: id,
                accion: "Modificacion",
                cambios: [{ campo: "estado", anterior: clasificacion.estado, nuevo: "Finalizo" }],
                ahora,
            });
        });

        return carrera.id;
    });

    const dto = toClasificacionDto(await prisma.clasificacion.findUniqueOrThrow({ where: { id }, include: clasificacionInclude }));
    notificarClasificacionActualizada({ carreraId });
    return dto;
}

// Importación masiva de resultados/tiempos desde Excel (por DNI/Dorsal o por posición->puesto).
// Mismo patrón que registrarResultado: leer, decidir y escribir todo junto en la cola, con trazabilidad.
// Si una fila no es válida no se escribe ninguna.
export async function importarResultados(
    carreraId: string,
    datos: ImportarResultados,
    usuarioId: string,
    ahora: Date = new Date()
): Promise<{ importados: number }> {
    // Fuera de la cola: crea las clasificaciones "Pendiente" que falten (sincronizarPendientes usa su propia cola)
    const carrera = await carreraConClasificaciones(carreraId);
    if (!reglas.carreraAdmiteClasificacion(carrera.estado)) {
        throw new ErrorReglaDeNegocio("La carrera no está en curso ni finalizada.");
    }

    const importados = await enCola(async () => {
        const clasificaciones = await prisma.clasificacion.findMany({
            where: deCarrera(carreraId),
            select: {
                id: true,
                estado: true,
                resultado: { select: { id: true, puestoGeneral: true, tiempoLlegada: true, estado: true } },
                inscripcion: {
                    select: {
                        estado: true,
                        idDistancia: true,
                        distanciaCarrera: { select: { distancia: { select: { kilometraje: true } } } },
                        corredor: { select: { persona: { select: { dni: true } } } },
                        entregaKit: { select: { dorsal: { select: { numero: true } } } },
                    },
                },
            },
        });

        const paraImportar: reglas.ClasificacionParaImportar[] = clasificaciones.map((c) => ({
            id: c.id,
            estado: c.estado,
            idDistancia: c.inscripcion.idDistancia,
            kilometraje: c.inscripcion.distanciaCarrera.distancia.kilometraje,
            inscripcionEstado: c.inscripcion.estado,
            dorsal: c.inscripcion.entregaKit?.dorsal.numero ?? null,
            dni: c.inscripcion.corredor.persona.dni,
            resultado: c.resultado,
        }));

        const plan = reglas.planificarImportacionResultados(paraImportar, datos.filas, datos.distancia);
        if (!plan.ok) throw new ErrorReglaDeNegocio(plan.motivo);

        const porId = new Map(clasificaciones.map((c) => [c.id, c]));
        await escribir(async (ejecutor) => {
            for (const op of plan.operaciones) {
                const { estado, resultado } = porId.get(op.clasificacionId)!;
                const valores = { puestoGeneral: op.puestoGeneral, tiempoLlegada: op.tiempoLlegada, estado: op.estadoResultado };

                // Una sola fila por clasificación (unique clasificacionId): se decide con lo leído antes de escribir
                let resultadoId: string;
                if (resultado) {
                    resultadoId = resultado.id;
                    await actualizarFila(ejecutor, "Resultado", resultadoId, valores, { ahora });
                } else {
                    const id = idDeterministico("Resultado", op.clasificacionId);
                    resultadoId = String((await insertar(ejecutor, "Resultado", { id, clasificacionId: op.clasificacionId, ...valores }, { ahora })).id);
                }
                if (estado !== "Finalizo") {
                    await actualizarFila(ejecutor, "Clasificacion", op.clasificacionId, { estado: "Finalizo" }, { ahora });
                }

                // Trazabilidad: solo quedan los campos que cambiaron
                await registrarModificacion(ejecutor, {
                    usuarioId,
                    carreraId,
                    entidad: "Resultado",
                    entidadId: resultadoId,
                    accion: resultado ? "Modificacion" : "Creacion",
                    cambios: [
                        { campo: "tiempoLlegada", anterior: resultado?.tiempoLlegada, nuevo: op.tiempoLlegada },
                        { campo: "puestoGeneral", anterior: resultado?.puestoGeneral, nuevo: op.puestoGeneral },
                        { campo: "estado", anterior: resultado?.estado, nuevo: op.estadoResultado },
                    ],
                    ahora,
                });
                await registrarModificacion(ejecutor, {
                    usuarioId,
                    carreraId,
                    entidad: "Clasificacion",
                    entidadId: op.clasificacionId,
                    accion: "Modificacion",
                    cambios: [{ campo: "estado", anterior: estado, nuevo: "Finalizo" }],
                    ahora,
                });
            }
        });

        return plan.operaciones.length;
    });

    notificarClasificacionActualizada({ carreraId });
    return { importados };
}