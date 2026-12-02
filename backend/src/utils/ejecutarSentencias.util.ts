//backend/src/utils/ejecutarSentencias.util.ts
import type { Ejecutor } from "../db/escritura";
import type { Sentencia } from "../rules/fusionSentencias.rules";

// Corre las sentencias en orden. Si una no afecta exactamente una fila (RETURNING "id"), lanza un error: dentro de una
// transacción (Prisma hoy, writeTransaction de PowerSync después) eso revierte todo lo anterior.
export async function ejecutarSentencias(ejecutor: Ejecutor, sentencias: Sentencia[]): Promise<void> {
    for (const sentencia of sentencias) {
        const filas = await ejecutor.consultar(sentencia.sql, sentencia.params);
        if (filas.length !== 1) {
            throw new Error(`La sentencia debía afectar una fila y afectó ${filas.length}: ${sentencia.descripcion}`);
        }
    }
}
