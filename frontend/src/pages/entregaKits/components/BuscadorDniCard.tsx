//frontend/src/pages/entregaKits/components/BuscadorDniCard.tsx
import { Button, Card, Form, InputGroup, Spinner } from 'react-bootstrap'
import { PackageCheck, Search } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { dniBusquedaSchema } from '../../../schemas/kitSchema'
import type { DniBusquedaForm } from '../../../schemas/kitSchema'

type BuscadorDniCardProps = {
  errorBusqueda: string | null
  onBuscar: (datos: DniBusquedaForm) => Promise<void>
  onLimpiarError: () => void
}

function BuscadorDniCard({ errorBusqueda, onBuscar, onLimpiarError }: BuscadorDniCardProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DniBusquedaForm>({
    resolver: zodResolver(dniBusquedaSchema),
    defaultValues: { dni: '' },
  })

  const dniRegistro = register('dni')
  const mensajeError = errors.dni?.message ?? errorBusqueda

  return (
    <Card className="text-center shadow-sm">
      <Card.Body className="py-3 px-4">
        <span className="d-inline-flex p-2 rounded-circle bg-success-subtle text-success mb-2">
          <PackageCheck size="1.5em" aria-hidden="true" />
        </span>

        <h1 className="h4 fw-bold mb-1">Buscar corredor</h1>

        <p className="text-secondary mb-3">
          Ingrese el DNI del corredor al que desea entregar su kit
        </p>

        <Form onSubmit={handleSubmit(onBuscar)} noValidate>
          <InputGroup hasValidation>
            <Form.Control
              type="text"
              inputMode="numeric"
              autoFocus
              {...dniRegistro}
              onChange={(event) => {
                void dniRegistro.onChange(event)
                onLimpiarError()
              }}
              placeholder="Ejemplo: 35123456"
              aria-label="DNI del corredor"
              isInvalid={Boolean(mensajeError)}
              readOnly={isSubmitting}
              className="fs-5 py-1"
            />

            <Button
              type="submit"
              variant="success"
              className="px-4 d-inline-flex align-items-center justify-content-center gap-2 fw-semibold"
              aria-label="Buscar corredor"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Spinner animation="border" size="sm" />
              ) : (
                <>
                  <Search size="1.15em" aria-hidden="true" />
                  <span>Buscar</span>
                </>
              )}
            </Button>

            <Form.Control.Feedback type="invalid" className="text-start">
              {mensajeError}
            </Form.Control.Feedback>
          </InputGroup>
        </Form>
      </Card.Body>
    </Card>
  )
}

export default BuscadorDniCard
