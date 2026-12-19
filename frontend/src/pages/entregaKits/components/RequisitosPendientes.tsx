//frontend/src/pages/entregaKits/components/RequisitosPendientes.tsx
import { useState } from 'react'
import { Alert, Button, Form, InputGroup } from 'react-bootstrap'
import { Banknote, CircleAlert, Stethoscope } from 'lucide-react'

import ConfirmarPagoModal from '../../../components/modales/ConfirmarPagoModal'
import type { CorredorEntregaKitDTO } from '../../../types/entregaKits'

type RequisitosPendientesProps = {
  datos: CorredorEntregaKitDTO
  cantidadProductos: number
  procesando: boolean
  error: string | null
  onConfirmarPago: () => Promise<void>
  onAprobarApto: (fechaVencimiento: string) => Promise<void>
}

function formatearImporte(importe: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(importe)
}

function RequisitosPendientes({
  datos,
  cantidadProductos,
  procesando,
  error,
  onConfirmarPago,
  onAprobarApto,
}: RequisitosPendientesProps) {
  const [confirmandoPago, setConfirmandoPago] = useState(false)
  const [fechaVencimiento, setFechaVencimiento] = useState('')

  const { corredor, distancia, inscripcion, requisitosPendientes } = datos
  const nombreCompleto = `${corredor.nombre} ${corredor.apellido}`
  const importe = formatearImporte(inscripcion.montoTotal)
  const hoy = new Date().toISOString().slice(0, 10)

  const detalleCompra =
    cantidadProductos > 0
      ? `la inscripción ${distancia.kilometraje}K ${distancia.tipoDistancia} y ${cantidadProductos} ${
          cantidadProductos === 1 ? 'producto' : 'productos'
        }`
      : `la inscripción ${distancia.kilometraje}K ${distancia.tipoDistancia}`

  const confirmarPago = async () => {
    await onConfirmarPago()
    setConfirmandoPago(false)
  }

  return (
    <div className="d-inline-flex flex-column gap-2 text-start border border-warning-subtle bg-warning-subtle rounded-3 px-3 py-2">
      <div className="d-flex align-items-center gap-2 fw-semibold text-warning-emphasis">
        <CircleAlert size="1.15em" aria-hidden="true" />
        <span>Falta requisito</span>
      </div>

      {requisitosPendientes.pago && (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <span className="d-inline-flex align-items-center gap-2 small">
            <Banknote size="1.15em" aria-hidden="true" />
            <span>
              Pago pendiente: <strong>{importe}</strong>
            </span>
          </span>

          <Button
            type="button"
            variant="success"
            size="sm"
            className="fw-semibold"
            disabled={procesando}
            onClick={() => setConfirmandoPago(true)}
          >
            Pago realizado
          </Button>
        </div>
      )}

      {requisitosPendientes.aptoMedico && (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <span className="d-inline-flex align-items-center gap-2 small">
            <Stethoscope size="1.15em" aria-hidden="true" />
            <span>Apto médico sin cargar o vencido</span>
          </span>

          <InputGroup size="sm" className="w-auto flex-nowrap">
            <Form.Control
              type="date"
              min={hoy}
              value={fechaVencimiento}
              disabled={procesando}
              onChange={(event) => setFechaVencimiento(event.target.value)}
              aria-label="Fecha de vencimiento del apto médico"
            />
            <Button
              type="button"
              variant="success"
              className="fw-semibold text-nowrap"
              disabled={!fechaVencimiento || procesando}
              onClick={() => void onAprobarApto(fechaVencimiento)}
            >
              Aprobar apto
            </Button>
          </InputGroup>
        </div>
      )}

      {error && (
        <Alert variant="danger" className="py-1 px-2 mb-0 small" role="alert">
          {error}
        </Alert>
      )}

      <ConfirmarPagoModal
        show={confirmandoPago}
        nombreCompleto={nombreCompleto}
        dni={corredor.dni}
        importe={inscripcion.montoTotal}
        detalle={detalleCompra}
        procesando={procesando}
        onConfirmar={() => void confirmarPago()}
        onCancelar={() => setConfirmandoPago(false)}
      />
    </div>
  )
}

export default RequisitosPendientes
