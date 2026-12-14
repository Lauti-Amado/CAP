//frontend/src/utils/carrera.ts
import type { Distancia, EstadoCarrera } from '../types/carrera'

// "Maratón Villera" -> "maratón-villera" (así se arma la URL de la carrera seleccionada)
export function slugCarrera(nombre: string): string {
  return nombre.toLowerCase().replace(/ /g, '-')
}

export type VarianteEstadoCarrera = 'success' | 'secondary' | 'danger'

export const ESTADO_CARRERA_DETALLE: Record<
  EstadoCarrera,
  { etiqueta: string; variante: VarianteEstadoCarrera }
> = {
  Creada: { etiqueta: 'Creada', variante: 'secondary' },
  Publicada: { etiqueta: 'Publicada', variante: 'success' },
  Activa: { etiqueta: 'Activa', variante: 'success' },
  Entrega_kits: { etiqueta: 'Entrega de kits', variante: 'success' },
  En_curso: { etiqueta: 'En curso', variante: 'success' },
  Finalizada: { etiqueta: 'Finalizada', variante: 'secondary' },
  Cancelada: { etiqueta: 'Cancelada', variante: 'danger' },
}

export function formatearDistanciasCarrera(distancias: Distancia[]): string {
  const distanciasUnicas = [
    ...new Map(
      distancias.map((distancia) => [
        `${distancia.kilometraje}-${distancia.tipoDistancia}`,
        distancia,
      ]),
    ).values(),
  ]

  if (distanciasUnicas.length === 0) {
    return 'Sin distancias configuradas'
  }

  return distanciasUnicas
    .map((distancia) => `${distancia.kilometraje}K ${distancia.tipoDistancia}`)
    .join(' · ')
}