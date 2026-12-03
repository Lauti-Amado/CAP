//backend/src/validations/personaFusion.validations.ts
import { z } from "zod";

export const dniParamSchema = z.object({
    dni: z.string().trim().regex(/^\d{7,8}$/, "DNI inválido, ingresá solo números sin puntos"),
});

// GET /api/personas-duplicadas/:dni (sin ids: gana la más antigua)
export const previsualizarQuerySchema = z.object({
    canonicaId: z.uuid().optional(),
    duplicadaId: z.uuid().optional(),
});

// POST /api/personas-duplicadas/:dni/fusionar
// resoluciones: qué inscripción se conserva en cada carrera repetida (clave: id de la carrera)
export const fusionarSchema = z.object({
    canonicaId: z.uuid().optional(),
    duplicadaId: z.uuid().optional(),
    resoluciones: z.record(z.string().min(1), z.enum(["canonica", "duplicada"])).default({}),
});

export type FusionarBody = z.infer<typeof fusionarSchema>;