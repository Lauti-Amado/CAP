import { Plus, Trash2, X } from 'lucide-react'
import { Button, Form, InputGroup } from 'react-bootstrap'
import {
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormClearErrors,
  type UseFormRegister,
} from 'react-hook-form'
import {
  MENSAJE_DISTANCIA_REPETIDA,
  MIN_PUESTOS_POR_DISTANCIA,
  type GrandPrixForm,
} from '../../../schemas/grandPrixSchema'
import styles from './GrandPrixModal.module.css'

type FilaDistanciaPuntajeProps = {
  indiceFila: number
  control: Control<GrandPrixForm>
  register: UseFormRegister<GrandPrixForm>
  clearErrors: UseFormClearErrors<GrandPrixForm>
  errors: FieldErrors<GrandPrixForm>
  incluyePorFinalizar: boolean
  esDistanciaRepetida: boolean
  maxPuestos: number
  autoFocoDistancia: boolean
  onQuitarDistancia: () => void
}

export default function FilaDistanciaPuntaje({
  indiceFila,
  control,
  register,
  clearErrors,
  errors,
  incluyePorFinalizar,
  esDistanciaRepetida,
  maxPuestos,
  autoFocoDistancia,
  onQuitarDistancia,
}: FilaDistanciaPuntajeProps) {
  const {
    fields: puestosFields,
    append: appendPuesto,
    remove: removePuesto,
  } = useFieldArray({
    control,
    name: `distancias.${indiceFila}.puntajes`,
  })

  const kilometrajeValor = useWatch({
    control,
    name: `distancias.${indiceFila}.kilometraje`,
  })

  const etiquetaDistancia = kilometrajeValor?.trim()
    ? `${kilometrajeValor.trim()} km`
    : 'esta distancia'

  const errorFila = errors.distancias?.[indiceFila]
  const errorKmSubmit =
    errorFila?.kilometraje?.message === MENSAJE_DISTANCIA_REPETIDA
      ? undefined
      : errorFila?.kilometraje?.message
  const mensajeErrorKilometraje = esDistanciaRepetida
    ? MENSAJE_DISTANCIA_REPETIDA
    : errorKmSubmit

  const puedeQuitarPuesto = puestosFields.length > MIN_PUESTOS_POR_DISTANCIA
  const celdasInactivas = Math.max(0, maxPuestos - puestosFields.length)

  return (
    <tr>
      <th scope="row" className={`bg-body-tertiary p-2 fw-normal ${styles.colDistancia}`}>
        <InputGroup size="sm">
          <Form.Control
            type="number"
            min="0.1"
            step="any"
            placeholder="Ej: 10"
            autoFocus={autoFocoDistancia}
            aria-label="Distancia en kilómetros"
            isInvalid={Boolean(mensajeErrorKilometraje)}
            {...register(`distancias.${indiceFila}.kilometraje`, {
              onChange: () =>
                clearErrors(`distancias.${indiceFila}.kilometraje`),
            })}
          />
          <InputGroup.Text>km</InputGroup.Text>
        </InputGroup>
        {mensajeErrorKilometraje && (
          <div className="invalid-feedback d-block mt-1">
            {mensajeErrorKilometraje}
          </div>
        )}
      </th>

      {incluyePorFinalizar && (
        <td className={`p-2 ${styles.colPorFinalizar}`}>
          <Form.Control
            size="sm"
            type="number"
            min={0}
            step={1}
            placeholder="—"
            className="text-center"
            isInvalid={Boolean(errorFila?.porFinalizar)}
            aria-label={`Puntos por finalizar en ${etiquetaDistancia}`}
            {...register(`distancias.${indiceFila}.porFinalizar`, {
              onChange: () =>
                clearErrors(`distancias.${indiceFila}.porFinalizar`),
            })}
          />
        </td>
      )}

      {puestosFields.map((campoPuesto, indicePuesto) => {
        const numeroPuesto = indicePuesto + 1
        const esUltimoPuesto = indicePuesto === puestosFields.length - 1
        const tieneErrorCelda = Boolean(
          errorFila?.puntajes?.[indicePuesto]?.valor,
        )
        const campoNombre =
          `distancias.${indiceFila}.puntajes.${indicePuesto}.valor` as const

        const inputPuntaje = (
          <Form.Control
            size="sm"
            type="number"
            min={0}
            step={1}
            placeholder="—"
            className="text-center"
            isInvalid={tieneErrorCelda}
            aria-label={`Puntos para puesto ${numeroPuesto} en ${etiquetaDistancia}`}
            {...register(campoNombre, {
              onChange: () => clearErrors(campoNombre),
            })}
          />
        )

        return (
          <td key={campoPuesto.id} className={`p-2 ${styles.colPuesto}`}>
            {esUltimoPuesto && puedeQuitarPuesto ? (
              <InputGroup size="sm">
                {inputPuntaje}
                <Button
                  variant="outline-secondary"
                  type="button"
                  className="px-1 d-inline-flex align-items-center justify-content-center"
                  title={`Quitar puesto ${numeroPuesto}`}
                  aria-label={`Quitar puesto ${numeroPuesto} de ${etiquetaDistancia}`}
                  onClick={() => removePuesto(indicePuesto)}
                >
                  <X size="0.9em" aria-hidden="true" />
                </Button>
              </InputGroup>
            ) : (
              inputPuntaje
            )}
          </td>
        )
      })}

      <td className={`p-2 text-center ${styles.colAgregarPuesto}`}>
        <Button
          variant="outline-success"
          size="sm"
          type="button"
          className="w-100 d-inline-flex align-items-center justify-content-center gap-1 text-nowrap"
          title={`Agregar puesto ${puestosFields.length + 1}`}
          aria-label={`Agregar puesto ${puestosFields.length + 1} a ${etiquetaDistancia}`}
          onClick={() => appendPuesto({ valor: '' })}
        >
          <Plus size="0.9em" aria-hidden="true" />
          Puesto
        </Button>
      </td>

      {Array.from({ length: celdasInactivas }, (_, indiceVacio) => (
        <td
          key={`inactiva-${indiceVacio}`}
          className={`p-2 text-center text-body-tertiary user-select-none ${styles.celdaInactiva}`}
          aria-hidden="true"
        >
          —
        </td>
      ))}

      <td className={`p-2 text-center ${styles.colAcciones}`}>
        <Button
          variant="outline-danger"
          size="sm"
          type="button"
          className="d-inline-flex align-items-center justify-content-center"
          title={`Quitar ${etiquetaDistancia}`}
          aria-label={`Quitar distancia ${etiquetaDistancia}`}
          onClick={onQuitarDistancia}
        >
          <Trash2 size="0.95em" aria-hidden="true" />
        </Button>
      </td>
    </tr>
  )
}
