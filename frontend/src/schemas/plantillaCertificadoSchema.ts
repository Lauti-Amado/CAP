//frontend/src/schemas/plantillaCertificadoSchema.ts
import { z } from 'zod'

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido (#RRGGBB)')

const bloqueFirma = z.object({
  id: z.string().min(1),
  tipo: z.literal('firma'),
  trazo: z.string().max(10000),
  nombre: z.string().trim().max(60, 'Máximo 60 caracteres.'),
  cargo: z.string().trim().max(60, 'Máximo 60 caracteres.'),
})

const bloqueTexto = z.object({
  id: z.string().min(1),
  tipo: z.literal('texto'),
  texto: z.string().trim().min(1, 'Escribí el texto.').max(120, 'Máximo 120 caracteres.'),
  fuente: z.string().trim().min(1).max(100),
  tamano: z.enum(['chico', 'mediano', 'grande']),
  negrita: z.boolean(),
  cursiva: z.boolean(),
  color: z.enum(['primario', 'secundario', 'oscuro']),
})

export const plantillaCertificadoSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio.').max(100, 'Máximo 100 caracteres.'),
  style: z.object({
    primaryColor: color,
    secondaryColor: color,
    backgroundColor: color,
    fontFamily: z.string().trim().min(1).max(100),
    rounded: z.boolean(),
    shadows: z.boolean(),
    watermark: z.boolean(),
    watermarkText: z.string().trim().max(30, 'Máximo 30 caracteres.'),
  }),
  blocks: z.array(z.discriminatedUnion('tipo', [bloqueFirma, bloqueTexto])).max(4),
})