import { useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Col, Form, Modal, Row } from 'react-bootstrap'
import { useForm, useWatch } from 'react-hook-form'
import {
  crearGrandPrixSchema,
  obtenerErrorAnioRepetido,
  type GrandPrixForm,
} from '../../../schemas/grandPrixSchema'
import type { DatosGuardarGrandPrix, GrandPrixCircuit } from '../grandPrixData'
import {
  circuitoAFormulario,
  formularioADatosGrandPrix,
} from '../utils/puntajesGrandPrix'
import styles from './GrandPrixModal.module.css'
import TablaDistanciasPuntaje from './TablaDistanciasPuntaje'

type ModalGrandPrixProps = {
  show: boolean
  circuito?: GrandPrixCircuit
  aniosExistentes: number[]
  errorGuardado: string
  onCerrar: () => void
  onGuardar: (datos: DatosGuardarGrandPrix, idActual?: string) => void
}

type FormularioGrandPrixProps = Omit<ModalGrandPrixProps, 'show'>

function FormularioGrandPrix({
  circuito,
  aniosExistentes,
  errorGuardado,
  onCerrar,
  onGuardar,
}: FormularioGrandPrixProps) {
  const schema = useMemo(
    () => crearGrandPrixSchema(aniosExistentes),
    [aniosExistentes],
  )

  const {
    register,
    control,
    setValue,
    clearErrors,
    handleSubmit,
    formState: { errors },
  } = useForm<GrandPrixForm>({
    resolver: zodResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
    defaultValues: circuitoAFormulario(circuito, aniosExistentes),
  })

  const anioActual = useWatch({ control, name: 'anio' })
  const errorAnioRepetido = obtenerErrorAnioRepetido(anioActual, aniosExistentes)
  const errorAnioSubmit = errors.anio?.message?.startsWith('Ya existe')
    ? ''
    : errors.anio?.message
  const mensajeErrorAnio = errorAnioRepetido || errorAnioSubmit

  const manejarEnvio = (datos: GrandPrixForm) => {
    onGuardar(formularioADatosGrandPrix(datos), circuito?.id)
  }

  return (
    <Form
      noValidate
      className="d-flex flex-column overflow-hidden flex-grow-1"
      onSubmit={handleSubmit(manejarEnvio)}
    >
      <Modal.Header closeButton>
        <Modal.Title className="h5">
          {circuito ? 'Editar Grand Prix' : 'Nuevo Grand Prix'}
        </Modal.Title>
      </Modal.Header>

      <Modal.Body className="d-flex flex-column gap-3">
        {errorGuardado && (
          <Alert variant="danger" role="alert" className="mb-0">
            {errorGuardado}
          </Alert>
        )}

        <Row>
          <Col xs={12} sm={4} md={3}>
            <Form.Group controlId="grand-prix-anio">
              <Form.Label className="fw-semibold small">Año</Form.Label>
              <Form.Control
                type="number"
                min={1}
                max={9999}
                isInvalid={Boolean(mensajeErrorAnio)}
                aria-describedby={
                  mensajeErrorAnio ? 'grand-prix-error-anio' : undefined
                }
                {...register('anio', {
                  onChange: () => clearErrors('anio'),
                })}
              />
              {mensajeErrorAnio && (
                <Form.Control.Feedback
                  id="grand-prix-error-anio"
                  type="invalid"
                  role="alert"
                >
                  {mensajeErrorAnio}
                </Form.Control.Feedback>
              )}
            </Form.Group>
          </Col>
        </Row>

        <TablaDistanciasPuntaje
          control={control}
          register={register}
          setValue={setValue}
          clearErrors={clearErrors}
          errors={errors}
        />
      </Modal.Body>

      <Modal.Footer>
        <Button variant="outline-secondary" type="button" onClick={onCerrar}>
          Cancelar
        </Button>
        <Button variant="success" type="submit">
          Guardar
        </Button>
      </Modal.Footer>
    </Form>
  )
}

export default function ModalGrandPrix({
  show,
  circuito,
  aniosExistentes,
  errorGuardado,
  onCerrar,
  onGuardar,
}: ModalGrandPrixProps) {
  return (
    <Modal
      show={show}
      onHide={onCerrar}
      centered
      scrollable
      dialogClassName={styles.modalDialogAncho}
    >
      {show && (
        <FormularioGrandPrix
          key={circuito?.id ?? 'nuevo'}
          circuito={circuito}
          aniosExistentes={aniosExistentes}
          errorGuardado={errorGuardado}
          onCerrar={onCerrar}
          onGuardar={onGuardar}
        />
      )}
    </Modal>
  )
}
