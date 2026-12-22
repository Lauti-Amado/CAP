//frontend/src/components/ventana/BarraVentana.tsx
import type { CSSProperties } from 'react'
import { ALTO_BARRA_VENTANA, COLOR_BARRA_VENTANA, esAppDeEscritorio } from '../../utils/escritorio'

//Reemplaza la barra de título de Windows en la app de escritorio: desde acá se arrastra la ventana
//(y con doble clic se maximiza). Minimizar, maximizar y cerrar los dibuja Electron encima, del mismo verde.
const estilo = {
  height: ALTO_BARRA_VENTANA,
  backgroundColor: COLOR_BARRA_VENTANA,
  WebkitAppRegion: 'drag',
} as CSSProperties

export default function BarraVentana() {
  if (!esAppDeEscritorio) return null
  return <div className="flex-shrink-0 w-100" style={estilo} aria-hidden="true" />
}