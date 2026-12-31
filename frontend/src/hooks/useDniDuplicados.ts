//frontend/src/hooks/useDniDuplicados.ts
import { useSincronizacion } from '../context/SincronizacionContext'

// Cantidad de DNI con más de una Persona, según el detector del backend. Llega con cada aviso de estado
// (SincronizacionContext). Es un aviso secundario: si todavía no llegó ninguno, es 0 y no se muestra nada.
export function useDniDuplicados() {
  const { estado } = useSincronizacion()
  return estado?.dniDuplicados ?? 0
}
