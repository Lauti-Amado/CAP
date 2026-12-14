//frontend/src/pages/inscripciones/components/FiltrosInscripcionesCard.tsx
import { Card, Col, Form, InputGroup, Row } from 'react-bootstrap'
import { Search } from 'lucide-react'

import type { FiltrosInscripcionesForm } from '../../../schemas/inscripcionFiltrosSchema'
import type { OpcionDistanciaModalidad } from '../../../utils/inscripcion'

type FiltrosInscripcionesCardProps = {
  valores: FiltrosInscripcionesForm
  opcionesDistancia: OpcionDistanciaModalidad[]
  errorDni?: string
  onCambiar: <K extends keyof FiltrosInscripcionesForm>(
    campo: K,
    valor: FiltrosInscripcionesForm[K],
  ) => void
}

function FiltrosInscripcionesCard({
  valores,
  opcionesDistancia,
  errorDni,
  onCambiar,
}: FiltrosInscripcionesCardProps) {
  return (
    <Card className="shadow-sm mb-3 flex-shrink-0">
      <Card.Body className="py-2 px-3">
        <Form onSubmit={(event) => event.preventDefault()} noValidate>
          <Row className="g-2 align-items-start">
            <Col xs={12} sm={6} lg={3}>
              <InputGroup hasValidation>
                <InputGroup.Text className="bg-white text-secondary">
                  <Search size="1.05em" aria-hidden="true" />
                </InputGroup.Text>

                <Form.Control
                  type="text"
                  inputMode="numeric"
                  placeholder="Buscar por DNI"
                  aria-label="Buscar por DNI"
                  value={valores.dni}
                  isInvalid={Boolean(errorDni)}
                  onChange={(event) => onCambiar('dni', event.target.value)}
                />

                <Form.Control.Feedback type="invalid">{errorDni}</Form.Control.Feedback>
              </InputGroup>
            </Col>

            <Col xs={12} sm={6} lg={3}>
              <Form.Select
                aria-label="Filtrar por distancia y modalidad"
                value={valores.distanciaModalidad}
                onChange={(event) => onCambiar('distanciaModalidad', event.target.value)}
              >
                <option value="">Todas las distancias</option>
                {opcionesDistancia.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </Form.Select>
            </Col>

            <Col xs={12} sm={6} lg={3}>
              <Form.Select
                aria-label="Filtrar por pago"
                value={valores.pago}
                onChange={(event) =>
                  onCambiar('pago', event.target.value as FiltrosInscripcionesForm['pago'])
                }
              >
                <option value="">Todos los pagos</option>
                <option value="true">Pagado</option>
                <option value="false">Pendiente</option>
              </Form.Select>
            </Col>

            <Col xs={12} sm={6} lg={3}>
              <Form.Select
                aria-label="Filtrar por estado"
                value={valores.estado}
                onChange={(event) =>
                  onCambiar('estado', event.target.value as FiltrosInscripcionesForm['estado'])
                }
              >
                <option value="">Todos los estados</option>
                <option value="Pagada">Para entrega</option>
                <option value="Confirmada">Kit entregado</option>
              </Form.Select>
            </Col>
          </Row>
        </Form>
      </Card.Body>
    </Card>
  )
}

export default FiltrosInscripcionesCard
