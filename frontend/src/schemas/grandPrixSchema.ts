//frontend/src/schemas/grandPrixSchema.ts
import { z } from 'zod'

export const PUNTAJES_INICIALES_POR_DISTANCIA = ['8', '5', '4', '3', '2'] as const
export const PUNTAJE_POR_FINALIZAR_DEFAULT = '1'
export const PUESTOS_INICIALES_POR_DISTANCIA = PUNTAJES_INICIALES_POR_DISTANCIA.length
export const MIN_PUESTOS_POR_DISTANCIA = 1
export const MENSAJE_DISTANCIA_REPETIDA = 'Distancia repetida.'

export function parsearKilometrajePositivo(valor?: string): number | null {
  const normalizado = valor?.trim().replace(',', '.') ?? ''
  if (!normalizado) return null
  const numero = Number(normalizado)
  return Number.isFinite(numero) && numero > 0 ? numero : null
}

export function obtenerErrorAnioRepetido(
  anioTexto: string | undefined,
  aniosExistentes: readonly number[],
): string {
  const limpio = anioTexto?.trim() ?? ''
  if (!/^\d{1,4}$/.test(limpio)) return ''
  const anio = Number(limpio)
  if (!Number.isInteger(anio) || anio < 1 || anio > 9999) return ''
  return aniosExistentes.includes(anio)
    ? `Ya existe un Grand Prix para el año ${anio}.`
    : ''
}

export function obtenerIndicesDistanciasRepetidas(
  distancias: ReadonlyArray<{ kilometraje?: string } | undefined>,
): Set<number> {
  const indicesPorKm = new Map<number, number[]>()

  distancias.forEach((fila, indice) => {
    const km = parsearKilometrajePositivo(fila?.kilometraje)
    if (km === null) return

    const existentes = indicesPorKm.get(km) ?? []
    existentes.push(indice)
    indicesPorKm.set(km, existentes)
  })

  const repetidos = new Set<number>()
  for (const indices of indicesPorKm.values()) {
    if (indices.length > 1) {
      for (const indice of indices) {
        repetidos.add(indice)
      }
    }
  }

  return repetidos
}

const puntajeCeldaSchema = z
  .string()
  .trim()
  .refine((valor) => {
    if (valor === '') return true
    if (!/^\d+$/.test(valor)) return false
    const numero = Number(valor)
    return Number.isSafeInteger(numero) && numero >= 0
  }, 'Ingresá un entero no negativo.')

const distanciaPuntajeSchema = z.object({
  kilometraje: z
    .string()
    .trim()
    .refine(
      (valor) => parsearKilometrajePositivo(valor) !== null,
      'Ingresá un valor mayor a 0.',
    ),
  porFinalizar: puntajeCeldaSchema,
  puntajes: z
    .array(z.object({ valor: puntajeCeldaSchema }))
    .min(
      MIN_PUESTOS_POR_DISTANCIA,
      `Cada distancia debe tener al menos ${MIN_PUESTOS_POR_DISTANCIA} puesto.`,
    ),
})

const grandPrixBaseSchema = z.object({
  anio: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, 'Ingresá un año válido.')
    .refine((valor) => {
      const anio = Number(valor)
      return Number.isInteger(anio) && anio >= 1 && anio <= 9999
    }, 'Ingresá un año válido.'),
  incluyePorFinalizar: z.boolean(),
  distancias: z.array(distanciaPuntajeSchema),
})

export function crearGrandPrixSchema(aniosExistentes: readonly number[]) {
  return grandPrixBaseSchema.superRefine((datos, ctx) => {
    const errorAnio = obtenerErrorAnioRepetido(datos.anio, aniosExistentes)
    if (errorAnio) {
      ctx.addIssue({
        code: 'custom',
        path: ['anio'],
        message: errorAnio,
      })
    }

    const indicesRepetidos = obtenerIndicesDistanciasRepetidas(datos.distancias)
    for (const indice of indicesRepetidos) {
      ctx.addIssue({
        code: 'custom',
        path: ['distancias', indice, 'kilometraje'],
        message: MENSAJE_DISTANCIA_REPETIDA,
      })
    }
  })
}

export type DistanciaPuntajeForm = z.infer<typeof distanciaPuntajeSchema>
export type GrandPrixForm = z.infer<typeof grandPrixBaseSchema>
