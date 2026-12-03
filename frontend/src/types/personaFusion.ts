//frontend/src/types/personaFusion.ts
export type DniDuplicado = { dni: string; cantidad: number }

export type CompraResumen = {
  id: string
  estado: string
  metodoPago: 'Pago_presencial' | 'Pago_virtual'
  productos: { varianteId: string; cantidad: number }[]
}

export type InscripcionResumen = {
  id: string
  idCarrera: string
  estado: string
  tieneEntregaKit: boolean
  tieneClasificacion: boolean
  tieneCertificado: boolean
  compra: CompraResumen | null
}

export type CorredorResumen = {
  id: string
  afiliacionId: string | null
  aptosMedicosIds: string[]
  inscripciones: InscripcionResumen[]
}

export type PersonaResumen = {
  id: string
  usuarioId: string | null
  corredor: CorredorResumen | null
  contactoDeCorredoresIds: string[]
}

export type PersonaDuplicada = {
  id: string
  nombre: string
  apellido: string
  telefono: string
  fechaHoraCreacion: string
  resumen: PersonaResumen
}

export type MotivoConflicto =
  | 'AMBAS_TIENEN_USUARIO'
  | 'AMBOS_SON_SOCIOS'
  | 'INSCRIPCION_REPETIDA_EN_CARRERA'
  | 'INSCRIPCION_DESCARTADA_CON_DATOS'
  | 'CONTACTO_DE_EMERGENCIA_PROPIO'

export type ConflictoFusion = {
  tipo: 'conflicto'
  motivo: MotivoConflicto
  detalle: Record<string, string>
}

export type VistaPreviaFusion = {
  dni: string
  personas: string[]
  canonica: PersonaDuplicada
  duplicada: PersonaDuplicada
  carreras: { id: string; nombre: string }[]
  conflictos: ConflictoFusion[]
}

// Qué inscripción se conserva en cada carrera repetida (clave: id de la carrera)
export type ResolucionesInscripcion = Record<string, 'canonica' | 'duplicada'>

export type DatosFusion = {
  canonicaId?: string
  duplicadaId?: string
  resoluciones: ResolucionesInscripcion
}