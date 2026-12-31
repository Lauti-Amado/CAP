//frontend/src/hooks/useClasificacion.ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { listarClasificacion } from '../services/clasificacionService'
import type { ClasificacionDTO, FiltrosClasificacion, PaginaClasificacion } from '../types/clasificacionApi'
import { ApiError } from '../services/apiService'
import { useRecargaEnVivo } from './useRecargaEnVivo'
import { TABLAS_CLASIFICACION } from '../utils/tablasEnVivo'

export type FiltrosActivos = Partial<FiltrosClasificacion>

const LIMITE_DEFAULT = 20

export function useClasificacion(carreraId: string | undefined, initialFiltros?: FiltrosActivos) {
  const [filtros, setFiltros] = useState<FiltrosActivos>({
    pagina: 1,
    limite: LIMITE_DEFAULT,
    ...initialFiltros,
  })
  const [datos, setDatos] = useState<ClasificacionDTO[]>([])
  const [total, setTotal] = useState(0)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Usamos una ref para cancelar peticiones desactualizadas
  const abortRef = useRef<AbortController | null>(null)

  // silenciosa: sin ruedita ni mensaje de error, para la recarga en vivo
  const cargar = useCallback(async (filtrosActivos: FiltrosActivos, silenciosa = false) => {
    if (!carreraId) return
    abortRef.current?.abort()
    abortRef.current = new AbortController()

    if (!silenciosa) {
      setCargando(true)
      setError(null)
    }

    try {
      const res: PaginaClasificacion = await listarClasificacion(carreraId, filtrosActivos)
      setDatos(res.datos)
      setTotal(res.total)
      setTotalPaginas(res.totalPaginas)
    } catch (e) {
      if (silenciosa) return
      if (e instanceof ApiError) setError(e.message)
      else setError('Error al cargar clasificaciones.')
    } finally {
      if (!silenciosa) setCargando(false)
    }
  }, [carreraId])

  useEffect(() => {
    void cargar(filtros)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carreraId, JSON.stringify(filtros)])

  useRecargaEnVivo(TABLAS_CLASIFICACION, () => cargar(filtros, true), Boolean(carreraId))

  const cambiarFiltro = useCallback(<K extends keyof FiltrosActivos>(key: K, valor: FiltrosActivos[K]) => {
    setFiltros((prev) => ({ ...prev, [key]: valor, pagina: key === 'pagina' ? (valor as number) : 1 }))
  }, [])

  const cambiarPagina = useCallback((p: number) => {
    setFiltros((prev) => ({ ...prev, pagina: p }))
  }, [])

  return { datos, total, totalPaginas, cargando, error, filtros, cambiarFiltro, cambiarPagina }
}
