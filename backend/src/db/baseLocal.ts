//backend/src/db/baseLocal.ts
// Qué base local se usa y cómo se prepara (decisión [08], pasos de la etapa 2).
//   BASE_LOCAL=prisma     (por defecto) tablas reales creadas por Prisma Migrate; las escrituras van por Prisma.
//   BASE_LOCAL=powersync  el esquema lo crea PowerSync (vistas sobre sus tablas internas); Prisma solo lee y las
//                         escrituras van por el SDK.
import { existsSync, renameSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { archivoDeLaBase, obtenerPowerSync } from "../sync/powersync";

export type ModoBase = "prisma" | "powersync";

export function modoBase(): ModoBase {
    return process.env.BASE_LOCAL === "powersync" ? "powersync" : "prisma";
}

// Una base creada por Prisma Migrate no sirve para PowerSync: no puede crear una vista donde ya hay una tabla real
export function esBaseDePrisma(archivo: string): boolean {
    if (!existsSync(archivo)) return false;
    const bd = new Database(archivo, { readonly: true, fileMustExist: true });
    try {
        return bd.prepare(`SELECT 1 FROM sqlite_master WHERE name = '_prisma_migrations'`).get() !== undefined;
    } finally {
        bd.close();
    }
}

// La base vieja se conserva como respaldo (nunca se borra) y se crea una nueva
export function respaldarBaseDePrisma(archivo: string, ahora: Date = new Date()): string | null {
    if (!esBaseDePrisma(archivo)) return null;
    const marca = ahora.toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const destino = path.join(path.dirname(archivo), `${path.basename(archivo)}.prisma-${marca}.bak`);
    renameSync(archivo, destino);
    for (const sufijo of ["-wal", "-shm"]) {
        if (existsSync(archivo + sufijo)) renameSync(archivo + sufijo, destino + sufijo);
    }
    return destino;
}

// Se llama al arrancar el backend, antes de atender pedidos. Con BASE_LOCAL=prisma no hace nada.
export async function inicializarBaseLocal(): Promise<void> {
    if (modoBase() !== "powersync") return;

    const { dbFilename, dbLocation } = archivoDeLaBase();
    const respaldo = respaldarBaseDePrisma(path.join(dbLocation, dbFilename));
    if (respaldo) console.warn(`La base local era de Prisma: se guardó como respaldo en ${respaldo} y se crea una nueva.`);

    // Crea (o actualiza) las vistas a partir del esquema: PowerSync guarda los datos como JSON, sin migraciones
    await obtenerPowerSync().init();
}