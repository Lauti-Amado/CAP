//frontend/src/utils/clasificacionUtils.ts
import type { ClasificacionDTO } from '../types/clasificacionApi'
import type { ParticipanteClasificacion, EstadoParticipante } from '../types/clasificacion'

export function formatearTiempo(ms: number | null): string {
  if (ms === null || ms === undefined) return '-'
  const totalSeg = Math.floor(ms / 1000)
  const h = Math.floor(totalSeg / 3600)
  const m = Math.floor((totalSeg % 3600) / 60)
  const s = totalSeg % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function estadoApiAParticipante(estado: ClasificacionDTO['estado']): EstadoParticipante {
  if (estado === 'Finalizo') return 'LLEGADO'
  if (estado === 'Pendiente') return 'PENDIENTE'
  return 'PENDIENTE' // No_finalizo, No_largo, Descalificado → Pendiente visualmente
}

export function clasificacionAParticipante(c: ClasificacionDTO): ParticipanteClasificacion {
  const nombre = `${c.corredor.apellido}, ${c.corredor.nombre}`
  const estadoParticipante = estadoApiAParticipante(c.estado)
  const tiempo = c.resultado ? formatearTiempo(c.resultado.tiempoLlegada) : undefined
  const edad = calcularEdad(c.corredor.fechaNacimiento)
  const categoria = obtenerRangoEdad(edad)
  const distancia = c.distancia ? `${c.distancia.kilometraje}K` : '-'

  return {
    id: c.id,
    dorsal: c.dorsal ?? '-',
    atleta: nombre,
    dni: c.corredor.dni,
    categoria,
    sexo: c.corredor.sexo,
    distancia,
    estado: estadoParticipante,
    tiempo,
  }
}
export function calcularEdad(fechaNacimiento: string | Date | null | undefined, enFecha: Date = new Date()): number | null {
  if (!fechaNacimiento) return null
  const nacimiento = fechaNacimiento instanceof Date ? fechaNacimiento : new Date(fechaNacimiento)
  if (Number.isNaN(nacimiento.getTime())) return null

  const edad = enFecha.getUTCFullYear() - nacimiento.getUTCFullYear()
  const todaviaNoCumplio =
    enFecha.getUTCMonth() < nacimiento.getUTCMonth() ||
    (enFecha.getUTCMonth() === nacimiento.getUTCMonth() &&
      enFecha.getUTCDate() < nacimiento.getUTCDate())

  return todaviaNoCumplio ? edad - 1 : edad
}

export function obtenerRangoEdad(edad: number | null): string {
  if (edad === null || edad < 14) return '—'
  if (edad <= 17) return '14 a 17'
  if (edad <= 24) return '18 a 24'

  const inicio = 25 + Math.floor((edad - 25) / 5) * 5
  return `${inicio} a ${inicio + 4}`
}
