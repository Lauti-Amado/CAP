//frontend/src/hooks/useEstadoSincronizacion.ts
import { useSincronizacion } from '../context/SincronizacionContext'
import type { EstadoSincronizacion, EstadoSincronizacionApi } from '../types/sincronizacion'

// Semáforo del backend (gris, verde, amarillo, rojo) -> estados que muestra la interfaz
const ESTADO_POR_COLOR: Record<EstadoSincronizacionApi['color'], EstadoSincronizacion> = {
  verde: 'conectado',
  amarillo: 'sincronizando',
  rojo: 'sin-conexion',
  gris: 'no-disponible',
}

function formatearUltimaSincronizacion(iso: string | null): string | null {
  if (!iso) return null
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return null
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(fecha)
}

// Estado real de la sincronización, al instante: lo avisa el backend en cada cambio (SincronizacionContext).
// Si Windows informa que no hay red, se muestra sin conexión aunque PowerSync todavía no lo haya notado.
// Si el backend no responde, se muestra como no disponible.
export function useEstadoSincronizacion() {
  const { estado: datos, enLinea } = useSincronizacion()

  let estado: EstadoSincronizacion = datos ? ESTADO_POR_COLOR[datos.color] : 'no-disponible'
  if (datos?.habilitada && datos.haySesion && !enLinea) estado = 'sin-conexion'

  return {
    estado,
    ultimaVez: formatearUltimaSincronizacion(datos?.ultimaSincronizacion ?? null),
  }
}
