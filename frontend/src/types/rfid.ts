//frontend/src/types/rfid.ts
// Estado y configuración del lector RFID (GET /api/rfid/estado y /api/rfid/configuracion, docs/rfid/cloudbox.md)

export type UltimaLecturaAntena = {
  epc: string | null
  fecha: string
  rssi: number | null
}

export type SesionCloudbox = {
  estado: 'sinIniciar' | 'iniciada' | 'detenida' | 'error'
  detalle: string | null
  fecha: string | null
}

export type EstadoRfid = {
  configurado: boolean
  host: string | null
  puerto: number
  conexion: 'conectada' | 'desconectada'
  lector: 'desconocido' | 'presente' | 'noEncontrado'
  ultimaPasada: string | null
  antenas: Record<string, UltimaLecturaAntena>
  diferenciaHoraMs: number | null
  ultimoError: string | null
  sinLecturasRecientes: boolean
  minutosSinLecturas: number
  antenasRecientes: string[]
  sesion: SesionCloudbox
}

export type ConfiguracionRfid = {
  cloudbox: { host: string | null; puerto: number }
  codigoLector: number
  lecturasMinimas: number
  bounceSegundos: number
  minutosSinLecturas: number
}