//frontend/src/pages/entregaKits/components/CabeceraDetalleCorredor.tsx
import { Button, Card } from 'react-bootstrap'
import { PackageCheck, Undo2 } from 'lucide-react'

type CabeceraDetalleCorredorProps = {
  nombreCorredor?: string
  vieneDeInscripciones: boolean
  onVolver: () => void
}

function CabeceraDetalleCorredor({
  nombreCorredor,
  vieneDeInscripciones,
  onVolver,
}: CabeceraDetalleCorredorProps) {
  return (
    <Card className="mb-3 shadow-sm flex-shrink-0">
      <Card.Body className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 py-2 px-3">
        <div className="d-flex align-items-center gap-3">
          <span className="d-inline-flex p-2 rounded-3 bg-success-subtle text-success flex-shrink-0">
            <PackageCheck size="1.4em" aria-hidden="true" />
          </span>

          <div>
            <h1 className="h5 fw-bold mb-0">Entregar kit</h1>
            <p className="text-secondary small mb-0">
              {nombreCorredor
                ? `Asignación de dorsal y entrega de kit para ${nombreCorredor}`
                : 'Asignación de dorsal y entrega de kit al participante'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline-success"
          className="d-inline-flex align-items-center justify-content-center gap-2 fw-semibold text-nowrap px-3 py-2"
          onClick={onVolver}
        >
          <Undo2 size="1.05em" aria-hidden="true" />
          <span>{vieneDeInscripciones ? 'Volver a inscripciones' : 'Volver a buscar corredor'}</span>
        </Button>
      </Card.Body>
    </Card>
  )
}

export default CabeceraDetalleCorredor
