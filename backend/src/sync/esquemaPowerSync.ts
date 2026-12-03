//backend/src/sync/esquemaPowerSync.ts
// Schema de PowerSync de la base local, construido con las columnas generadas desde schema.prisma.
import { column, Schema, Table } from "@powersync/node";
import { COLUMNAS_POWERSYNC } from "./columnasPowerSync.generated";

export function crearEsquemaPowerSync(): Schema {
    const tablas: Record<string, Table> = {};
    for (const [tabla, columnas] of Object.entries(COLUMNAS_POWERSYNC)) {
        tablas[tabla] = new Table(Object.fromEntries(Object.entries(columnas).map(([nombre, tipo]) => [nombre, column[tipo]])));
    }
    return new Schema(tablas);
}