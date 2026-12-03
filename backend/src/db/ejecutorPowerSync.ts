//backend/src/db/ejecutorPowerSync.ts
// Ejecutor sobre el SDK de PowerSync: corre el SQL de escritura.ts por la conexión que tiene cargada la extensión
// (decisión [03]: Prisma solo lee; sus escrituras sobre las vistas fallan).
import type { Ejecutor } from "./escritura";

// Lo común a PowerSyncDatabase y al contexto de una transacción (writeTransaction)
type ContextoSql = {
    execute(sql: string, params?: any[]): Promise<{ rowsAffected?: number }>;
    getAll<T>(sql: string, params?: any[]): Promise<T[]>;
};

export function ejecutorPowerSync(contexto: ContextoSql): Ejecutor {
    return {
        // Sobre una vista rowsAffected puede ser 0 aunque haya funcionado: lo que confirma una escritura es RETURNING
        ejecutar: async (sql, params) => (await contexto.execute(sql, params as any[])).rowsAffected ?? 0,
        consultar: <T>(sql: string, params: unknown[]) => contexto.getAll<T>(sql, params as any[]),
    };
}