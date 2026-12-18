//frontend/src/pages/certificados/certificateData.ts

export const MAX_BLOQUES = 4
export const FIRMA_ANCHO = 300
export const FIRMA_ALTO = 120
export const FIRMA_MAX_TRAZO = 9500

export type TamanoTexto = 'chico' | 'mediano' | 'grande'
export type ColorTexto = 'primario' | 'secundario' | 'oscuro'

/** Firma dibujada a mano. `trazo` es un path SVG (solo M y L) dentro de una caja de 300x120 */
export type BloqueFirma = {
  id: string
  tipo: 'firma'
  trazo: string
  nombre: string
  cargo: string
}

/** Texto libre del pie del certificado (por ejemplo, la organización). Puede incluir campos como {{carrera}} */
export type BloqueTexto = {
  id: string
  tipo: 'texto'
  texto: string
  fuente: string
  tamano: TamanoTexto
  negrita: boolean
  cursiva: boolean
  color: ColorTexto
}

export type Bloque = BloqueFirma | BloqueTexto

export type CertificateTemplate = {
  id: string
  name: string
  updatedAt: string
  active: boolean
  style: {
    primaryColor: string
    secondaryColor: string
    backgroundColor: string
    fontFamily: string
    rounded: boolean
    shadows: boolean
    watermark: boolean
    watermarkText: string
  }
  blocks: Bloque[]
}

export type DynamicField = {
  id: string
  label: string
  token: string
  /** Dato inventado que se muestra solo en la vista con datos de ejemplo */
  example: string
}

export const dynamicFields: DynamicField[] = [
  { id: 'fullName', label: 'Nombre completo', token: '{{nombre}}', example: 'Juan Pérez' },
  { id: 'raceName', label: 'Carrera', token: '{{carrera}}', example: 'Gran Carrera Aniversario CAVP' },
  { id: 'distance', label: 'Distancia', token: '{{distancia}}', example: '10 km' },
  { id: 'position', label: 'Puesto', token: '{{puesto}}', example: '3°' },
  { id: 'time', label: 'Tiempo', token: '{{tiempo}}', example: '00:41:32' },
]

export const fuentes = [
  { valor: 'Arial, Helvetica, sans-serif', etiqueta: 'Arial (predeterminada)' },
  { valor: 'Georgia, serif', etiqueta: 'Georgia (clásica)' },
  { valor: 'Verdana, sans-serif', etiqueta: 'Verdana' },
  { valor: "'Trebuchet MS', sans-serif", etiqueta: 'Trebuchet' },
  { valor: "'Times New Roman', serif", etiqueta: 'Times New Roman' },
  { valor: "'Brush Script MT', 'Segoe Script', cursive", etiqueta: 'Manuscrita' },
]

export const nuevoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3)

export function nuevaFirma(): BloqueFirma {
  return { id: nuevoId(), tipo: 'firma', trazo: '', nombre: '', cargo: '' }
}

export function nuevoTexto(fuente = fuentes[0].valor): BloqueTexto {
  return { id: nuevoId(), tipo: 'texto', texto: '', fuente, tamano: 'mediano', negrita: true, cursiva: false, color: 'primario' }
}

export function crearPlantillaNueva(): CertificateTemplate {
  return {
    id: '', // vacío = todavía no existe en el backend
    name: '',
    updatedAt: new Date().toISOString(),
    active: false,
    style: {
      primaryColor: '#175f35',
      secondaryColor: '#20bf63',
      backgroundColor: '#ffffff',
      fontFamily: 'Arial, Helvetica, sans-serif',
      rounded: true,
      shadows: true,
      watermark: false,
      watermarkText: 'CAP',
    },
    blocks: [],
  }
}