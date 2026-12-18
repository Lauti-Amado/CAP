//frontend/src/components/certificados/FirmaPad.tsx
import { useRef, useState, type PointerEvent } from 'react'
import { Button } from 'react-bootstrap'
import { Eraser, Undo2 } from 'lucide-react'
import { FIRMA_ALTO, FIRMA_ANCHO, FIRMA_MAX_TRAZO } from '../../pages/certificados/certificateData'

type Props = { trazo: string; onChange: (trazo: string) => void }
type Punto = [number, number]

const aPath = (puntos: Punto[]) => {
  const [primero, ...resto] = puntos
  if (!primero) return ''
  // Un toque sin arrastrar se dibuja como un punto (línea de largo cero)
  return `M ${primero[0]} ${primero[1]} ` + (resto.length ? resto.map(([x, y]) => `L ${x} ${y}`).join(' ') : `L ${primero[0]} ${primero[1]}`)
}

// El trazo completo es un path de segmentos "M x y L x y ...", uno por cada vez que se apoya el lápiz
const sinUltimoTrazo = (trazo: string) => {
  const i = trazo.lastIndexOf('M')
  return i <= 0 ? '' : trazo.slice(0, i).trim()
}

/** Recuadro para dibujar la firma con mouse, lápiz o dedo */
export default function FirmaPad({ trazo, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [actual, setActual] = useState<Punto[] | null>(null)

  const punto = (e: PointerEvent<SVGSVGElement>): Punto => {
    const caja = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - caja.left) / caja.width) * FIRMA_ANCHO
    const y = ((e.clientY - caja.top) / caja.height) * FIRMA_ALTO
    return [Math.round(Math.min(FIRMA_ANCHO, Math.max(0, x))), Math.round(Math.min(FIRMA_ALTO, Math.max(0, y)))]
  }

  const empezar = (e: PointerEvent<SVGSVGElement>) => {
    if (trazo.length >= FIRMA_MAX_TRAZO) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setActual([punto(e)])
  }

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    if (!actual) return
    const nuevo = punto(e)
    const ultimo = actual[actual.length - 1]!
    // Se descartan puntos casi iguales para que el trazo ocupe poco
    if (Math.abs(nuevo[0] - ultimo[0]) + Math.abs(nuevo[1] - ultimo[1]) < 3) return
    if (trazo.length + aPath([...actual, nuevo]).length >= FIRMA_MAX_TRAZO) return
    setActual([...actual, nuevo])
  }

  const terminar = () => {
    if (!actual) return
    onChange(trazo ? `${trazo} ${aPath(actual)}` : aPath(actual))
    setActual(null)
  }

  const completo = actual ? (trazo ? `${trazo} ` : '') + aPath(actual) : trazo
  const llena = trazo.length >= FIRMA_MAX_TRAZO

  return (
    <div>
      <svg
        ref={svg}
        viewBox={`0 0 ${FIRMA_ANCHO} ${FIRMA_ALTO}`}
        role="img"
        aria-label="Recuadro para dibujar la firma"
        className="w-100 border rounded bg-white"
        style={{ touchAction: 'none', cursor: 'crosshair', aspectRatio: `${FIRMA_ANCHO} / ${FIRMA_ALTO}`, display: 'block' }}
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
      >
        <line x1="16" y1={FIRMA_ALTO - 26} x2={FIRMA_ANCHO - 16} y2={FIRMA_ALTO - 26} stroke="#adb5bd" strokeDasharray="4 4" />
        {!completo && (
          <text x={FIRMA_ANCHO / 2} y={FIRMA_ALTO / 2} textAnchor="middle" fill="#adb5bd" fontSize="14">
            Dibujá la firma acá
          </text>
        )}
        {completo && <path d={completo} fill="none" stroke="#1f2937" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <div className="d-flex align-items-center gap-2 mt-2">
        <Button variant="outline-success" disabled={!trazo} onClick={() => onChange(sinUltimoTrazo(trazo))}>
          <Undo2 size={16} className="me-1" aria-hidden="true" /> Deshacer
        </Button>
        <Button variant="outline-danger" disabled={!trazo} onClick={() => onChange('')}>
          <Eraser size={16} className="me-1" aria-hidden="true" /> Borrar todo
        </Button>
        {llena && <small className="text-warning-emphasis">Llegaste al límite del trazo.</small>}
      </div>
    </div>
  )
}