//frontend/src/hooks/useDetalleCarrera.ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../services/apiService'
import { obtenerDetalleCarrera } from '../services/carreraService'
import type { CarreraDetalle } from '../types/carrera'
import { useRecargaEnVivo } from './useRecargaEnVivo'
import { TABLAS_CARRERAS, TABLAS_CLASIFICACION, TABLAS_INSCRIPCIONES, juntar } from '../utils/tablasEnVivo'

const TABLAS = juntar(TABLAS_CARRERAS, TABLAS_INSCRIPCIONES, TABLAS_CLASIFICACION)

// Con id undefined no consulta nada (por ejemplo, cuando la pantalla no está en modo "carrera finalizada")
export function useDetalleCarrera(id: string | undefined) {
  const [carrera, setCarrera] = useState<CarreraDetalle | null>(null)
  const [cargando, setCargando] = useState(id !== undefined)
  const [error, setError] = useState<string | null>(null)
  const idActual = useRef(id)

  // silenciosa: sin ruedita y sin borrar lo que ya se muestra (recarga en vivo)
  const cargar = useCallback(async (silenciosa: boolean) => {
    if (!id) return
    if (!silenciosa) setCargando(true)
    try {
      const datos = await obtenerDetalleCarrera(id)
      if (idActual.current !== id) return
      setCarrera(datos)
      setError(null)
    } catch (e: unknown) {
      if (idActual.current === id && !silenciosa) setError(e instanceof ApiError ? e.message : 'No se pudo cargar la carrera')
    } finally {
      if (idActual.current === id && !silenciosa) setCargando(false)
    }
  }, [id])

  useEffect(() => {
    idActual.current = id
    void cargar(false)
  }, [id, cargar])

  useRecargaEnVivo(TABLAS, () => cargar(true), Boolean(id))

  return { carrera, cargando, error }
}
