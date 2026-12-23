import { useMemo, useState } from 'react'
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Card, Container, Modal, Table } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import ModalGrandPrix from './components/ModalGrandPrix'
import {
  guardarGrandPrix,
  leerGrandPrix,
  type DatosGuardarGrandPrix,
  type GrandPrixCircuit,
} from './grandPrixData'
import { formatearNombreGrandPrix } from './utils/puntajesGrandPrix'

type EstadoModal =
  | { abierto: false }
  | { abierto: true; circuito?: GrandPrixCircuit }

export default function ConfiguracionGrandPrix() {
  const [circuitos, setCircuitos] = useState(leerGrandPrix)
  const [modal, setModal] = useState<EstadoModal>({ abierto: false })
  const [porEliminar, setPorEliminar] = useState<GrandPrixCircuit | null>(null)
  const [error, setError] = useState('')

  const abrirModal = (circuito?: GrandPrixCircuit) => {
    setError('')
    setModal({ abierto: true, circuito })
  }

  const cerrarModal = () => {
    setModal({ abierto: false })
  }

  const guardarListado = (listado: GrandPrixCircuit[]) => {
    guardarGrandPrix(listado)
    setCircuitos(listado)
  }

  const idEditado = modal.abierto ? modal.circuito?.id : undefined
  const aniosExistentes = useMemo(
    () =>
      circuitos
        .filter((item) => item.id !== idEditado)
        .map((item) => item.year),
    [circuitos, idEditado],
  )

  const guardar = (datos: DatosGuardarGrandPrix, idActual?: string) => {
    try {
      const actuales = leerGrandPrix()
      const existente = idActual
        ? actuales.find((item) => item.id === idActual)
        : undefined

      const circuitoActualizado: GrandPrixCircuit = {
        ...existente,
        id: existente?.id ?? crypto.randomUUID(),
        name: formatearNombreGrandPrix(datos.year),
        ...datos,
      }

      guardarListado([
        ...actuales.filter((item) => item.id !== circuitoActualizado.id),
        circuitoActualizado,
      ])
      cerrarModal()
    } catch {
      setError('No se pudo guardar el Grand Prix en este navegador.')
    }
  }

  const eliminar = () => {
    if (!porEliminar) return

    try {
      guardarListado(leerGrandPrix().filter((item) => item.id !== porEliminar.id))
      setPorEliminar(null)
    } catch {
      setError('No se pudo eliminar el Grand Prix de este navegador.')
    }
  }

  return (
    <Container fluid as="main" className="p-4 min-vh-100">
      <header className="mb-4">
        <h1 className="h2 fw-bold mb-1">Administración de Grand Prix</h1>
        <p className="text-secondary small mb-0">
          Configurá los puntajes por temporada anual del Grand Prix.
        </p>
      </header>

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <h2 className="h6 fw-bold mb-0">Temporadas registradas</h2>
        <Button
          variant="success"
          size="sm"
          className="d-inline-flex align-items-center gap-2 fw-semibold"
          onClick={() => abrirModal()}
        >
          <Plus size="1em" aria-hidden="true" /> Nuevo Grand Prix
        </Button>
      </div>

      <Card className="border rounded-3 overflow-hidden">
        {circuitos.length === 0 ? (
          <Card.Body className="text-center text-secondary py-5">
            Todavía no hay temporadas registradas.
          </Card.Body>
        ) : (
          <div className="table-responsive">
            <Table hover className="align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th scope="col" className="px-3 py-3">Año</th>
                  <th scope="col">Grand Prix</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="text-end pe-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {[...circuitos].sort((a, b) => b.year - a.year).map((circuito) => (
                  <tr key={circuito.id}>
                    <td className="px-3 py-3 fw-semibold">{circuito.year}</td>
                    <td>{circuito.name}</td>
                    <td>
                      {circuito.status ? (
                        <Badge bg={circuito.status === 'Activo' ? 'success' : 'secondary'}>
                          {circuito.status}
                        </Badge>
                      ) : (
                        <span className="text-secondary">—</span>
                      )}
                    </td>
                    <td className="text-end pe-3 text-nowrap">
                      <Link
                        className="btn btn-outline-secondary btn-sm me-2"
                        to={`/clasificador/grand-prix/${encodeURIComponent(circuito.id)}`}
                        aria-label={`Ver clasificación de ${circuito.name}`}
                      >
                        <Eye size="1em" aria-hidden="true" />
                      </Link>
                      <Button
                        variant="outline-secondary"
                        size="sm"
                        className="me-2"
                        aria-label={`Editar ${circuito.name}`}
                        onClick={() => abrirModal(circuito)}
                      >
                        <Pencil size="1em" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="outline-danger"
                        size="sm"
                        aria-label={`Eliminar ${circuito.name}`}
                        onClick={() => {
                          setError('')
                          setPorEliminar(circuito)
                        }}
                      >
                        <Trash2 size="1em" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card>

      <ModalGrandPrix
        show={modal.abierto}
        circuito={modal.abierto ? modal.circuito : undefined}
        aniosExistentes={aniosExistentes}
        errorGuardado={error}
        onCerrar={cerrarModal}
        onGuardar={guardar}
      />

      <Modal show={Boolean(porEliminar)} onHide={() => setPorEliminar(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">Eliminar Grand Prix</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && (
            <Alert variant="danger" role="alert">
              {error}
            </Alert>
          )}
          ¿Querés eliminar {porEliminar?.name} del historial?
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setPorEliminar(null)}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={eliminar}>
            Eliminar
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  )
}
