//frontend/src/pages/certificados/Certificates.tsx
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useRecargaEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_CERTIFICADOS } from '../../utils/tablasEnVivo'
import { Check, Copy, Eye, FilePenLine, Plus, Save, Trash2, X } from 'lucide-react'
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, ListGroup, Modal, Nav, Row, Spinner } from 'react-bootstrap'
import { crearPlantillaNueva, dynamicFields, fuentes, type Bloque, type CertificateTemplate } from './certificateData'
import BloquesEditor from '../../components/certificados/BloquesEditor'
import CertificateCanvas, { type ModoVista } from '../../components/certificados/CertificateCanvas'
import ConfirmacionModal from '../../components/modales/ConfirmacionModal'
import { ApiError } from '../../services/apiService'
import { activarPlantilla, actualizarPlantilla, crearPlantilla, eliminarPlantilla, listarPlantillas } from '../../services/plantillasCertificadoService'
import { plantillaCertificadoSchema } from '../../schemas/plantillaCertificadoSchema'
import { validar } from '../../utils/validar'

const textoError = (error: unknown, defecto: string) =>
  error instanceof ApiError ? error.message : defecto

const estiloPestanas = { '--bs-nav-pills-link-active-bg': 'var(--bs-success)' } as CSSProperties

function Interruptor({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (valor: boolean) => void }) {
  return (
    <Form.Check type="switch" id={id} className="small mb-2">
      <Form.Check.Input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        style={checked ? { backgroundColor: 'var(--bs-success)', borderColor: 'var(--bs-success)' } : undefined}
      />
      <Form.Check.Label>{label}</Form.Check.Label>
    </Form.Check>
  )
}

type Props = { onEditorChange: (editing: boolean) => void }

/** Alterna entre ver el certificado con los campos resaltados o con datos de ejemplo */
function SelectorVista({ modo, onChange }: { modo: ModoVista; onChange: (modo: ModoVista) => void }) {
  return (
    <ButtonGroup size="sm" aria-label="Qué mostrar en el certificado">
      <Button variant={modo === 'campos' ? 'success' : 'outline-secondary'} onClick={() => onChange('campos')}>
        Ver campos
      </Button>
      <Button variant={modo === 'ejemplo' ? 'success' : 'outline-secondary'} onClick={() => onChange('ejemplo')}>
        Ver con datos de ejemplo
      </Button>
    </ButtonGroup>
  )
}

function AclaracionVista({ modo }: { modo: ModoVista }) {
  return (
    <p className="small text-secondary text-center mt-3 mb-0">
      {modo === 'campos'
        ? 'Lo resaltado con línea punteada son campos: se completan solos con los datos de cada corredor.'
        : 'Estos datos son inventados, solo para mostrar cómo queda. En cada certificado real se reemplazan por los del corredor.'}
    </p>
  )
}

/** Lista de campos dinámicos con su código y un ejemplo; el código se puede copiar para usarlo en un texto */
function ListaCampos({ compacta = false }: { compacta?: boolean }) {
  const [copiado, setCopiado] = useState<string | null>(null)

  const copiar = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token)
      setCopiado(token)
      window.setTimeout(() => setCopiado((actual) => (actual === token ? null : actual)), 1500)
    } catch {
      // Sin portapapeles disponible: el código igual se ve y se puede escribir a mano
    }
  }

  return (
    <ListGroup variant="flush" className="small">
      {dynamicFields.map((campo) => (
        <ListGroup.Item key={campo.id} className="px-0">
          <div className="d-flex justify-content-between align-items-center gap-2">
            <span className="fw-semibold">{campo.label}</span>
            <Button
              variant="link"
              size="sm"
              className="p-0 text-decoration-none d-inline-flex align-items-center gap-1"
              title="Copiar código"
              onClick={() => copiar(campo.token)}
            >
              <code>{campo.token}</code>
              {copiado === campo.token ? <Check size={12} aria-label="Copiado" /> : <Copy size={12} aria-hidden="true" />}
            </Button>
          </div>
          {!compacta && <div className="text-secondary">Por ejemplo: {campo.example}</div>}
        </ListGroup.Item>
      ))}
    </ListGroup>
  )
}

