//frontend/src/hooks/useRecargaEnVivo.ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSincronizacion } from '../context/SincronizacionContext'

// Varios avisos seguidos (por ejemplo, la primera bajada completa o una ráfaga de llegadas) se juntan en una sola recarga
const ESPERA_MS = 300

// Vuelve a ejecutar `recargar` cuando cambian, en la base local, las tablas que muestra la pantalla (utils/tablasEnVivo.ts;
// con una lista vacía, ante cualquier cambio).
// `recargar` tiene que ser silenciosa: sin ruedita y sin tocar lo que la persona está escribiendo, así la
// actualización no se nota. Con `activo` en false no hace nada (por ejemplo, mientras se edita un formulario).
export function useRecargaEnVivo(tablas: readonly string[], recargar: () => unknown, activo = true) {
  const { suscribirCambios } = useSincronizacion()
  const recargarRef = useRef(recargar)
  const tablasRef = useRef(tablas)

  useEffect(() => {
    recargarRef.current = recargar
    tablasRef.current = tablas
  })

  useEffect(() => {
    if (!activo) return
    let temporizador: ReturnType<typeof setTimeout> | undefined

    const dejar = suscribirCambios((cambiadas) => {
      const propias = tablasRef.current
      if (cambiadas && propias.length > 0 && !cambiadas.some((tabla) => propias.includes(tabla))) return
      clearTimeout(temporizador)
      temporizador = setTimeout(() => {
        try {
          void Promise.resolve(recargarRef.current()).catch(() => { /* la pantalla ya muestra lo último que cargó */ })
        } catch { /* idem */ }
      }, ESPERA_MS)
    })

    return () => {
      clearTimeout(temporizador)
      dejar()
    }
  }, [activo, suscribirCambios])
}

// Variante para pantallas que cargan en un useEffect: `version` se suma a las dependencias del efecto y, adentro,
// `esRecargaEnVivo()` dice si esta ejecución viene de un aviso (entonces se carga sin ruedita y sin borrar lo que hay).
export function useVersionEnVivo(tablas: readonly string[], activo = true) {
  const [version, setVersion] = useState(0)
  const vista = useRef(0)

  useRecargaEnVivo(tablas, () => setVersion((v) => v + 1), activo)

  const esRecargaEnVivo = useCallback(() => {
    const esRecarga = version !== vista.current
    vista.current = version
    return esRecarga
  }, [version])

  return { version, esRecargaEnVivo }
}
