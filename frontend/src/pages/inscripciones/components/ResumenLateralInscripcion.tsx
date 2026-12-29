//frontend/src/pages/inscripciones/components/ResumenLateralInscripcion.tsx
import type { ReactNode } from 'react'
import { Alert, Badge, Button, Card, Col, Form, ListGroup, Row, Spinner } from 'react-bootstrap'
import { CreditCard, PackageCheck, Shirt, Stethoscope } from 'lucide-react'

import type { InscripcionDetalleDTO } from '../../../types/inscripcion'
import {
  ESTADO_FALTA_REQUISITO,
  ESTADO_INSCRIPCION_KITS,
  PAGO_DETALLE,
  crearEstiloBadge,
  formatearFechaCorta,
  requiereAptoMedico,
} from '../../../utils/inscripcion'

type ResumenLateralInscripcionProps = {
  estadoInscripcion: string
  distanciaKilometraje: number
  pago: InscripcionDetalleDTO['pago']
  entrega: InscripcionDetalleDTO['entrega']
  aptoMedico: InscripcionDetalleDTO['aptoMedico']
  fechaVencimiento: string
  cargandoApto: boolean
  mensajeApto: string | null
  errorApto: string | null
  onFechaVencimientoChange: (valor: string) => void
  onRegistrarApto: () => void
  puedeRegistrarPago: boolean
  errorPago: string | null
  onRegistrarPago: () => void
}

function formatearImporte(importe: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  }).format(importe)
}

function formatearTexto(texto: string): string {
  return texto.replaceAll('_', ' ')
}

function EncabezadoSeccion({ icono, titulo }: { icono: ReactNode; titulo: ReactNode }) {
  return (
    <Card.Header className="bg-body-tertiary py-2 px-3">
      <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
        <span className="d-inline-flex rounded-circle bg-success-subtle text-success p-2 flex-shrink-0">
          {icono}
        </span>
        <span className="d-flex flex-wrap align-items-center gap-1">{titulo}</span>
      </h2>
    </Card.Header>
  )
}

