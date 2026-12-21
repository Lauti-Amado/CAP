//frontend/src/hooks/useFilasVisibles.ts
import { useEffect, type RefObject } from 'react'

const ALTO_FILA_ESTIMADO = 53
const ESPERA_MS = 150

/**
 * Calcula cuántas filas de la tabla entran en el alto del contenedor, para paginar sin scroll.
 * El contenedor ocupa el alto disponible y adentro va la tarjeta, que mide solo lo que ocupan sus filas.
 * Descuenta lo que no son filas (encabezado y pie) y usa la fila más alta ya dibujada; sin filas, un alto estimado.
 * Avisa solo cuando cambia la cantidad, y espera a que se termine de cambiar el tamaño de la ventana.
 * `onCambiar` tiene que ser estable (useCallback). `filasDibujadas` vuelve a medir cuando aparecen las filas reales.
 */

export function useFilasVisibles(
  contenedor: RefObject<HTMLElement | null>,
  onCambiar: (filas: number) => void,
  filasDibujadas: number,
) {
  useEffect(() => {
    const el = contenedor.current
    if (!el) return

    let ultima = 0
    let espera: number | undefined

    const medir = () => {
      const tarjeta = el.firstElementChild as HTMLElement | null
      const cuerpo = el.querySelector('tbody')
      const fijo = tarjeta && cuerpo ? tarjeta.offsetHeight - cuerpo.offsetHeight : 0
      const filas = Array.from(el.querySelectorAll<HTMLElement>('tbody tr[data-fila]'))
      const altoFila = filas.length > 0 ? Math.max(...filas.map((f) => f.offsetHeight)) : ALTO_FILA_ESTIMADO
      const cantidad = Math.max(1, Math.floor((el.clientHeight - fijo) / altoFila))
      if (cantidad !== ultima) {
        ultima = cantidad
        onCambiar(cantidad)
      }
    }

    medir()
    const observador = new ResizeObserver(() => {
      window.clearTimeout(espera)
      espera = window.setTimeout(medir, ESPERA_MS)
    })
    observador.observe(el)

    return () => {
      window.clearTimeout(espera)
      observador.disconnect()
    }
  }, [contenedor, onCambiar, filasDibujadas])
}