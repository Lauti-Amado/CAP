//backend/src/services/carreraEstado.service.ts
import { prisma } from "../config/prisma";
import { actualizar as actualizarFila, actualizarVarias, insertar } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";
import type { Ejecutor } from "../db/escritura";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { carreraInclude, toCarreraDto, type CarreraDTO } from "../dtos/carrera.dto";
import { notificarClasificacionActualizada } from "../events/clasificacion.events";
import { notificarCarreraFinalizada, notificarCarreraIniciada } from "../events/carrera.events";
import * as reglas from "../rules/carrera.rules";
import { sincronizarPendientes } from "./clasificacion.service";
import { iniciarMonitoreoBackup, generarBackupExcel, detenerMonitoreoBackup } from "./backupService"; // 🟢 Importamos el servicio de backup

// Una sola ejecución por carrera (unique carreraId): si ya existe se actualiza, si no se crea.
// Se pregunta antes de escribir (la lectura no puede ir dentro de la transacción de escritura)
const idEjecucion = async (carreraId: string) =>
    (await prisma.ejecucionCarrera.findUnique({ where: { carreraId }, select: { id: true } }))?.id ?? null;

async function guardarEjecucion(ejecutor: Ejecutor, existenteId: string | null, carreraId: string, fechaHoraInicio: Date, fechaHoraFin: Date | null): Promise<void> {
    if (existenteId) {
        await actualizarFila(ejecutor, "EjecucionCarrera", existenteId, { fechaHoraInicio, fechaHoraFin });
    } else {
        await insertar(ejecutor, "EjecucionCarrera", { id: idDeterministico("EjecucionCarrera", carreraId), carreraId, fechaHoraInicio, fechaHoraFin });
    }
}

const obtenerCarrera = async (id: string) => toCarreraDto(await prisma.carrera.findUniqueOrThrow({ where: { id }, include: carreraInclude }));

// Entrega_kits -> En_curso. Se guarda la hora real de largada y NO se toca la hora estimada.
export async function iniciar(carreraId: string, ahora: Date = new Date()): Promise<CarreraDTO> {
    await enCola(async () => {
        const actual = await prisma.carrera.findUnique({ where: { id: carreraId } });
        if (!actual) throw new ErrorNoEncontrado("Carrera no encontrada.");

        const otrasEnCurso = await prisma.carrera.count({ where: { estado: "En_curso", NOT: { id: carreraId } } });
        const evaluacion = reglas.evaluarInicio(actual.estado, otrasEnCurso > 0);
        if (!evaluacion.permitida) throw new ErrorReglaDeNegocio(evaluacion.motivo);

        const ejecucionId = await idEjecucion(carreraId);
        await escribir(async (ejecutor) => {
            await actualizarFila(ejecutor, "Carrera", carreraId, { estado: "En_curso" });
            await guardarEjecucion(ejecutor, ejecucionId, carreraId, ahora, null);
        });
    });

    // Desde acá no se entregan más kits: todos los corredores habilitados tienen su clasificación "Pendiente"
    await sincronizarPendientes(carreraId);

    // 🟢 1. INTEGRACIÓN BACKUP: Arrancar el ciclo automático cada 5 minutos al iniciar la carrera
    iniciarMonitoreoBackup(carreraId);

    // Por ejemplo, inicia la sesión de cronometraje de la CloudBox (listeners/rfid.listener.ts)
    notificarCarreraIniciada({ carreraId });

    return obtenerCarrera(carreraId);
}

// En_curso -> Finalizada. Los que no llegaron pasan a "No_finalizo".
export async function finalizar(carreraId: string, ahora: Date = new Date()): Promise<CarreraDTO> {
    const actual = await prisma.carrera.findUnique({ where: { id: carreraId }, select: { estado: true, fechaHoraCarrera: true, ejecucion: { select: { fechaHoraInicio: true}} }, });
    if (!actual) throw new ErrorNoEncontrado("Carrera no encontrada.");

    const evaluacion = reglas.evaluarFinalizacion(actual.estado);
    if (!evaluacion.permitida) throw new ErrorReglaDeNegocio(evaluacion.motivo);

    await sincronizarPendientes(carreraId); // idempotente: por si alguna quedó sin crear

    //Las carreras iniciadas antes de existir EjecucionCarrera tenían la hora real de largada en fechaHoraCarrera
    const inicio = actual.ejecucion?.fechaHoraInicio ?? actual.fechaHoraCarrera;

    // 🟢 2. INTEGRACIÓN BACKUP: Generar el Excel de clasificación final obligatorio justo antes de cerrar
    await generarBackupExcel(carreraId);

    // 🟢 3. INTEGRACIÓN BACKUP: Detener el temporizador de los 5 minutos en segundo plano
    detenerMonitoreoBackup();

    await enCola(async () => {
        const pendientes = await prisma.clasificacion.findMany({
            where: { estado: "Pendiente", inscripcion: { idCarrera: carreraId } },
            select: { id: true },
        });
        const ejecucionId = await idEjecucion(carreraId);
        await escribir(async (ejecutor) => {
            await actualizarVarias(ejecutor, "Clasificacion", pendientes.map((c) => c.id), { estado: "No_finalizo" });
            await actualizarFila(ejecutor, "Carrera", carreraId, { estado: "Finalizada" });
            await guardarEjecucion(ejecutor, ejecucionId, carreraId, inicio, ahora);
        });
    });

    // Con la carrera Finalizada el listener regenera los resultados por categoría
    notificarClasificacionActualizada({ carreraId });
    notificarCarreraFinalizada({ carreraId });

    return obtenerCarrera(carreraId);
}