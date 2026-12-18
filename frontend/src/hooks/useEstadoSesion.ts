//frontend/src/hooks/useEstadoSesion.ts
import { useEffect, useState } from 'react'

export function useEstadoSesion<T>(clave: string, valorInicial: T) {
  const [valor, setValor] = useState<T>(() => {
    try {
      const guardado = sessionStorage.getItem(clave)
      return guardado === null ? valorInicial : (JSON.parse(guardado) as T)
    } catch {
      return valorInicial
    }
  })

  useEffect(() => {
    try {
      sessionStorage.setItem(clave, JSON.stringify(valor))
    } catch {
      // sessionStorage no disponible: el estado queda solo en memoria
    }
  }, [clave, valor])

  return [valor, setValor] as const
}
