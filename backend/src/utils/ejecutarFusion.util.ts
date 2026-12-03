//backend/src/utils/ejecutarFusion.util.ts
import { guardarModificaciones } from "../db/auditoria";
import type { Ejecutor } from "../db/escritura";
import { aSentencias } from "../rules/fusionSentencias.rules";
import type { OperacionFusion } from "../rules/fusionPersonas.rules";
import { ejecutarSentencias } from "./ejecutarSentencias.util";

// Ejecuta un plan sin conflictos y deja constancia en RegistroModificacion de cada inscripción eliminada
// (con el Administrador que resolvió la fusión). Debe correr dentro de una única transacción.
export async function ejecutarFusion(
    ejecutor: Ejecutor,
    plan: OperacionFusion[],
    usuarioId: string,
    ahora: Date = new Date()
): Promise<void> {
    await ejecutarSentencias(ejecutor, aSentencias(plan, ahora));

    for (const operacion of plan) {
        if (operacion.tipo !== "descartarInscripcion") continue;
        await guardarModificaciones(ejecutor, {
            usuarioId,
            carreraId: operacion.carreraId,
            entidad: "Inscripcion",
            entidadId: operacion.inscripcionId,
            accion: "Eliminacion",
            cambios: [{ campo: "estado", anterior: operacion.estado, nuevo: "Eliminada por fusión de personas" }],
            ahora,
        });
    }
}
