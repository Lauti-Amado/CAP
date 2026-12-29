//frontend/src/utils/inscripcion.ts
import type { CSSProperties } from 'react'
import type { Distancia } from '../types/carrera'
import type { EstadoInscripcionBackend, TipoDistanciaBackend } from '../types/inscripcion'

export type EstiloPillPersonalizado = {
  backgroundColor: string
  color: string
  borderColor: string
}

export function crearEstiloBadge(estilo: EstiloPillPersonalizado): CSSProperties {
  return {
    backgroundColor: estilo.backgroundColor,
    color: estilo.color,
    '--bs-border-color': estilo.borderColor,
  } as CSSProperties
}

// Colores de Estado: "Para entrega" cálido/pendiente sin urgencia; "Kit entregado" calmo/resuelto
export const ESTADO_INSCRIPCION_KITS: Record<
  EstadoInscripcionBackend,
  { etiqueta: string; estilo: EstiloPillPersonalizado }
> = {
  Pagada: {
    etiqueta: 'Para entrega',
    estilo: {
      backgroundColor: '#ffedd5',
      color: '#9a3412',
      borderColor: '#fdba74',
    },
  },
  Confirmada: {
    etiqueta: 'Kit entregado',
    estilo: {
      backgroundColor: '#e2e8f0',
      color: '#334e68',
      borderColor: '#cbd5e1',
    },
  },
  En_proceso: {
    etiqueta: 'En proceso',
    estilo: {
      backgroundColor: '#f3f4f6',
      color: '#6b7280',
      borderColor: '#e5e7eb',
    },
  },
  Anulada: {
    etiqueta: 'Anulada',
    estilo: {
      backgroundColor: '#fee2e2',
      color: '#991b1b',
      borderColor: '#fca5a5',
    },
  },
}

// Una inscripción sin pago o sin apto médico no está lista para entregar aunque en la base figure como Pagada o En_proceso
export const ESTADO_FALTA_REQUISITO: { etiqueta: string; estilo: EstiloPillPersonalizado } = {
  etiqueta: 'Falta requisito',
  estilo: {
    backgroundColor: '#fef9c3',
    color: '#854d0e',
    borderColor: '#fde047',
  },
}

export function faltaRequisitoKit(
  estado: string,
  requisitos: { pago: boolean; aptoMedico: boolean },
): boolean {
  return (estado === 'Pagada' || estado === 'En_proceso') && (requisitos.pago || requisitos.aptoMedico)
}

export function estadoVisibleKits(estado: EstadoInscripcionBackend, faltaRequisito: boolean) {
  return faltaRequisito ? ESTADO_FALTA_REQUISITO : ESTADO_INSCRIPCION_KITS[estado]
}

// Colores informativos de Distancia: Competitiva destacada en índigo/violeta, Participativa en celeste suave
export const ESTILO_MODALIDAD_DISTANCIA: Record<TipoDistanciaBackend, EstiloPillPersonalizado> = {
  Competitiva: {
    backgroundColor: '#ede9fe',
    color: '#5b21b6',
    borderColor: '#c4b5fd',
  },
  Participativa: {
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    borderColor: '#bae6fd',
  },
}

// Color distintivo (verde agua / teal) para la píldora de Equipo del corredor
export const ESTILO_EQUIPO_PILL: EstiloPillPersonalizado = {
  backgroundColor: '#ccfbf1',
  color: '#115e59',
  borderColor: '#99f6e4',
}

// Colores originales de Pago conservados (Bootstrap success / warning)
export const PAGO_DETALLE: Record<
  'pagado' | 'pendiente',
  { etiqueta: string; variante: 'success' | 'warning' }
> = {
  pagado: { etiqueta: 'Pagado', variante: 'success' },
  pendiente: { etiqueta: 'Pendiente', variante: 'warning' },
}

export type OpcionDistanciaModalidad = {
  valor: string
  etiqueta: string
  kilometraje: number
  tipoDistancia: TipoDistanciaBackend
}

