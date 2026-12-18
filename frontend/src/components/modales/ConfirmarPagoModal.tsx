//frontend/src/components/modales/ConfirmarPagoModal.tsx
import { Button, Modal, Spinner } from 'react-bootstrap'

type ConfirmarPagoModalProps = {
  show: boolean
  nombreCompleto: string
  dni: string
  importe: number
  detalle: string
  procesando: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

function formatearImporte(importe: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(importe)
}

function ConfirmarPagoModal({
  show,
  nombreCompleto,
  dni,
  importe,
  detalle,
  procesando,
  onConfirmar,
  onCancelar,
}: ConfirmarPagoModalProps) {
  return (
    <Modal show={show} onHide={onCancelar} centered>
      <Modal.Header closeButton={!procesando}>
        <Modal.Title as="h2" className="h5 fw-bold mb-0">
          Confirmar pago
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>
        ¿Confirmás que <strong>{nombreCompleto}</strong> (DNI {dni}) realizó el pago de{' '}
        <strong>{formatearImporte(importe)}</strong> por {detalle}?
      </Modal.Body>

      <Modal.Footer className="bg-body-tertiary border-0">
        <Button variant="outline-secondary" disabled={procesando} onClick={onCancelar}>
          Cancelar
        </Button>

        <Button
          variant="success"
          className="d-inline-flex align-items-center gap-2"
          disabled={procesando}
          onClick={onConfirmar}
        >
          {procesando && <Spinner animation="border" size="sm" aria-hidden="true" />}
          Confirmar pago
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

export default ConfirmarPagoModal
