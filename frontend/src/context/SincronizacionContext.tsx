//frontend/src/context/SincronizacionContext.tsx
// Una sola conexión de avisos en vivo con el backend (GET /api/sincronizacion/eventos, Server-Sent Events) para todo
// el sistema: el semáforo se actualiza al instante y las pantallas se recargan solas cuando cambian las tablas que
// muestran, ya sea porque bajaron datos de la web o porque los escribió esta notebook (useRecargaEnVivo).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import type { EstadoSincronizacionApi } from '../types/sincronizacion'

const BASE = import.meta.env.VITE_API_URL

// null: no se sabe qué cambió (por ejemplo, se cortó la conexión y se pudieron perder avisos): se recarga todo
export type CambiosLocales = string[] | null
type Suscriptor = (tablas: CambiosLocales) => void

interface SincronizacionContextType {
  estado: EstadoSincronizacionApi | null
  // Lo que informa Windows: sin red, el semáforo pasa a rojo sin esperar a que PowerSync lo note
  enLinea: boolean
  suscribirCambios: (suscriptor: Suscriptor) => () => void
}

const SincronizacionContext = createContext<SincronizacionContextType | null>(null)

export function SincronizacionProvider() {
  const [estado, setEstado] = useState<EstadoSincronizacionApi | null>(null)
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const suscriptores = useRef(new Set<Suscriptor>())

  const avisar = useCallback((tablas: CambiosLocales) => {
    for (const suscriptor of suscriptores.current) suscriptor(tablas)
  }, [])

  useEffect(() => {
    const fuente = new EventSource(`${BASE}/sincronizacion/eventos`, { withCredentials: true })
    let primeraConexion = true

    // Si la conexión se cortó y volvió, se pudieron perder avisos: todas las pantallas abiertas recargan
    fuente.onopen = () => {
      if (!primeraConexion) avisar(null)
      primeraConexion = false
    }
    // Sin conexión con el backend no se puede saber el estado
    fuente.onerror = () => setEstado(null)

    fuente.addEventListener('estado', (evento) => {
      try {
        setEstado(JSON.parse((evento as MessageEvent).data))
      } catch { /* un aviso ilegible se ignora: llega otro con el próximo cambio */ }
    })
    fuente.addEventListener('cambios', (evento) => {
      try {
        const { tablas } = JSON.parse((evento as MessageEvent).data) as { tablas: string[] }
        avisar(tablas.length > 0 ? tablas : null)
      } catch {
        avisar(null)
      }
    })

    return () => fuente.close()
  }, [avisar])

  useEffect(() => {
    const conectada = () => setEnLinea(true)
    const desconectada = () => setEnLinea(false)
    window.addEventListener('online', conectada)
    window.addEventListener('offline', desconectada)
    return () => {
      window.removeEventListener('online', conectada)
      window.removeEventListener('offline', desconectada)
    }
  }, [])

  const suscribirCambios = useCallback((suscriptor: Suscriptor) => {
    suscriptores.current.add(suscriptor)
    return () => { suscriptores.current.delete(suscriptor) }
  }, [])

  const valor = useMemo(() => ({ estado, enLinea, suscribirCambios }), [estado, enLinea, suscribirCambios])

  return (
    <SincronizacionContext.Provider value={valor}>
      <Outlet />
    </SincronizacionContext.Provider>
  )
}

export function useSincronizacion() {
  const contexto = useContext(SincronizacionContext)
  if (!contexto) throw new Error('useSincronizacion debe usarse dentro de <SincronizacionProvider>')
  return contexto
}
