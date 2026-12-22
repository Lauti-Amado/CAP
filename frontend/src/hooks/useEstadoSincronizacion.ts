//frontend/src/hooks/useEstadoSincronizacion.ts
import { useEffect, useState } from 'react'
import { obtenerEstadoSincronizacion } from '../services/sincronizacionService'
import type { EstadoSincronizacion, EstadoSincronizacionApi } from '../types/sincronizacion'

const INTERVALO_MS = 15_000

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

// Estado real de la sincronización (GET /api/sincronizacion/estado), actualizado cada 15 segundos mientras el
// componente está montado. Si el backend no responde se muestra como no disponible.
export function useEstadoSincronizacion() {
  const [datos, setDatos] = useState<EstadoSincronizacionApi | null>(null)

  useEffect(() => {
    let activo = true

    const cargar = () =>
      obtenerEstadoSincronizacion()
        .then((estado) => { if (activo) setDatos(estado) })
        .catch(() => { if (activo) setDatos(null) })

    void cargar()
    const intervalo = setInterval(() => void cargar(), INTERVALO_MS)

    return () => {
      activo = false
      clearInterval(intervalo)
    }
  }, [])

  return {
    estado: datos ? ESTADO_POR_COLOR[datos.color] : ('no-disponible' as EstadoSincronizacion),
    ultimaVez: formatearUltimaSincronizacion(datos?.ultimaSincronizacion ?? null),
  }
}