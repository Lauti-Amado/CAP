import type { Discapacidad, Sexo } from '../../types/usuario'

export type PosicionGrandPrix = {
  idGrandPrix: string
  corredor: {
    idUsuario: string
    nombreApellido: string
    dni: string
    genero: Sexo
    discapacidad?: Discapacidad | null
  }
  tipo_clasificacion: 'General' | 'Categoria' | 'Discapacidad'
  criterio: string
  puesto: number
  puntajeTotal: number
}

export type PuntajePuesto = {
  kilometraje: number
  puesto: number
  puntos: number
}

export type ConfiguracionDistanciaPuntaje = {
  kilometraje: number
  cantidadPuestos: number
}

export type DatosGuardarGrandPrix = {
  year: number
  puntajes: PuntajePuesto[]
  configuracionDistancias: ConfiguracionDistanciaPuntaje[]
  distanciasPuntaje: number[]
  puestosPuntaje: number[]
  incluyePorFinalizar: boolean
}

export type GrandPrixCircuit = {
  id: string
  name: string
  year: number
  status?: 'Activo' | 'Finalizado'
  puntajes?: PuntajePuesto[]
  puestosPuntaje?: number[]
  distanciasPuntaje?: number[]
  configuracionDistancias?: ConfiguracionDistanciaPuntaje[]
  incluyePorFinalizar?: boolean
}

export const grandPrixStandings: PosicionGrandPrix[] = [
  {
    idGrandPrix: 'gp-2026',
    corredor: { idUsuario: '1', nombreApellido: 'Martín Ramírez Ocampo', dni: '32.445.192', genero: 'Masculino' },
    tipo_clasificacion: 'General',
    criterio: 'General masculina',
    puesto: 1,
    puntajeTotal: 4250,
  },
  {
    idGrandPrix: 'gp-2026',
    corredor: { idUsuario: '2', nombreApellido: 'Lucía Fernández Ríos', dni: '34.112.890', genero: 'Femenino' },
    tipo_clasificacion: 'General',
    criterio: 'General femenina',
    puesto: 1,
    puntajeTotal: 4120,
  },
  {
    idGrandPrix: 'gp-2026',
    corredor: { idUsuario: '2', nombreApellido: 'Lucía Fernández Ríos', dni: '34.112.890', genero: 'Femenino' },
    tipo_clasificacion: 'Categoria',
    criterio: '18 a 24',
    puesto: 1,
    puntajeTotal: 4120,
  },
  {
    idGrandPrix: 'gp-2026',
    corredor: { idUsuario: '5', nombreApellido: 'Diego Armando Silva', dni: '31.002.449', genero: 'Masculino' },
    tipo_clasificacion: 'Categoria',
    criterio: '25 a 29',
    puesto: 1,
    puntajeTotal: 3300,
  },
  {
    idGrandPrix: 'gp-2026',
    corredor: { idUsuario: '3', nombreApellido: 'Javier Gómez', dni: '29.887.431', genero: 'Masculino', discapacidad: 'Discapacidad_visual' },
    tipo_clasificacion: 'Discapacidad',
    criterio: 'Discapacidad visual',
    puesto: 1,
    puntajeTotal: 3980,
  },
  {
    idGrandPrix: 'gp-2025',
    corredor: { idUsuario: '4', nombreApellido: 'Valeria Torres', dni: '36.554.221', genero: 'Femenino' },
    tipo_clasificacion: 'General',
    criterio: 'General femenina',
    puesto: 1,
    puntajeTotal: 3450,
  },
]

export const initialGrandPrixCircuits: GrandPrixCircuit[] = [
  { id: 'gp-2026', name: 'Grand Prix 2026', year: 2026, status: 'Activo' },
  { id: 'gp-2025', name: 'Grand Prix 2025', year: 2025, status: 'Finalizado' },
]

const claveGrandPrix = 'cap.grandPrix'

export function leerGrandPrix(): GrandPrixCircuit[] {
  try {
    const guardados = localStorage.getItem(claveGrandPrix)
    const circuitos = guardados === null ? null : JSON.parse(guardados)
    return Array.isArray(circuitos) ? circuitos : initialGrandPrixCircuits
  } catch {
    return initialGrandPrixCircuits
  }
}

export function guardarGrandPrix(circuitos: GrandPrixCircuit[]) {
  localStorage.setItem(claveGrandPrix, JSON.stringify(circuitos))
}
