//frontend/src/pages/inscripciones/components/CabeceraDetalleInscripcion.tsx
import { Badge, Button, Card } from 'react-bootstrap'
import { ClipboardList, Undo2 } from 'lucide-react'

import type { EstadoInscripcionBackend } from '../../../types/inscripcion'
import { ESTADO_INSCRIPCION_KITS, crearEstiloBadge, estadoVisibleKits } from '../../../utils/inscripcion'

type CabeceraDetalleInscripcionProps = {
  estado?: string
  faltaRequisito?: boolean
  onVolver: () => void
}

function esEstadoConocido(estado: string): estado is EstadoInscripcionBackend {
  return estado in ESTADO_INSCRIPCION_KITS
}

function CabeceraDetalleInscripcion({ estado, faltaRequisito = false, onVolver }: CabeceraDetalleInscripcionProps) {
  const estadoInfo = estado && esEstadoConocido(estado) ? estadoVisibleKits(estado, faltaRequisito) : null

  return (
    <Card className="mb-3 shadow-sm">
      <Card.Body className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 py-2 px-3">
        <div className="d-flex align-items-center gap-3">
          <span className="d-inline-flex p-2 rounded-3 bg-success-subtle text-success flex-shrink-0">
            <ClipboardList size="1.4em" aria-hidden="true" />
          </span>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <h1 className="h5 fw-bold mb-0">Detalle de inscripción</h1>

            {estadoInfo && (
              <Badge
                pill
                bg=""
                className="fw-semibold px-3 py-1 border"
                style={crearEstiloBadge(estadoInfo.estilo)}
              >
                {estadoInfo.etiqueta}
              </Badge>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline-success"
          className="d-inline-flex align-items-center justify-content-center gap-2 fw-semibold text-nowrap px-3 py-2"
          onClick={onVolver}
        >
          <Undo2 size="1.05em" aria-hidden="true" />
          <span>Volver a inscripciones</span>
        </Button>
      </Card.Body>
    </Card>
  )
}

export default CabeceraDetalleInscripcion
