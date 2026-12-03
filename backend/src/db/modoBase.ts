//backend/src/db/modoBase.ts
// Qué base local se usa (decisión [08]). Archivo aparte para que lo puedan importar tanto db/ como sync/ sin ciclos.
//   BASE_LOCAL=prisma     (por defecto) tablas reales creadas por Prisma Migrate; las escrituras van por Prisma.
//   BASE_LOCAL=powersync  el esquema lo crea PowerSync; Prisma solo lee y las escrituras van por el SDK.
export type ModoBase = "prisma" | "powersync";

export function modoBase(): ModoBase {
    return process.env.BASE_LOCAL === "powersync" ? "powersync" : "prisma";
}