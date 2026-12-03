//frontend/src/hooks/useDniDuplicados.ts
import { useEffect, useState } from 'react'
import { obtenerEstadoSincronizacion } from '../services/sincronizacionService'

const INTERVALO_MS = 60_000

// Cantidad de DNI con más de una Persona, según el detector del backend.
// Es un aviso secundario: ante un error se deja el último valor (o 0 si nunca cargó) y no se muestra nada.
export function useDniDuplicados() {
  const [cantidad, setCantidad] = useState(0)

  useEffect(() => {
    let activo = true

    const cargar = () =>
      obtenerEstadoSincronizacion()
        .then((estado) => { if (activo) setCantidad(estado.dniDuplicados ?? 0) })
        .catch(() => { /* aviso secundario: no se interrumpe la pantalla */ })

    void cargar()
    const intervalo = setInterval(() => void cargar(), INTERVALO_MS)

    return () => {
      activo = false
      clearInterval(intervalo)
    }
  }, [])

  return cantidad
}