function ResumenLateralInscripcion({
  estadoInscripcion,
  distanciaKilometraje,
  pago,
  entrega,
  aptoMedico,
  fechaVencimiento,
  cargandoApto,
  mensajeApto,
  errorApto,
  onFechaVencimientoChange,
  onRegistrarApto,
  puedeRegistrarPago,
  errorPago,
  onRegistrarPago,
}: ResumenLateralInscripcionProps) {
  const pagoInfo = pago.pagado ? PAGO_DETALLE.pagado : PAGO_DETALLE.pendiente

  const faltaRequisito = !pago.pagado || (aptoMedico.requerido && !aptoMedico.vigente)

  const estadoEntregaInfo = entrega
    ? ESTADO_INSCRIPCION_KITS.Confirmada
    : estadoInscripcion === 'Anulada'
      ? ESTADO_INSCRIPCION_KITS.Anulada
      : faltaRequisito
        ? ESTADO_FALTA_REQUISITO
        : ESTADO_INSCRIPCION_KITS.Pagada

  const aptoRequeridoPorDistancia = requiereAptoMedico(distanciaKilometraje)
  
  const aptoBadge = !aptoRequeridoPorDistancia
    ? { texto: 'No requerido', variante: 'secondary' as const }
    : aptoMedico.vigente
      ? { texto: 'Vigente', variante: 'success' as const }
      : { texto: 'No vigente', variante: 'danger' as const }

  return (
    <div className="d-flex flex-column gap-3">
      {/* TARJETA PAGO */}
      <Card className="shadow-sm">
        <EncabezadoSeccion
          icono={<CreditCard size="1.05em" aria-hidden="true" />}
          titulo="Pago"
        />

        <Card.Body className="py-2 px-3">
          <ListGroup variant="flush">
            <ListGroup.Item className="d-flex justify-content-between align-items-center px-0 py-2">
              <span className="small text-secondary">Estado</span>
              <Badge
                pill
                bg={`${pagoInfo.variante}-subtle`}
                text={`${pagoInfo.variante}-emphasis`}
                className={`fw-semibold px-3 py-1 border border-${pagoInfo.variante}-subtle`}
              >
                {pagoInfo.etiqueta}
              </Badge>
            </ListGroup.Item>

            <ListGroup.Item className="d-flex justify-content-between align-items-center px-0 py-2">
              <span className="small text-secondary">Método</span>
              <strong className="small">{formatearTexto(pago.metodo)}</strong>
            </ListGroup.Item>

            <ListGroup.Item className="d-flex justify-content-between align-items-center px-0 py-2">
              <span className="fw-semibold">Total</span>
              <strong className="fs-5 text-success">{formatearImporte(pago.total)}</strong>
            </ListGroup.Item>
          </ListGroup>

          <small className="d-block text-secondary text-uppercase mt-2 mb-1">
            Adicionales adquiridos
          </small>

          {pago.productos.length > 0 ? (
            <ListGroup variant="flush">
              {pago.productos.map((producto, index) => (
                <ListGroup.Item
                  key={`${producto.nombre}-${producto.variante}-${index}`}
                  className="d-flex align-items-center justify-content-between px-0 py-1 small"
                >
                  <span className="d-flex align-items-center gap-2">
                    <Shirt size="1.05em" aria-hidden="true" />
                    <span>
                      {producto.nombre} ({producto.variante})
                    </span>
                  </span>
                  <strong>x{producto.cantidad}</strong>
                </ListGroup.Item>
              ))}
            </ListGroup>
          ) : (
            <p className="small text-secondary mb-1">No adquirió productos adicionales.</p>
          )}

          {puedeRegistrarPago && (
            <Button
              type="button"
              variant="success"
              size="sm"
              className="w-100 mt-3 fw-semibold"
              onClick={onRegistrarPago}
            >
              Pago realizado
            </Button>
          )}

          {errorPago && (
            <Alert variant="danger" className="py-2 px-3 mt-2 mb-0 small">
              {errorPago}
            </Alert>
          )}
        </Card.Body>
      </Card>

      {/* TARJETA ENTREGA DE KIT */}
      <Card className="shadow-sm">
        <EncabezadoSeccion
          icono={<PackageCheck size="1.05em" aria-hidden="true" />}
          titulo="Entrega de kit"
        />

        <Card.Body className="py-3 px-3">
          <div className="d-flex justify-content-between align-items-center">
            <span className="small text-secondary">Estado</span>
            <Badge
              pill
              bg=""
              className="fw-semibold px-3 py-1 border"
              style={crearEstiloBadge(estadoEntregaInfo.estilo)}
            >
              {estadoEntregaInfo.etiqueta}
            </Badge>
          </div>

          {entrega && (
            <Row xs={2} className="g-2 mt-2">
              <Col>
                <div className="bg-body-tertiary border rounded p-2 text-center h-100">
                  <small className="d-block text-secondary">Dorsal</small>
                  <strong>#{entrega.dorsal.numero}</strong>
                </div>
              </Col>

              <Col>
                <div className="bg-body-tertiary border rounded p-2 text-center h-100">
                  <small className="d-block text-secondary">Entregado</small>
                  <strong>{formatearFechaCorta(entrega.fechaHoraEntrega)}</strong>
                </div>
              </Col>
            </Row>
          )}
        </Card.Body>
      </Card>

      {/* TARJETA APTO MÉDICO */}
      <Card className="shadow-sm">
        <EncabezadoSeccion
          icono={<Stethoscope size="1.05em" aria-hidden="true" />}
          titulo={
            <>
              <span>Apto médico</span>
              <span className="fw-normal text-secondary">
                ({aptoRequeridoPorDistancia ? 'Requerido' : 'No requerido'})
              </span>
            </>
          }
        />

        <Card.Body className="py-3 px-3">
          <div className="d-flex justify-content-between align-items-center">
            <span className="small text-secondary">Estado</span>
            <Badge
              pill
              bg={`${aptoBadge.variante}-subtle`}
              text={`${aptoBadge.variante}-emphasis`}
              className={`fw-semibold px-3 py-1 border border-${aptoBadge.variante}-subtle`}
            >
              {aptoBadge.texto}
            </Badge>
          </div>

          {aptoRequeridoPorDistancia && aptoMedico.fechaVencimiento && (
            <div className="d-flex justify-content-between align-items-center mt-2 pt-2 border-top small">
              <span className="text-secondary">Vencimiento</span>
              <strong>{formatearFechaCorta(aptoMedico.fechaVencimiento, true)}</strong>
            </div>
          )}

          {aptoRequeridoPorDistancia && aptoMedico.requerido && !aptoMedico.vigente && (
            <div className="mt-3 pt-2 border-top">
              <Form.Group controlId="fecha-vencimiento-apto">
                <Form.Label className="small fw-semibold mb-1">
                  Fecha de vencimiento del nuevo apto
                </Form.Label>

                <Form.Control
                  type="date"
                  size="sm"
                  value={fechaVencimiento}
                  onChange={(event) => onFechaVencimientoChange(event.target.value)}
                  disabled={cargandoApto}
                />
              </Form.Group>

              <Button
                type="button"
                variant="success"
                size="sm"
                className="w-100 mt-2 fw-semibold"
                disabled={!fechaVencimiento || cargandoApto}
                onClick={onRegistrarApto}
              >
                {cargandoApto ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  'Registrar apto médico'
                )}
              </Button>
            </div>
          )}

          {mensajeApto && (
            <Alert variant="success" className="py-2 px-3 mt-2 mb-0 small">
              {mensajeApto}
            </Alert>
          )}

          {errorApto && (
            <Alert variant="danger" className="py-2 px-3 mt-2 mb-0 small">
              {errorApto}
            </Alert>
          )}
        </Card.Body>
      </Card>
    </div>
  )
}

export default ResumenLateralInscripcion
