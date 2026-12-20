import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert, Button, Card, Table } from 'react-bootstrap'
import {
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormClearErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form'
import {
  MENSAJE_DISTANCIA_REPETIDA,
  PUNTAJE_POR_FINALIZAR_DEFAULT,
  obtenerIndicesDistanciasRepetidas,
  type GrandPrixForm,
} from '../../../schemas/grandPrixSchema'
import { crearDistanciaFormVacia } from '../utils/puntajesGrandPrix'
import FilaDistanciaPuntaje from './FilaDistanciaPuntaje'
import styles from './GrandPrixModal.module.css'

type TablaDistanciasPuntajeProps = {
  control: Control<GrandPrixForm>
  register: UseFormRegister<GrandPrixForm>
  setValue: UseFormSetValue<GrandPrixForm>
  clearErrors: UseFormClearErrors<GrandPrixForm>
  errors: FieldErrors<GrandPrixForm>
}

function obtenerResumenErrorTabla(
  errors: FieldErrors<GrandPrixForm>,
  hayDistanciasRepetidas: boolean,
): string {
  if (hayDistanciasRepetidas) {
    return 'Hay distancias repetidas. Cada distancia debe ser única.'
  }

  const erroresFilas = errors.distancias
  if (!Array.isArray(erroresFilas)) return ''

  let hayKmInvalido = false
  let hayPuntajeInvalido = false

  for (const errorFila of erroresFilas) {
    if (!errorFila) continue
    if (
      errorFila.kilometraje &&
      errorFila.kilometraje.message !== MENSAJE_DISTANCIA_REPETIDA
    ) {
      hayKmInvalido = true
    }
    if (errorFila.porFinalizar) {
      hayPuntajeInvalido = true
    }
    if (Array.isArray(errorFila.puntajes) && errorFila.puntajes.some(Boolean)) {
      hayPuntajeInvalido = true
    }
  }

  if (hayKmInvalido) {
    return 'Ingresá una distancia válida en kilómetros (mayor a 0) en todas las filas.'
  }
  if (hayPuntajeInvalido) {
    return 'Ingresá números enteros no negativos para los puntos.'
  }
  return ''
}

export default function TablaDistanciasPuntaje({
  control,
  register,
  setValue,
  clearErrors,
  errors,
}: TablaDistanciasPuntajeProps) {
  const [indiceAutoFoco, setIndiceAutoFoco] = useState<number | null>(null)

  const {
    fields: distanciasFields,
    append: appendDistancia,
    remove: removeDistancia,
  } = useFieldArray({
    control,
    name: 'distancias',
  })

  const incluyePorFinalizar = useWatch({ control, name: 'incluyePorFinalizar' })
  const distanciasObservadas = useWatch({ control, name: 'distancias' })

  const maxPuestos = (distanciasObservadas ?? []).reduce(
    (maximo, fila) => Math.max(maximo, fila?.puntajes?.length ?? 0),
    0,
  )

  const indicesDistanciasRepetidas = obtenerIndicesDistanciasRepetidas(
    distanciasObservadas ?? [],
  )

  const resumenError = obtenerResumenErrorTabla(
    errors,
    indicesDistanciasRepetidas.size > 0,
  )

  const agregarDistancia = () => {
    setIndiceAutoFoco(distanciasFields.length)
    appendDistancia(crearDistanciaFormVacia(Boolean(incluyePorFinalizar)))
  }

  const quitarDistancia = (indice: number) => {
    setIndiceAutoFoco(null)
    removeDistancia(indice)
  }

  const activarPorFinalizar = () => {
    setValue('incluyePorFinalizar', true)
    distanciasFields.forEach((_, indice) => {
      setValue(`distancias.${indice}.porFinalizar`, PUNTAJE_POR_FINALIZAR_DEFAULT)
      clearErrors(`distancias.${indice}.porFinalizar`)
    })
  }

  const quitarPorFinalizar = () => {
    setValue('incluyePorFinalizar', false)
    distanciasFields.forEach((_, indice) => {
      setValue(`distancias.${indice}.porFinalizar`, '')
      clearErrors(`distancias.${indice}.porFinalizar`)
    })
  }

  return (
    <section aria-labelledby="grand-prix-tabla-puntajes">
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-2">
        <div>
          <h2 id="grand-prix-tabla-puntajes" className="h6 fw-bold mb-1">
            Tabla de puntos
          </h2>
          <p className="small text-secondary mb-0">
            Ingresá en cada celda los puntos que un corredor obtendrá por finalizar en un puesto dada una distancia.
          </p>
          <p className="small text-secondary mb-0">
            Por defecto, finalizar una carrera otorga un punto si no es especificado.
          </p>
        </div>

        {!incluyePorFinalizar && (
          <Button
            variant="outline-secondary"
            size="sm"
            type="button"
            className="d-inline-flex align-items-center gap-1 text-nowrap"
            onClick={activarPorFinalizar}
          >
            <Plus size="1em" aria-hidden="true" />
            Puntos por finalizar
          </Button>
        )}
      </div>

      {resumenError && (
        <Alert variant="danger" role="alert" className="py-2 mb-2 small">
          {resumenError}
        </Alert>
      )}

      <Card className="border rounded-3 overflow-hidden">
        <div
          className="table-responsive"
          role="region"
          aria-label="Tabla editable de puntajes por distancia"
          tabIndex={0}
        >
          <Table bordered className="align-middle small mb-0">
            <thead className="table-light">
              <tr>
                <th scope="col" className={`px-2 py-2 text-nowrap ${styles.colDistancia}`}>
                  Distancia
                </th>
                {incluyePorFinalizar && (
                  <th scope="col" className={`px-2 py-2 text-nowrap ${styles.colPorFinalizar}`}>
                    <div className="d-flex align-items-center justify-content-between gap-1">
                      <span>Por finalizar</span>
                      <Button
                        variant="outline-secondary"
                        size="sm"
                        type="button"
                        className="d-inline-flex align-items-center justify-content-center p-1"
                        title="Quitar puntos por finalizar"
                        aria-label="Quitar columna de puntos por finalizar"
                        onClick={quitarPorFinalizar}
                      >
                        <Trash2 size="0.85em" aria-hidden="true" />
                      </Button>
                    </div>
                  </th>
                )}

                {distanciasFields.length === 0 ? (
                  <th scope="col" className="px-2 py-2">
                    Puntajes por puesto
                  </th>
                ) : (
                  <>
                    {Array.from({ length: maxPuestos }, (_, indice) => (
                      <th
                        key={indice}
                        scope="col"
                        className={`px-2 py-2 text-center text-nowrap ${styles.colPuesto}`}
                      >
                        Puesto {indice + 1}
                      </th>
                    ))}
                    <th
                      scope="col"
                      className={`px-2 py-2 ${styles.colAgregarPuesto}`}
                      aria-label="Agregar puesto"
                    />
                  </>
                )}

                <th scope="col" className={`px-2 py-2 text-center text-nowrap ${styles.colAcciones}`}>
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {distanciasFields.length === 0 ? (
                <tr>
                  <td
                    colSpan={incluyePorFinalizar ? 4 : 3}
                    className="text-secondary text-center py-4"
                  >
                    Todavía no hay distancias configuradas. Agregá una distancia abajo para completar sus puntajes.
                  </td>
                </tr>
              ) : (
                distanciasFields.map((campoDistancia, indiceFila) => (
                  <FilaDistanciaPuntaje
                    key={campoDistancia.id}
                    indiceFila={indiceFila}
                    control={control}
                    register={register}
                    clearErrors={clearErrors}
                    errors={errors}
                    incluyePorFinalizar={Boolean(incluyePorFinalizar)}
                    esDistanciaRepetida={indicesDistanciasRepetidas.has(indiceFila)}
                    maxPuestos={maxPuestos}
                    autoFocoDistancia={indiceFila === indiceAutoFoco}
                    onQuitarDistancia={() => quitarDistancia(indiceFila)}
                  />
                ))
              )}
            </tbody>
          </Table>
        </div>

        <Card.Footer className="bg-body-tertiary border-top d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3">
          <Button
            variant="outline-success"
            size="sm"
            type="button"
            className="d-inline-flex align-items-center gap-2 fw-semibold"
            onClick={agregarDistancia}
          >
            <Plus size="1em" aria-hidden="true" />
            Agregar distancia
          </Button>
        </Card.Footer>
      </Card>
    </section>
  )
}
