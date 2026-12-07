//backend/tests/helpers/baseDePrueba.ts
// Prepara una base temporal para probar los services en cada modo de la base local.
//   prisma:    tablas reales creadas por las migraciones.
//   powersync: vistas creadas por PowerSync (Prisma lee, el SDK escribe).
// Hay que llamar a entornoDePrueba() ANTES de importar cualquier módulo del backend: el cliente de Prisma toma
// DATABASE_URL al cargarse.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

export type ModoDePrueba = "prisma" | "powersync";

export function entornoDePrueba(modo: ModoDePrueba): string {
    const carpeta = mkdtempSync(path.join(os.tmpdir(), `cap-${modo}-`));
    process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
    process.env.BASE_LOCAL = modo;
    process.env.JWT_SECRET ??= "test";
    process.env.CLAVES_RESPALDO_SECRET = "00".repeat(32);
    process.env.BACKUP_DIR = path.join(carpeta, "backups"); // el backup en Excel de la carrera escribe acá
    return carpeta;
}

export async function crearBase(modo: ModoDePrueba, carpeta: string): Promise<void> {
    if (modo === "powersync") {
        const { inicializarBaseLocal } = await import("../../src/db/baseLocal.js");
        await inicializarBaseLocal();
        return;
    }
    const bd = new Database(path.join(carpeta, "local.db"));
    const dir = path.resolve(__dirname, "..", "..", "prisma", "migrations");
    for (const nombre of readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort()) {
        bd.exec(readFileSync(path.join(dir, nombre, "migration.sql"), "utf8"));
    }
    bd.close();
}

export async function limpiarBase(modo: ModoDePrueba, carpeta: string): Promise<void> {
    if (modo === "powersync") {
        const { detenerSincronizacion } = await import("../../src/sync/powersync.js");
        await detenerSincronizacion();
    }
    const { prisma } = await import("../../src/config/prisma.js");
    await prisma.$disconnect();
    rmSync(carpeta, { recursive: true, force: true });
}