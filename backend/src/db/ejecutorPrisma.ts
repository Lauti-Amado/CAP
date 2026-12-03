//backend/src/db/ejecutorPrisma.ts
// Ejecutor sobre Prisma: corre el SQL de escritura.ts con la misma conexión (y la misma transacción) del cliente que reciba.
// Es el reemplazo que se cambia por el del SDK de PowerSync cuando la base local pase a ser suya.
import type { Ejecutor } from "./escritura";

// Lo común a PrismaClient y a Prisma.TransactionClient
type ClienteSql = {
    $executeRawUnsafe(consulta: string, ...valores: unknown[]): Promise<number>;
    $queryRawUnsafe<T = unknown>(consulta: string, ...valores: unknown[]): Promise<T>;
};

export function ejecutorDe(cliente: ClienteSql): Ejecutor {
    return {
        ejecutar: (sql, params) => cliente.$executeRawUnsafe(sql, ...params),
        consultar: <T>(sql: string, params: unknown[]) => cliente.$queryRawUnsafe<T[]>(sql, ...params),
    };
}
