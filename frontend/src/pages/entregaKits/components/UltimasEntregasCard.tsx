//frontend/src/pages/entregaKits/components/UltimasEntregasCard.tsx
import { Badge, Card, ListGroup, Spinner } from 'react-bootstrap'
import { CircleCheck, Clock } from 'lucide-react'

import type { EntregaRecienteDTO } from '../../../types/entregaKits'

type UltimasEntregasCardProps = {
  entregas: EntregaRecienteDTO[]
  cargando: boolean
  error: string | null
}

function UltimasEntregasCard({ entregas, cargando, error }: UltimasEntregasCardProps) {
  return (
    <section className="mt-4 pt-1" aria-labelledby="ultimas-entregas-titulo">
      <h2
        id="ultimas-entregas-titulo"
        className="fs-6 fw-semibold text-uppercase text-secondary mb-2"
      >
        Últimas entregas
      </h2>

      <Card className="shadow-sm">
        {cargando ? (
          <Card.Body className="text-center py-3">
            <Spinner animation="border" size="sm" variant="success" role="status">
              <span className="visually-hidden">Cargando últimas entregas...</span>
            </Spinner>
          </Card.Body>
        ) : error ? (
          <Card.Body className="py-3">
            <p className="text-danger mb-0">{error}</p>
          </Card.Body>
        ) : entregas.length === 0 ? (
          <Card.Body className="py-3 text-center">
            <p className="text-secondary mb-0">No hay entregas registradas todavía.</p>
          </Card.Body>
        ) : (
          <ListGroup variant="flush">
            {entregas.map((entrega) => (
              <ListGroup.Item
                key={entrega.id}
                className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 px-md-4 py-2"
              >
                <div className="d-flex flex-wrap align-items-center gap-2 gap-md-3">
                  <span className="d-inline-flex p-2 rounded-circle bg-success-subtle text-success flex-shrink-0">
                    <CircleCheck size="1.1em" aria-hidden="true" />
                  </span>

                  <strong className="fs-5  lh-sm">
                    #{entrega.dorsal.numero}
                  </strong>

                  <strong className="fs-5 fw-semibold lh-sm">
                    {entrega.corredor.nombre} {entrega.corredor.apellido}
                  </strong>

                  <Badge
                    pill
                    bg="secondary-subtle"
                    text="secondary-emphasis"
                    className="fw-medium px-2"
                  >
                    {entrega.distancia.kilometraje}K {entrega.distancia.tipoDistancia}
                  </Badge>
                </div>

                <span className="d-inline-flex align-items-center gap-1 text-secondary fw-medium ms-auto">
                  <Clock size="1em" aria-hidden="true" />
                  <span>
                    {new Date(entrega.fechaHoraEntrega).toLocaleTimeString('es-AR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}{' '}
                    hs
                  </span>
                </span>
              </ListGroup.Item>
            ))}
          </ListGroup>
        )}
      </Card>
    </section>
  )
}

export default UltimasEntregasCard