function TemplateManager({ onEdit }: { onEdit: (template: CertificateTemplate) => void }) {
  const [templates, setTemplates] = useState<CertificateTemplate[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [porEliminar, setPorEliminar] = useState<CertificateTemplate | null>(null)
  const [modo, setModo] = useState<ModoVista>('campos')
  const [vistaPrevia, setVistaPrevia] = useState(false)
  const [modoModal, setModoModal] = useState<ModoVista>('ejemplo')

  const cargar = useCallback(async () => {
    try {
      const lista = await listarPlantillas()
      setTemplates(lista)
      setSelectedId((actual) =>
        lista.some((item) => item.id === actual) ? actual : (lista.find((item) => item.active) ?? lista[0])?.id ?? null,
      )
    } catch (e) {
      setError(textoError(e, 'No se pudieron cargar las plantillas.'))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  // La lista de plantillas se actualiza sola (cargar no muestra la ruedita después de la primera vez)
  useRecargaEnVivo(TABLAS_CERTIFICADOS, cargar)

  const selected = templates.find((item) => item.id === selectedId) ?? null

  const ejecutar = async (accion: () => Promise<unknown>, mensajeError: string) => {
    setProcesando(true)
    setError(null)
    try {
      await accion()
      await cargar()
    } catch (e) {
      setError(textoError(e, mensajeError))
    } finally {
      setProcesando(false)
    }
  }

  const confirmarEliminacion = async () => {
    if (!porEliminar) return
    const plantilla = porEliminar
    setPorEliminar(null)
    await ejecutar(() => eliminarPlantilla(plantilla.id), 'No se pudo eliminar la plantilla.')
  }

  const abrirVistaPrevia = () => {
    setModoModal('ejemplo')
    setVistaPrevia(true)
  }

  const date = selected
    ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(selected.updatedAt))
    : ''

  return (
    <div className="p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <div>
          <h1 className="h3 fw-bold mb-1">Plantillas de Certificados</h1>
          <p className="small text-secondary mb-0">Diseñá cómo se ve el certificado que reciben los corredores.</p>
        </div>
        <Button variant="success" size="lg" onClick={() => onEdit(crearPlantillaNueva())}>
          <Plus size={18} className="me-1" /> Nueva plantilla
        </Button>
      </div>

      {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}

      {cargando ? (
        <div className="text-center py-5"><Spinner animation="border" /></div>
      ) : !selected ? (
        <Alert variant="info">Todavía no hay plantillas. Creá la primera con “Nueva plantilla”.</Alert>
      ) : (
        <Row className="g-3">
          <Col xs={12} lg={8} xl={9}>
            <Card as="section" className="shadow-sm">
              <Card.Header className="d-flex flex-wrap justify-content-between align-items-center gap-2 bg-white">
                <div>
                  <b>{selected.name}</b>
                  {selected.active && (
                    <Badge pill bg="success-subtle" text="success-emphasis" className="ms-2">EN USO</Badge>
                  )}
                  <small className="d-block text-secondary">Última modificación: {date}</small>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {!selected.active && (
                    <Button
                      variant="outline-success"
                      size="sm"
                      disabled={procesando}
                      onClick={() => ejecutar(() => activarPlantilla(selected.id), 'No se pudo activar la plantilla.')}
                    >
                      Usar esta plantilla
                    </Button>
                  )}
                  <Button variant="outline-secondary" size="sm" onClick={abrirVistaPrevia}>
                    <Eye size={13} className="me-1" /> Vista previa
                  </Button>
                  <Button variant="outline-success" size="sm" onClick={() => onEdit(selected)}>
                    <FilePenLine size={13} className="me-1" /> Editar
                  </Button>
                </div>
              </Card.Header>

              <Card.Body>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <Card.Title as="h2" className="h6 fw-bold mb-0">Así se ve el certificado</Card.Title>
                  <SelectorVista modo={modo} onChange={setModo} />
                </div>
                <div className="bg-body-tertiary border rounded p-3">
                  <CertificateCanvas template={selected} modo={modo} />
                </div>
                <AclaracionVista modo={modo} />
              </Card.Body>
            </Card>
          </Col>

          <Col xs={12} lg={4} xl={3}>
            <div className="d-flex flex-column gap-3">
              <Card as="section" className="shadow-sm">
                <Card.Body>
                  <Card.Title as="h2" className="h6 fw-bold">Campos que se completan solos</Card.Title>
                  <Card.Text className="small text-secondary">
                    Cada certificado reemplaza estos campos por los datos del corredor. Podés copiar un código para usarlo en un texto del pie.
                  </Card.Text>
                  <ListaCampos />
                </Card.Body>
              </Card>

              <Card as="section" className="shadow-sm">
                <Card.Body>
                  <Card.Title as="h2" className="h6 fw-bold mb-3">Mis Plantillas</Card.Title>
                  <ListGroup>
                    {templates.map((template) => {
                      const noSePuedeEliminar = template.active || templates.length === 1
                      return (
                        <ListGroup.Item
                          key={template.id}
                          variant={selectedId === template.id ? 'success' : undefined}
                          className="d-flex align-items-center gap-2"
                        >
                          <Button
                            variant="link"
                            className="flex-grow-1 p-0 text-start text-decoration-none text-body"
                            onClick={() => setSelectedId(template.id)}
                          >
                            <span className="d-block fw-bold small">{template.name}</span>
                            <span className="d-block small text-secondary">{template.active ? 'En uso' : 'Sin usar'}</span>
                            <small className="text-secondary">
                              {selectedId === template.id ? 'Seleccionada' : 'Ver esta plantilla'}
                            </small>
                          </Button>
                          <Button
                            variant="outline-danger"
                            className="d-inline-flex align-items-center justify-content-center p-0 flex-shrink-0"
                            style={{ width: 40, height: 40 }}
                            aria-label={`Eliminar ${template.name}`}
                            title={noSePuedeEliminar ? 'No se puede eliminar la plantilla en uso ni la última plantilla' : 'Eliminar plantilla'}
                            disabled={noSePuedeEliminar || procesando}
                            onClick={() => setPorEliminar(template)}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </Button>
                        </ListGroup.Item>
                      )
                    })}
                  </ListGroup>
                </Card.Body>
              </Card>
            </div>
          </Col>
        </Row>
      )}

      <Modal show={vistaPrevia && selected !== null} onHide={() => setVistaPrevia(false)} size="xl" centered>
        <Modal.Header closeButton>
          <Modal.Title as="h2" className="h5 mb-0">Vista previa: {selected?.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-body-tertiary">
          <div className="d-flex justify-content-center mb-3">
            <SelectorVista modo={modoModal} onChange={setModoModal} />
          </div>
          {selected && <CertificateCanvas template={selected} modo={modoModal} maxWidth={980} />}
          <AclaracionVista modo={modoModal} />
        </Modal.Body>
      </Modal>

      <ConfirmacionModal
        show={porEliminar !== null}
        titulo="¿Está seguro de que desea eliminar esta plantilla?"
        descripcion="La plantilla se eliminará completamente del sistema."
        textoConfirmar="Eliminar"
        onConfirmar={confirmarEliminacion}
        onCancelar={() => setPorEliminar(null)}
      />
    </div>
  )
}

/** Un color con su nombre y qué parte del certificado pinta */
function CampoColor({ id, titulo, ayuda, valor, onChange }: { id: string; titulo: string; ayuda: string; valor: string; onChange: (valor: string) => void }) {
  return (
    <div className="d-flex align-items-center gap-3 mb-3">
      <Form.Control
        id={id}
        type="color"
        className="form-control-color flex-shrink-0"
        value={valor}
        aria-label={titulo}
        onChange={(event) => onChange(event.target.value)}
      />
      <label htmlFor={id} className="mb-0">
        <span className="d-block fw-bold small">{titulo}</span>
        <span className="d-block small text-secondary">{ayuda}</span>
      </label>
    </div>
  )
}

type Pestana = 'diseno' | 'bloques' | 'campos'

function CertificateEditor({ initial, onClose }: { initial: CertificateTemplate; onClose: () => void }) {
  const [template, setTemplate] = useState(initial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pestana, setPestana] = useState<Pestana>('diseno')
  const [modo, setModo] = useState<ModoVista>('campos')
  const validacion = validar(plantillaCertificadoSchema, template)
  const errorNombre = validacion.errores.name
  const errorEnBloques = Object.keys(validacion.errores).some((k) => k.startsWith('blocks'))

  const setStyle = <K extends keyof CertificateTemplate['style']>(key: K, value: CertificateTemplate['style'][K]) =>
    setTemplate((current) => ({ ...current, style: { ...current.style, [key]: value } }))
  const setBloques = (blocks: Bloque[]) => setTemplate((current) => ({ ...current, blocks }))

  const guardar = async () => {
    if (!validacion.ok) return
    setGuardando(true)
    setError(null)
    try {
      if (template.id) await actualizarPlantilla(template)
      else await crearPlantilla(template)
      onClose()
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar la plantilla.'))
      setGuardando(false)
    }
  }

  return (
    <div className="d-flex flex-column">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 bg-white border-bottom px-4 py-3">
        <h1 className="h4 fw-bold mb-0">{template.id ? 'Editar' : 'Nueva'} Plantilla de Certificado</h1>
        <div className="d-flex align-items-center gap-2">
          {!validacion.ok && !errorNombre && errorEnBloques && (
            <small className="text-danger">Completá los textos de “Firmas y textos”.</small>
          )}
          <Button variant="outline-secondary" size="lg" disabled={guardando} onClick={onClose}>
            <X size={16} className="me-1" /> Cancelar
          </Button>
          <Button variant="success" size="lg" disabled={guardando || !validacion.ok} onClick={guardar}>
            {guardando ? <Spinner size="sm" className="me-1" /> : <Save size={16} className="me-1" />} Guardar Cambios
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger" className="m-3 mb-0">{error}</Alert>}

      <Row className="g-0">
        <Col as="aside" xs={12} lg={5} xl={4} className="bg-white border-end p-3">
          <Nav variant="pills" fill className="mb-3 small" style={estiloPestanas} activeKey={pestana} onSelect={(k) => k && setPestana(k as Pestana)}>
            <Nav.Item><Nav.Link eventKey="diseno">Diseño</Nav.Link></Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="bloques">
                Firmas y textos
                {template.blocks.length > 0 && <Badge bg="light" text="dark" pill className="ms-1">{template.blocks.length}</Badge>}
              </Nav.Link>
            </Nav.Item>
            <Nav.Item><Nav.Link eventKey="campos">Campos</Nav.Link></Nav.Item>
          </Nav>

          {pestana === 'diseno' && (
            <div>
              <Form.Group className="mb-4" controlId="certificate-name">
                <Form.Label className="small fw-bold">Nombre de la plantilla</Form.Label>
                <Form.Control
                  size="sm"
                  maxLength={100}
                  value={template.name}
                  isInvalid={!!errorNombre}
                  onChange={(event) => setTemplate((current) => ({ ...current, name: event.target.value }))}
                />
                <Form.Control.Feedback type="invalid">{errorNombre}</Form.Control.Feedback>
              </Form.Group>

              <h2 className="h6 fw-bold mb-3">Colores</h2>
              <CampoColor
                id="color-principal"
                titulo="Color principal"
                ayuda="Títulos, nombre del corredor, líneas de firma y marca de agua."
                valor={template.style.primaryColor}
                onChange={(v) => setStyle('primaryColor', v)}
              />
              <CampoColor
                id="color-detalle"
                titulo="Color de detalle"
                ayuda="Marco del certificado y raya decorativa bajo el título."
                valor={template.style.secondaryColor}
                onChange={(v) => setStyle('secondaryColor', v)}
              />
              <CampoColor
                id="color-fondo"
                titulo="Color de fondo"
                ayuda="Color de la hoja."
                valor={template.style.backgroundColor}
                onChange={(v) => setStyle('backgroundColor', v)}
              />

              <Form.Group className="mb-4" controlId="certificate-font">
                <Form.Label className="small fw-bold">Tipografía general</Form.Label>
                <Form.Select size="sm" value={template.style.fontFamily} onChange={(event) => setStyle('fontFamily', event.target.value)}>
                  {fuentes.map((f) => <option key={f.valor} value={f.valor}>{f.etiqueta}</option>)}
                </Form.Select>
              </Form.Group>

              <h2 className="h6 fw-bold mb-2">Detalles</h2>
              <Interruptor
                id="certificate-rounded"
                label="Esquinas redondeadas"
                checked={template.style.rounded}
                onChange={(valor) => setStyle('rounded', valor)}
              />
              <Interruptor
                id="certificate-shadows"
                label="Sombra suave alrededor de la hoja"
                checked={template.style.shadows}
                onChange={(valor) => setStyle('shadows', valor)}
              />
              <Interruptor
                id="certificate-watermark"
                label="Marca de agua"
                checked={template.style.watermark}
                onChange={(valor) => setStyle('watermark', valor)}
              />
              {template.style.watermark && (
                <Form.Group controlId="certificate-watermark-text" className="ms-4">
                  <Form.Label className="small text-secondary mb-1">Texto que se ve de fondo, en diagonal</Form.Label>
                  <Form.Control
                    size="sm"
                    maxLength={30}
                    placeholder="CAP"
                    value={template.style.watermarkText}
                    isInvalid={!!validacion.errores['style.watermarkText']}
                    onChange={(event) => setStyle('watermarkText', event.target.value)}
                  />
                </Form.Group>
              )}
            </div>
          )}

          {pestana === 'bloques' && (
            <BloquesEditor bloques={template.blocks} estilo={template.style} errores={validacion.errores} onChange={setBloques} />
          )}

          {pestana === 'campos' && (
            <div>
              <p className="small text-secondary">
                Son datos que cambian en cada certificado. El nombre, la carrera, la distancia, el puesto y el tiempo ya están en el
                cuerpo del certificado. Si querés usarlos también en un texto del pie, escribí el código tal cual (o copialo con un clic).
              </p>
              <ListaCampos />
            </div>
          )}
        </Col>

        <Col as="section" xs={12} lg={7} xl={8} className="bg-body-tertiary p-4">
          <div className="sticky-top" style={{ top: 12 }}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h2 className="h6 fw-bold mb-0">Vista previa en vivo</h2>
              <SelectorVista modo={modo} onChange={setModo} />
            </div>
            <CertificateCanvas template={template} modo={modo} />
            <AclaracionVista modo={modo} />
          </div>
        </Col>
      </Row>
    </div>
  )
}

export default function Certificates({ onEditorChange }: Props) {
  const [editing, setEditing] = useState<CertificateTemplate | null>(null)
  const openEditor = (template: CertificateTemplate) => { setEditing(template); onEditorChange(true) }
  const closeEditor = () => { setEditing(null); onEditorChange(false) }
  return editing ? <CertificateEditor initial={editing} onClose={closeEditor} /> : <TemplateManager onEdit={openEditor} />
}