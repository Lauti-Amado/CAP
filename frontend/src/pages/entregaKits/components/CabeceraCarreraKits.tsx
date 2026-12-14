//frontend/src/pages/entregaKits/components/CabeceraCarreraKits.tsx
import { Badge, Button, Card } from 'react-bootstrap'
import { Medal } from 'lucide-react'

import type { Carrera } from '../../../types/carrera'
import { ESTADO_CARRERA_DETALLE, formatearDistanciasCarrera } from '../../../utils/carrera'

type CabeceraCarreraKitsProps = {
  carrera: Carrera | null
  onVerInscripciones: () => void
}

function CabeceraCarreraKits({ carrera, onVerInscripciones }: CabeceraCarreraKitsProps) {
  const estadoInfo = carrera ? ESTADO_CARRERA_DETALLE[carrera.estado] : null

  return (
    <Card className="mb-2 mb-md-3 shadow-sm">
      <Card.Body className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 py-2 px-3">
        <div className="d-flex align-items-center gap-3">
          <span className="d-inline-flex p-2 rounded-3 bg-success-subtle text-success flex-shrink-0">
            <Medal size="1.4em" aria-hidden="true" />
          </span>

          {carrera && estadoInfo && (
            <div>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <h2 className="h5 fw-bold mb-0">{carrera.nombre}</h2>

                <Badge
                  pill
                  bg={`${estadoInfo.variante}-subtle`}
                  text={`${estadoInfo.variante}-emphasis`}
                  className="fw-semibold px-2 py-1"
                >
                  ● {estadoInfo.etiqueta}
                </Badge>
              </div>

              <p className="text-secondary mb-0">
                {formatearDistanciasCarrera(carrera.distancias)}
              </p>
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="success"
          className="fw-semibold text-nowrap px-3 py-2"
          onClick={onVerInscripciones}
        >
          Ingresar a lista de inscripciones
        </Button>
      </Card.Body>
    </Card>
  )
}

export default CabeceraCarreraKits
