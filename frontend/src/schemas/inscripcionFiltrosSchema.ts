//frontend/src/schemas/inscripcionFiltrosSchema.ts
import { z } from 'zod'

// Filtros del listado de inscripciones de una carrera en Entrega de Kits.
// DNI parcial de hasta 8 dígitos; distancia combina kilometraje y modalidad ("10-Competitiva").
export const filtrosInscripcionesSchema = z.object({
  dni: z.string().trim().regex(/^\d{0,8}$/, 'Ingresá solo números (hasta 8 dígitos).'),
  distanciaModalidad: z.string(),
  pago: z.enum(['', 'true', 'false']),
  estado: z.enum(['', 'Pagada', 'Confirmada']),
})

export type FiltrosInscripcionesForm = z.infer<typeof filtrosInscripcionesSchema>
