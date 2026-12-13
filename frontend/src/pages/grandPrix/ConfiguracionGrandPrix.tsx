import { useState } from 'react'
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Card, Container, Form, Modal, Table } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import { guardarGrandPrix, leerGrandPrix, type GrandPrixCircuit } from './grandPrixData'

const estados = ['Borrador', 'Activo', 'Finalizado'] as const
const reglas = ['Por posición general', 'Por categoría', 'Puntos personalizados']
const kilometrajesPermitidos = [5, 10, 21, 42]
const clavePuntaje = (km: number, puesto: number) => `${km}:${puesto}`
const nombrePuesto = (puesto: number) => puesto === 0 ? 'Por finalizar' : `Puesto ${puesto}`

export default function ConfiguracionGrandPrix() {
  const [circuitos, setCircuitos] = useState(leerGrandPrix)
  const [formulario, setFormulario] = useState<GrandPrixCircuit | null>(null)
  const [porEliminar, setPorEliminar] = useState<GrandPrixCircuit | null>(null)
  const [errorAnio, setErrorAnio] = useState('')
  const [puestos, setPuestos] = useState<number[]>([])
  const [distancias, setDistancias] = useState<number[]>([])
  const [distanciaElegida, setDistanciaElegida] = useState<number | null>(null)
  const [celdas, setCeldas] = useState<Record<string, string>>({})
  const [distanciasAnteriores, setDistanciasAnteriores] = useState<number[]>([])
  const [errorPuntaje, setErrorPuntaje] = useState('')
  const [error, setError] = useState('')

  const distanciasDisponibles = kilometrajesPermitidos.filter((km) => !distancias.includes(km))
  const distanciaNueva = distanciasDisponibles.find((km) => km === distanciaElegida) ?? distanciasDisponibles[0]

  const abrirFormulario = (circuito?: GrandPrixCircuit) => {
    setError('')
    setErrorAnio('')
    setErrorPuntaje('')
    const puntajes = circuito?.puntajes ?? []
    const distanciasGuardadas = new Set([
      ...(circuito?.distanciasPuntaje ?? []),
      ...puntajes.map(({ kilometraje }) => kilometraje),
    ])
    setDistancias(kilometrajesPermitidos.filter((km) => distanciasGuardadas.has(km)))
    setDistanciaElegida(null)
    const puestosGuardados = [...new Set([
      ...(circuito?.puestosPuntaje ?? []),
      ...puntajes.map(({ puesto }) => puesto),
    ])].sort((a, b) => a - b)
    setPuestos(circuito?.puestosPuntaje || puestosGuardados.length ? puestosGuardados : [1])
    setCeldas(Object.fromEntries(puntajes.map(({ kilometraje, puesto, puntos }) => [
      clavePuntaje(kilometraje, puesto), String(puntos),
    ])))
    setDistanciasAnteriores([...new Set(puntajes
      .map(({ kilometraje }) => kilometraje)
      .filter((km) => !kilometrajesPermitidos.includes(km)))])
    setFormulario(circuito ?? {
      id: crypto.randomUUID(),
      name: '',
      year: new Date().getFullYear(),
      status: 'Borrador',
      races: 0,
      participants: 0,
      pointsRule: reglas[0],
    })
  }

  const guardarListado = (listado: GrandPrixCircuit[]) => {
    guardarGrandPrix(listado)
    setCircuitos(listado)
  }

  const guardar = () => {
    if (!formulario || !formulario.name.trim()) return

    try {
      const actuales = leerGrandPrix()
      if (actuales.some((item) => item.id !== formulario.id && item.year === formulario.year)) {
        setErrorAnio(`Ya existe un Grand Prix para el año ${formulario.year}.`)
        return
      }

      if (distanciasAnteriores.length) {
        setErrorPuntaje('Quitá las distancias anteriores antes de guardar.')
        return
      }

      const puntajes = distancias.flatMap((kilometraje) => puestos.flatMap((puesto) => {
        const valor = celdas[clavePuntaje(kilometraje, puesto)]
        return valor ? [{ kilometraje, puesto, puntos: Number(valor) }] : []
      }))
      if (puntajes.some(({ puntos }) => !Number.isSafeInteger(puntos) || puntos < 0)) {
        setErrorPuntaje('Ingresá números enteros no negativos para los puntos.')
        return
      }

      const circuito = {
        ...formulario,
        name: formulario.name.trim(),
        puntajes,
        puestosPuntaje: puestos,
        distanciasPuntaje: distancias,
      }
      guardarListado([...actuales.filter((item) => item.id !== circuito.id), circuito])
      setFormulario(null)
    } catch {
      setError('No se pudo guardar el Grand Prix en este navegador.')
    }
  }

  const quitarPuesto = (puesto: number) => {
    setPuestos((actuales) => actuales.filter((item) => item !== puesto))
    setCeldas((actuales) => {
      const restantes = { ...actuales }
      for (const km of kilometrajesPermitidos) delete restantes[clavePuntaje(km, puesto)]
      return restantes
    })
    setErrorPuntaje('')
  }

  const quitarDistancia = (km: number) => {
    setDistancias((actuales) => actuales.filter((item) => item !== km))
    setCeldas((actuales) => {
      const restantes = { ...actuales }
      for (const puesto of puestos) delete restantes[clavePuntaje(km, puesto)]
      return restantes
    })
    setErrorPuntaje('')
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
        <p className="text-secondary small mb-0">Registrá temporadas y consultá el historial guardado en este navegador.</p>
      </header>

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <h2 className="h6 fw-bold mb-0">Temporadas registradas</h2>
        <Button variant="success" size="sm" className="d-inline-flex align-items-center gap-2 fw-semibold" onClick={() => abrirFormulario()}>
          <Plus size={14} aria-hidden="true" /> Nuevo Grand Prix
        </Button>
      </div>

      <Card className="border rounded-3 overflow-hidden">
        {circuitos.length === 0 ? (
          <Card.Body className="text-center text-secondary py-5">Todavía no hay temporadas registradas.</Card.Body>
        ) : (
          <div className="table-responsive">
            <Table hover className="align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th scope="col" className="px-3 py-3">Año</th>
                  <th scope="col">Grand Prix</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Regla de puntaje</th>
                  <th scope="col" className="text-end pe-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {[...circuitos].sort((a, b) => b.year - a.year).map((circuito) => (
                  <tr key={circuito.id}>
                    <td className="px-3 py-3 fw-semibold">{circuito.year}</td>
                    <td>{circuito.name}</td>
                    <td><Badge bg={circuito.status === 'Activo' ? 'success' : 'secondary'}>{circuito.status}</Badge></td>
                    <td>{circuito.pointsRule}</td>
                    <td className="text-end pe-3 text-nowrap">
                      <Link className="btn btn-outline-secondary btn-sm me-2" to={`/clasificador/grand-prix/${encodeURIComponent(circuito.id)}`} aria-label={`Ver clasificación de ${circuito.name}`}>
                        <Eye size={14} aria-hidden="true" />
                      </Link>
                      <Button variant="outline-secondary" size="sm" className="me-2" aria-label={`Editar ${circuito.name}`} onClick={() => abrirFormulario(circuito)}>
                        <Pencil size={14} aria-hidden="true" />
                      </Button>
                      <Button variant="outline-danger" size="sm" aria-label={`Eliminar ${circuito.name}`} onClick={() => { setError(''); setPorEliminar(circuito) }}>
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card>

      <Modal show={Boolean(formulario)} onHide={() => setFormulario(null)} centered scrollable size="lg">
        {formulario && (
          <Form className="d-flex flex-column overflow-hidden" onSubmit={(event) => { event.preventDefault(); guardar() }}>
            <Modal.Header closeButton>
              <Modal.Title className="h5">{circuitos.some((item) => item.id === formulario.id) ? 'Editar Grand Prix' : 'Nuevo Grand Prix'}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="d-grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
              {error && <Alert variant="danger" role="alert" className="mb-0">{error}</Alert>}
              <Form.Group controlId="grand-prix-nombre">
                <Form.Label>Nombre</Form.Label>
                <Form.Control required value={formulario.name} onChange={(event) => setFormulario({ ...formulario, name: event.target.value })} />
              </Form.Group>
              <Form.Group controlId="grand-prix-anio">
                <Form.Label>Año</Form.Label>
                <Form.Control
                  required type="number" min={1} max={9999}
                  value={formulario.year || ''}
                  isInvalid={Boolean(errorAnio)}
                  aria-describedby={errorAnio ? 'grand-prix-error-anio' : undefined}
                  onChange={(event) => {
                    setFormulario({ ...formulario, year: Number(event.target.value) })
                    setErrorAnio('')
                  }}
                />
                {errorAnio && <Form.Control.Feedback id="grand-prix-error-anio" type="invalid" role="alert">{errorAnio}</Form.Control.Feedback>}
              </Form.Group>
              <Form.Group controlId="grand-prix-estado">
                <Form.Label>Estado</Form.Label>
                <Form.Select value={formulario.status} onChange={(event) => setFormulario({ ...formulario, status: event.target.value as GrandPrixCircuit['status'] })}>
                  {estados.map((estado) => <option key={estado}>{estado}</option>)}
                </Form.Select>
              </Form.Group>
              <Form.Group controlId="grand-prix-regla">
                <Form.Label>Regla de puntaje</Form.Label>
                <Form.Select value={formulario.pointsRule} onChange={(event) => setFormulario({ ...formulario, pointsRule: event.target.value })}>
                  {reglas.map((regla) => <option key={regla}>{regla}</option>)}
                </Form.Select>
              </Form.Group>
              <section aria-labelledby="grand-prix-tabla-puntajes">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                  <h2 id="grand-prix-tabla-puntajes" className="h6 fw-bold mb-0">Puntos por distancia</h2>
                  <div className="d-flex flex-wrap gap-2">
                    {!puestos.includes(0) && (
                      <Button variant="outline-secondary" size="sm" type="button" onClick={() => setPuestos([0, ...puestos])}>
                        Agregar puntos por finalizar
                      </Button>
                    )}
                    <Button
                      variant="outline-success" size="sm" type="button"
                      className="d-inline-flex align-items-center gap-2"
                      onClick={() => {
                        let puesto = 1
                        while (puestos.includes(puesto)) puesto += 1
                        setPuestos([...puestos, puesto].sort((a, b) => a - b))
                      }}
                    >
                      <Plus size={14} aria-hidden="true" /> Agregar puesto
                    </Button>
                  </div>
                </div>
                <p className="small text-secondary mb-2">Dejá vacías las celdas donde no quieras asignar puntos.</p>
                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                  <Form.Select
                    size="sm" className="w-auto"
                    aria-label="Distancia para agregar"
                    value={distanciaNueva ?? ''}
                    disabled={distanciaNueva === undefined}
                    onChange={(event) => setDistanciaElegida(Number(event.target.value))}
                  >
                    {distanciaNueva === undefined && <option value="">Todas las distancias agregadas</option>}
                    {distanciasDisponibles.map((km) => <option key={km} value={km}>{km} km</option>)}
                  </Form.Select>
                  <Button
                    variant="outline-success" size="sm" type="button"
                    className="d-inline-flex align-items-center gap-2"
                    disabled={distanciaNueva === undefined}
                    onClick={() => {
                      if (distanciaNueva === undefined) return
                      setDistancias([...distancias, distanciaNueva].sort((a, b) => a - b))
                      setDistanciaElegida(null)
                    }}
                  >
                    <Plus size={14} aria-hidden="true" /> Agregar distancia
                  </Button>
                </div>
                {errorPuntaje && <Alert variant="danger" role="alert">{errorPuntaje}</Alert>}
                {distanciasAnteriores.map((km) => (
                  <Alert key={km} variant="warning" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div>
                      <div>{km} km se configuró antes de limitar las distancias a 5, 10, 21 y 42 km.</div>
                      <small>
                        {formulario.puntajes?.filter((fila) => fila.kilometraje === km)
                          .map(({ puesto, puntos }) => `${nombrePuesto(puesto)}: ${puntos} pts`).join(' · ')}
                      </small>
                    </div>
                    <Button variant="outline-danger" size="sm" type="button" onClick={() => {
                      setDistanciasAnteriores((actuales) => actuales.filter((item) => item !== km))
                      setErrorPuntaje('')
                    }}>
                      Quitar {km} km
                    </Button>
                  </Alert>
                ))}
                <div className="table-responsive" role="region" aria-label="Tabla editable de puntajes" tabIndex={0}>
                  <Table bordered className="align-middle small mb-0">
                    <thead className="table-light">
                      <tr>
                        <th scope="col" className="text-nowrap">Distancia</th>
                        {puestos.map((puesto) => (
                          <th key={puesto} scope="col">
                            <div className="d-flex align-items-center justify-content-between gap-2 text-nowrap">
                              {nombrePuesto(puesto)}
                              <Button
                                variant="outline-secondary" size="sm" type="button"
                                aria-label={`Quitar ${nombrePuesto(puesto).toLowerCase()}`}
                                onClick={() => quitarPuesto(puesto)}
                              >
                                <Trash2 size={12} aria-hidden="true" />
                              </Button>
                            </div>
                          </th>
                        ))}
                        <th scope="col" className="text-end">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {distancias.length === 0 && (
                        <tr>
                          <td colSpan={puestos.length + 2} className="text-secondary text-center py-3">
                            Agregá una distancia para configurar sus puntajes.
                          </td>
                        </tr>
                      )}
                      {distancias.map((km) => (
                        <tr key={km}>
                          <th scope="row" className="table-light text-nowrap">{km} km</th>
                          {puestos.map((puesto) => {
                            const clave = clavePuntaje(km, puesto)
                            return (
                              <td key={puesto}>
                                <Form.Control
                                  size="sm" type="number" min={0} step={1}
                                  aria-label={`Puntos de ${nombrePuesto(puesto).toLowerCase()} en ${km} km`}
                                  value={celdas[clave] ?? ''}
                                  onChange={(event) => {
                                    const valor = event.target.value
                                    setCeldas((actuales) => ({ ...actuales, [clave]: valor }))
                                    setErrorPuntaje('')
                                  }}
                                />
                              </td>
                            )
                          })}
                          <td className="text-end">
                            <Button
                              variant="outline-secondary" size="sm" type="button"
                              aria-label={`Quitar distancia de ${km} km`}
                              onClick={() => quitarDistancia(km)}
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              </section>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="outline-secondary" onClick={() => setFormulario(null)}>Cancelar</Button>
              <Button variant="success" type="submit" disabled={!formulario.name.trim()}>Guardar</Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>

      <Modal show={Boolean(porEliminar)} onHide={() => setPorEliminar(null)} centered>
        <Modal.Header closeButton><Modal.Title className="h5">Eliminar Grand Prix</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" role="alert">{error}</Alert>}
          ¿Querés eliminar {porEliminar?.name} del historial?
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setPorEliminar(null)}>Cancelar</Button>
          <Button variant="danger" onClick={eliminar}>Eliminar</Button>
        </Modal.Footer>
      </Modal>
    </Container>
  )
}
