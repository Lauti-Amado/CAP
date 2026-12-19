//frontend/src/pages/entregaKits/components/AsignacionKitCard.tsx
import type { ReactNode } from 'react'
import { Alert, Button, Card, Col, Form, InputGroup, Row } from 'react-bootstrap'
import { CircleCheck, Clock, Info, PackageCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import PanelProductosKit from './PanelProductosKit'
import type { CorredorEntregaKitDTO, ProductoKitDTO } from '../../../types/entregaKits'
import { dorsalSchema, type DorsalForm } from '../../../schemas/kitSchema'
import { ESTADO_INSCRIPCION_KITS, formatearFechaCorta } from '../../../utils/inscripcion'

type AsignacionKitCardProps = {
  datos: CorredorEntregaKitDTO
  productos: ProductoKitDTO[]
  entregando: boolean
  entregaRecienConfirmada: boolean
  error: string | null
  requisitos: ReactNode
  onEntregarKit: (formulario: DorsalForm) => Promise<void>
  onLimpiarConfirmacion: () => void
}

function AsignacionKitCard({
  datos,
  productos,
  entregando,
  entregaRecienConfirmada,
  error,
  requisitos,
  onEntregarKit,
  onLimpiarConfirmacion,
}: AsignacionKitCardProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<DorsalForm>({
    resolver: zodResolver(dorsalSchema),
    mode: 'onChange',
    defaultValues: { dorsal: '', chip: '' },
  })

  const dorsalRegistro = register('dorsal')
  const chipRegistro = register('chip')

  const kitYaEntregado =
    datos.inscripcion.estado === 'Confirmada' || Boolean(datos.entregaKit)

  const faltaRequisito =
    !kitYaEntregado &&
    !datos.habilitadoParaRetirarKit &&
    (datos.requisitosPendientes.pago || datos.requisitosPendientes.aptoMedico)

  const puedeEntregar =
    !kitYaEntregado && Boolean(datos.habilitadoParaRetirarKit) && isValid && !entregando

  const estiloHeaderEntregado = {
    backgroundColor: ESTADO_INSCRIPCION_KITS.Confirmada.estilo.backgroundColor,
    color: ESTADO_INSCRIPCION_KITS.Confirmada.estilo.color,
  }

  const horaEntrega = datos.entregaKit
    ? new Date(datos.entregaKit.fechaHoraEntrega).toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : null

  return (
    <Card className="flex-grow-1 shadow-sm overflow-hidden d-flex flex-column">
      <Card.Header
        className={`d-flex align-items-center justify-content-center gap-2 py-2 px-3 fw-bold text-center flex-shrink-0 ${
          kitYaEntregado
            ? ''
            : datos.habilitadoParaRetirarKit
              ? 'bg-success text-white'
              : 'bg-warning text-dark'
        }`}
        style={kitYaEntregado ? estiloHeaderEntregado : undefined}
      >
        {kitYaEntregado ? (
          <>
            <CircleCheck size="1.15em" aria-hidden="true" />
            <span>Kit ya entregado</span>
          </>
        ) : datos.habilitadoParaRetirarKit ? (
          <>
            <CircleCheck size="1.15em" aria-hidden="true" />
            <span>HABILITADO PARA RETIRAR KIT</span>
          </>
        ) : faltaRequisito ? (
          <span>FALTA REQUISITO PARA RETIRAR KIT</span>
        ) : (
          <span>NO HABILITADO PARA RETIRAR KIT</span>
        )}
      </Card.Header>

      <Card.Body
        as="form"
        onSubmit={handleSubmit(onEntregarKit)}
        noValidate
        className="d-flex flex-column flex-grow-1 p-3 p-md-4"
      >
        {kitYaEntregado ? (
          <div className="my-auto py-2">
            <Row className="justify-content-center">
              <Col xs={12} xl={11}>
                <Row className="g-3 justify-content-center align-items-stretch">
                  <Col xs={12} lg={productos.length > 0 ? 6 : 8}>
                    <div className="h-100 border rounded-3 bg-body-tertiary p-4 text-center d-flex flex-column align-items-center justify-content-center">
                      <span className="d-inline-flex p-2 rounded-circle bg-success-subtle text-success mb-2">
                        <CircleCheck size="1.75em" aria-hidden="true" />
                      </span>

                      {datos.entregaKit ? (
                        <>
                          <div className="small text-secondary text-uppercase fw-semibold">
                            Dorsal entregado
                          </div>
                          <div className="display-6 fw-bold mb-2">
                            #{datos.entregaKit.dorsal.numero}
                          </div>

                          <div className="d-inline-flex align-items-center gap-1 text-secondary small">
                            <Clock size="1em" aria-hidden="true" />
                            <span>
                              Entregado el {formatearFechaCorta(datos.entregaKit.fechaHoraEntrega)}{' '}
                              a las {horaEntrega} hs
                            </span>
                          </div>
                        </>
                      ) : (
                        <p className="fw-semibold mb-0">
                          Este corredor ya tiene su entrega de kit confirmada.
                        </p>
                      )}
                    </div>
                  </Col>

                  {productos.length > 0 && (
                    <Col xs={12} lg={6}>
                      <PanelProductosKit productos={productos} kitYaEntregado />
                    </Col>
                  )}
                </Row>

                {entregaRecienConfirmada && (
                  <Alert
                    variant="success"
                    className="d-flex align-items-center justify-content-center gap-2 py-2 px-3 mt-3 mb-0"
                    role="status"
                  >
                    <CircleCheck size="1.1em" className="flex-shrink-0" aria-hidden="true" />
                    <span>Entrega registrada correctamente.</span>
                  </Alert>
                )}
              </Col>
            </Row>
          </div>
        ) : (
          <>
            <div className="my-auto py-2">
              <Row className="justify-content-center">
                <Col xs={12} xl={11}>
                  <Row className="g-3 align-items-stretch">
                    <Col xs={12} lg={6}>
                      <div className="h-100 border rounded-3 bg-body-tertiary p-3 p-md-4 d-flex flex-column align-items-center justify-content-center">
                        <Form.Label
                          htmlFor="dorsal"
                          className="small fw-semibold text-uppercase text-secondary mb-2"
                        >
                          Dorsal a asignar
                        </Form.Label>

                        <InputGroup size="lg">
                          <InputGroup.Text aria-hidden="true">#</InputGroup.Text>
                          <Form.Control
                            id="dorsal"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            autoFocus={datos.habilitadoParaRetirarKit}
                            {...dorsalRegistro}
                            onChange={(event) => {
                              event.target.value = event.target.value.replace(/\D/g, '')
                              void dorsalRegistro.onChange(event)
                              onLimpiarConfirmacion()
                            }}
                            placeholder="Ingrese número aquí"
                            disabled={!datos.habilitadoParaRetirarKit}
                            readOnly={entregando}
                            isInvalid={Boolean(errors.dorsal)}
                            aria-label="Número de dorsal a asignar"
                            className="fw-bold"
                          />
                        </InputGroup>

                        {errors.dorsal && (
                          <div className="text-danger small mt-1">{errors.dorsal.message}</div>
                        )}

                        <Form.Label
                          htmlFor="chip"
                          className="small fw-semibold text-uppercase text-secondary mt-3 mb-2"
                        >
                          Número de chip <span className="fw-normal text-lowercase">(opcional)</span>
                        </Form.Label>

                        <Form.Control
                          id="chip"
                          type="text"
                          size="lg"
                          maxLength={32}
                          autoComplete="off"
                          {...chipRegistro}
                          onChange={(event) => {
                            event.target.value = event.target.value
                              .replace(/[^0-9a-fA-F]/g, '')
                              .toUpperCase()
                            void chipRegistro.onChange(event)
                          }}
                          placeholder="Dejar vacío si no tiene chip"
                          disabled={!datos.habilitadoParaRetirarKit}
                          readOnly={entregando}
                          isInvalid={Boolean(errors.chip)}
                          aria-label="Número de chip (opcional)"
                          className="fw-bold font-monospace"
                        />

                        {errors.chip && (
                          <div className="text-danger small mt-1">{errors.chip.message}</div>
                        )}
                      </div>
                    </Col>

                    <Col xs={12} lg={6}>
                      <PanelProductosKit productos={productos} kitYaEntregado={false} />
                    </Col>
                  </Row>

                  {datos.habilitadoParaRetirarKit && (
                    <Alert
                      variant="info"
                      className="d-flex align-items-start gap-2 py-2 px-3 mt-3 mb-0 small"
                    >
                      <Info size="1.15em" className="flex-shrink-0 mt-1" aria-hidden="true" />
                      <p className="mb-0">
                        {productos.length > 0
                          ? 'Verifique que el número de dorsal físico coincida con el ingresado y recuerde entregar los productos incluidos.'
                          : 'Verifique que el número de dorsal físico coincida con el ingresado. El sistema registrará la fecha y hora de la entrega.'}
                      </p>
                    </Alert>
                  )}

                  {!datos.habilitadoParaRetirarKit && !faltaRequisito && datos.motivosNoHabilitado.length > 0 && (
                    <Alert variant="warning" className="py-2 px-3 mt-3 mb-0 small">
                      <ul className="mb-0 ps-3">
                        {datos.motivosNoHabilitado.map((motivo) => (
                          <li key={motivo}>{motivo}</li>
                        ))}
                      </ul>
                    </Alert>
                  )}

                  {error && (
                    <Alert variant="danger" className="py-2 px-3 mt-3 mb-0 small" role="alert">
                      {error}
                    </Alert>
                  )}
                </Col>
              </Row>
            </div>

            <div className="text-center pt-2 flex-shrink-0">
              {faltaRequisito ? (
                requisitos
              ) : (
                <Button
                  type="submit"
                  variant="success"
                  size="lg"
                  className="d-inline-flex align-items-center gap-2 rounded-pill px-4 fw-semibold"
                  disabled={!puedeEntregar}
                >
                  <PackageCheck size="1.15em" aria-hidden="true" />
                  <span>{entregando ? 'Registrando entrega...' : 'Entregar kit'}</span>
                </Button>
              )}
            </div>
          </>
        )}
      </Card.Body>
    </Card>
  )
}

export default AsignacionKitCard