export function obtenerOpcionesDistanciaCarrera(distancias: Distancia[]): OpcionDistanciaModalidad[] {
  const unicas = new Map<string, OpcionDistanciaModalidad>()

  for (const distancia of distancias) {
    const valor = `${distancia.kilometraje}-${distancia.tipoDistancia}`
    if (!unicas.has(valor)) {
      unicas.set(valor, {
        valor,
        etiqueta: `${distancia.kilometraje}K ${distancia.tipoDistancia}`,
        kilometraje: distancia.kilometraje,
        tipoDistancia: distancia.tipoDistancia,
      })
    }
  }

  return [...unicas.values()].sort((a, b) => {
    if (b.kilometraje !== a.kilometraje) return b.kilometraje - a.kilometraje
    return a.tipoDistancia.localeCompare(b.tipoDistancia)
  })
}

export function parsearDistanciaModalidad(
  valor: string,
): { kilometraje: number; tipoDistancia: TipoDistanciaBackend } | null {
  if (!valor) return null

  const [kmTexto, tipo] = valor.split('-')
  const kilometraje = Number(kmTexto)

  if (!Number.isFinite(kilometraje) || (tipo !== 'Competitiva' && tipo !== 'Participativa')) {
    return null
  }

  return { kilometraje, tipoDistancia: tipo }
}

export function formatearFechaNacimientoConEdad(
  fechaIso: string | null,
): { fecha: string; edad: number } | null {
  if (!fechaIso) return null

  const fechaNac = new Date(fechaIso)
  if (Number.isNaN(fechaNac.getTime())) return null

  const fecha = fechaNac.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  })

  const hoy = new Date()
  let edad = hoy.getFullYear() - fechaNac.getUTCFullYear()
  const diferenciaMes = hoy.getMonth() - fechaNac.getUTCMonth()

  if (diferenciaMes < 0 || (diferenciaMes === 0 && hoy.getDate() < fechaNac.getUTCDate())) {
    edad -= 1
  }

  return { fecha, edad }
}

export function formatearFechaCorta(fechaIso: string | null, usarUtc = false): string {
  if (!fechaIso) return 'No disponible'

  const fecha = new Date(fechaIso)
  if (Number.isNaN(fecha.getTime())) return 'No disponible'

  return fecha.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(usarUtc ? { timeZone: 'UTC' } : {}),
  })
}

const RANGOS_CATEGORIA_EDAD: { min: number; max: number; etiqueta: string }[] = [
  { min: 14, max: 17, etiqueta: '14 a 17' },
  { min: 18, max: 24, etiqueta: '18 a 24' },
  { min: 25, max: 29, etiqueta: '25 a 29' },
  { min: 30, max: 34, etiqueta: '30 a 34' },
  { min: 35, max: 39, etiqueta: '35 a 39' },
  { min: 40, max: 44, etiqueta: '40 a 44' },
  { min: 45, max: 49, etiqueta: '45 a 49' },
  { min: 50, max: 54, etiqueta: '50 a 54' },
  { min: 55, max: 59, etiqueta: '55 a 59' },
  { min: 60, max: 64, etiqueta: '60 a 64' },
  { min: 65, max: 69, etiqueta: '65 a 69' },
  { min: 70, max: 74, etiqueta: '70 a 74' },
  { min: 75, max: 79, etiqueta: '75 a 79' },
]

// Calcula la categoría por la edad que el corredor cumple en el año en curso
export function calcularCategoriaEdad(fechaIso: string | null): string {
  if (!fechaIso) return '—'

  const fechaNac = new Date(fechaIso)
  if (Number.isNaN(fechaNac.getTime())) return '—'

  const edadAnioActual = new Date().getFullYear() - fechaNac.getUTCFullYear()

  if (edadAnioActual < 14) return 'Menor de 14'
  if (edadAnioActual >= 80) return '+80'

  const rango = RANGOS_CATEGORIA_EDAD.find(
    ({ min, max }) => edadAnioActual >= min && edadAnioActual <= max,
  )

  return rango ? rango.etiqueta : '—'
}

// Desde 10 km el apto médico es obligatorio (competitiva o participativa); en distancias menores es opcional.
// Misma regla que backend/src/rules/aptoMedico.rules.ts
export const KM_APTO_OBLIGATORIO = 10

export const requiereAptoMedico = (kilometraje: number) => kilometraje >= KM_APTO_OBLIGATORIO