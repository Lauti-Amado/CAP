//frontend/src/utils/carreraSeccion.ts
// Qué carrera corresponde a cada sección del Clasificador (ver docs/decisiones/09-carrera-por-seccion.md):
//  - Entrega de kits: la que está en Entrega_kits. No se elige.
//  - Clasificaciones: la que está en curso o, si no hay, la que está en Entrega_kits. No se elige: cuando la
//    carrera pasa de Entrega_kits a En_curso sigue siendo la misma.
//  - Resultados: solo carreras Finalizadas (con resultados). Por defecto la última; se puede cambiar entre ellas.
import type { Carrera } from '../types/carrera'
import type { SeccionClasificador } from '../context/SeleccionarCarreraContext'
import { slugCarrera } from './carrera'

const timestamp = (carrera: Carrera) => new Date(carrera.fechaHoraCarrera).getTime()

// Secciones en las que la carrera la decide el sistema y la persona no puede elegirla
export const SECCIONES_AUTOMATICAS: readonly SeccionClasificador[] = ['entrega-kits', 'clasificaciones']

export const esSeccionAutomatica = (seccion: SeccionClasificador) => SECCIONES_AUTOMATICAS.includes(seccion)

// Las formas en que puede venir la carrera en la URL (con y sin año)
export function slugsDeCarrera(carrera: Carrera): string[] {
  const anio = new Date(carrera.fechaHoraCarrera).getFullYear().toString()
  return [slugCarrera(`${carrera.nombre} ${anio}`).toLowerCase(), slugCarrera(carrera.nombre).toLowerCase()]
}

// El slug con el que se navega a la carrera
export const slugDeNavegacion = (carrera: Carrera) =>
  slugCarrera(`${carrera.nombre} ${new Date(carrera.fechaHoraCarrera).getFullYear().toString()}`)

export function carreraPorSlug(carreras: Carrera[], slug: string | undefined): Carrera | null {
  if (!slug) return null
  const buscado = decodeURIComponent(slug).toLowerCase()
  return carreras.find((c) => slugsDeCarrera(c).includes(buscado)) ?? null
}

// Si hubiera más de una en la misma etapa se toma la que largue antes
const masProximaPrimero = (a: Carrera, b: Carrera) => timestamp(a) - timestamp(b)

export function carreraEnEntregaKits(carreras: Carrera[]): Carrera | null {
  return carreras.filter((c) => c.estado === 'Entrega_kits').sort(masProximaPrimero)[0] ?? null
}

export function carreraParaClasificar(carreras: Carrera[]): Carrera | null {
  // El backend admite una sola carrera En_curso a la vez
  return carreras.find((c) => c.estado === 'En_curso') ?? carreraEnEntregaKits(carreras)
}

// Carreras con resultados listos para ver: las finalizadas, la más reciente primero
export function carrerasConResultados(carreras: Carrera[]): Carrera[] {
  return carreras.filter((c) => c.estado === 'Finalizada').sort((a, b) => timestamp(b) - timestamp(a))
}

export function carreraAutomaticaDeSeccion(seccion: SeccionClasificador, carreras: Carrera[]): Carrera | null {
  switch (seccion) {
    case 'entrega-kits':
      return carreraEnEntregaKits(carreras)
    case 'clasificaciones':
      return carreraParaClasificar(carreras)
    case 'resultados':
      return carrerasConResultados(carreras)[0] ?? null
  }
}

// ¿Esta carrera se puede usar hoy en esa sección?
export function carreraPermitidaEnSeccion(seccion: SeccionClasificador, carrera: Carrera, carreras: Carrera[]): boolean {
  if (seccion === 'resultados') return carrera.estado === 'Finalizada'
  return carreraAutomaticaDeSeccion(seccion, carreras)?.id === carrera.id
}

export const MENSAJE_SIN_CARRERA: Record<SeccionClasificador, { titulo: string; detalle: string }> = {
  'entrega-kits': {
    titulo: 'No hay una carrera en entrega de kits',
    detalle: 'Esta sección trabaja con la carrera que está en la etapa de entrega de kits. Cuando haya una, va a aparecer acá.',
  },
  clasificaciones: {
    titulo: 'No hay una carrera para clasificar',
    detalle: 'Esta sección trabaja con la carrera que está en entrega de kits o en curso. Cuando haya una, va a aparecer acá.',
  },
  resultados: {
    titulo: 'Todavía no hay resultados para ver',
    detalle: 'Los resultados están disponibles cuando una carrera finaliza.',
  },
}