//frontend/src/pages/administracion/personasDuplicadas/DetalleDuplicado.tsx
import { useEffect, useState } from 'react'
import { useVersionEnVivo } from '../../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../../utils/tablasEnVivo'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Badge, Button, Card, Col, Container, Form, Row } from 'react-bootstrap'
import { ArrowLeft, ArrowLeftRight, GitMerge } from 'lucide-react'
import type {
  ConflictoFusion,
  InscripcionResumen,
  MotivoConflicto,
  PersonaDuplicada,
  ResolucionesInscripcion,
  VistaPreviaFusion,
} from '../../../types/personaFusion'
import { fusionarPersonas, obtenerDuplicado } from '../../../services/personaFusionService'
import ConfirmacionModal from '../../../components/modales/ConfirmacionModal'

const RUTA_LISTADO = '/administrador/configuraciones/personas-duplicadas'

// Conflictos que no se resuelven desde esta pantalla
const TEXTO_BLOQUEANTE: Partial<Record<MotivoConflicto, string>> = {
  AMBAS_TIENEN_USUARIO: 'Las dos personas tienen una cuenta de usuario.',
  AMBOS_SON_SOCIOS: 'Los dos corredores son socios.',
  CONTACTO_DE_EMERGENCIA_PROPIO: 'Un corredor figura como su propio contacto de emergencia.',
  INSCRIPCION_DESCARTADA_CON_DATOS: 'Una inscripción a descartar tiene kit, clasificación o certificado.',
}

const tieneDatos = (inscripcion: InscripcionResumen) =>
  inscripcion.tieneEntregaKit || inscripcion.tieneClasificacion || inscripcion.tieneCertificado

const fecha = (iso: string) => new Date(iso).toLocaleString('es-AR')

function describirInscripcion(inscripcion: InscripcionResumen): string {
  const partes = [`Estado: ${inscripcion.estado}`]
  if (inscripcion.tieneEntregaKit) partes.push('kit entregado')
  if (inscripcion.tieneClasificacion) partes.push('con clasificación')
  if (inscripcion.tieneCertificado) partes.push('con certificado')
  if (inscripcion.compra) {
    partes.push(inscripcion.compra.metodoPago === 'Pago_presencial' ? 'pago presencial' : 'pago web')
  }
  return partes.join(' · ')
}

function TarjetaPersona({ titulo, persona }: { titulo: string; persona: PersonaDuplicada }) {
  const { resumen } = persona
  return (
    <Card className="border rounded-3 h-100">
      <Card.Body>
        <Badge pill bg={titulo === 'Canónica' ? 'success' : 'secondary'} className="mb-2">{titulo}</Badge>
        <h2 className="h5 fw-bold mb-1">{persona.nombre} {persona.apellido}</h2>
        <p className="text-secondary small mb-3">
          Tel. {persona.telefono} · Creada el {fecha(persona.fechaHoraCreacion)}
        </p>
        <div className="d-flex flex-wrap gap-1 small">
          {resumen.usuarioId && <Badge pill bg="primary-subtle" text="primary-emphasis">Tiene cuenta</Badge>}
          {resumen.corredor && <Badge pill bg="info-subtle" text="info-emphasis">Corredor</Badge>}
          {resumen.corredor?.afiliacionId && <Badge pill bg="success-subtle" text="success-emphasis">Socio</Badge>}
          {!!resumen.corredor?.aptosMedicosIds.length && (
            <Badge pill bg="secondary-subtle" text="secondary-emphasis">
              {resumen.corredor.aptosMedicosIds.length} apto(s) médico(s)
            </Badge>
          )}
          {!!resumen.corredor?.inscripciones.length && (
            <Badge pill bg="secondary-subtle" text="secondary-emphasis">
              {resumen.corredor.inscripciones.length} inscripción(es)
            </Badge>
          )}
          {resumen.contactoDeCorredoresIds.length > 0 && (
            <Badge pill bg="secondary-subtle" text="secondary-emphasis">
              Contacto de emergencia de {resumen.contactoDeCorredoresIds.length}
            </Badge>
          )}
        </div>
      </Card.Body>
    </Card>
  )
}

function DetalleDuplicado() {
  const { dni = '' } = useParams<{ dni: string }>()
  const navigate = useNavigate()

  const [vista, setVista] = useState<VistaPreviaFusion | null>(null)
  const [par, setPar] = useState<{ canonicaId?: string; duplicadaId?: string }>({})
  const [resoluciones, setResoluciones] = useState<ResolucionesInscripcion>({})
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorFusion, setErrorFusion] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [fusionando, setFusionando] = useState(false)

  // Se actualiza sola si cambian los datos de las personas; lo que se eligió para cada inscripción no se pierde
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    let activo = true
    const silenciosa = esRecargaEnVivo()

    obtenerDuplicado(dni, par.canonicaId, par.duplicadaId)
      .then((datos) => { if (activo) setVista(datos) })
      .catch((e) => {
        if (activo && !silenciosa) setError(e instanceof Error ? e.message : 'No se pudo cargar la fusión')
      })
      .finally(() => { if (activo) setCargando(false) })

    return () => { activo = false }
  }, [dni, par, versionEnVivo, esRecargaEnVivo])

  const invertir = () => {
    if (!vista) return
    setResoluciones({})
    setErrorFusion(null)
    setError(null)
    setCargando(true)
    setPar({ canonicaId: vista.duplicada.id, duplicadaId: vista.canonica.id })
  }

  const confirmar = async () => {
    if (!vista) return
    setFusionando(true)
    setErrorFusion(null)
    try {
      await fusionarPersonas(dni, {
        canonicaId: vista.canonica.id,
        duplicadaId: vista.duplicada.id,
        resoluciones,
      })
      navigate(RUTA_LISTADO)
    } catch (e) {
      setConfirmando(false)
      setErrorFusion(e instanceof Error ? e.message : 'No se pudo fusionar')
    } finally {
      setFusionando(false)
    }
  }

  const nombreCarrera = (id: string) => vista?.carreras.find((c) => c.id === id)?.nombre ?? id
  const repetidas = vista?.conflictos.filter((c) => c.motivo === 'INSCRIPCION_REPETIDA_EN_CARRERA') ?? []
  const bloqueantes: ConflictoFusion[] = vista?.conflictos.filter((c) => c.motivo !== 'INSCRIPCION_REPETIDA_EN_CARRERA') ?? []
  const todasResueltas = repetidas.every((c) => resoluciones[c.detalle.idCarrera])
  const puedeFusionar = !!vista && bloqueantes.length === 0 && todasResueltas

  return (
    <Container fluid as="main" className="p-4 min-vh-100">
      <Button
        type="button"
        variant="link"
        className="p-0 mb-3 text-secondary d-inline-flex align-items-center gap-1"
        onClick={() => navigate(RUTA_LISTADO)}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Volver al listado
      </Button>

      <header className="mb-4">
        <h1 className="h2 fw-bold mb-1">Fusionar personas con DNI {dni}</h1>
        <p className="text-secondary small mb-0">
          La persona canónica se conserva y la duplicada se elimina, pasando todo su historial a la canónica.
          Por defecto es la más antigua.
        </p>
      </header>

      {cargando && !vista && (
        <div className="text-center py-5">
          <span className="spinner-border" role="status" aria-label="Cargando" />
        </div>
      )}

      {error && <Alert variant="danger">{error}</Alert>}
      {errorFusion && <Alert variant="danger">{errorFusion}</Alert>}

      {vista && (
        <>
          <Row className="g-3 mb-2 align-items-stretch">
            <Col xs={12} lg>
              <TarjetaPersona titulo="Canónica" persona={vista.canonica} />
            </Col>
            <Col xs={12} lg="auto" className="d-flex align-items-center justify-content-center">
              <Button
                type="button"
                variant="outline-secondary"
                size="sm"
                className="d-inline-flex align-items-center gap-2"
                disabled={cargando}
                onClick={invertir}
              >
                <ArrowLeftRight size={14} aria-hidden="true" />
                Invertir
              </Button>
            </Col>
            <Col xs={12} lg>
              <TarjetaPersona titulo="Duplicada" persona={vista.duplicada} />
            </Col>
          </Row>

          {bloqueantes.length > 0 && (
            <Alert variant="warning" className="mt-3">
              <Alert.Heading className="h6">Esta fusión no se puede hacer desde la aplicación</Alert.Heading>
              <ul className="mb-0">
                {bloqueantes.map((c, i) => (
                  <li key={`${c.motivo}-${i}`}>{TEXTO_BLOQUEANTE[c.motivo] ?? c.motivo}</li>
                ))}
              </ul>
            </Alert>
          )}

          {repetidas.length > 0 && (
            <section className="mt-4" aria-label="Inscripciones repetidas">
              <h2 className="h5 fw-bold">Inscripciones repetidas</h2>
              <p className="text-secondary small">
                Las dos personas están inscriptas a la misma carrera. Elija cuál se conserva: la otra se elimina
                y, si fue un pago presencial, se anula su compra y se repone el stock.
              </p>

              {repetidas.map((conflicto) => {
                const idCarrera = conflicto.detalle.idCarrera
                const deCanonica = vista.canonica.resumen.corredor?.inscripciones.find(
                  (i) => i.id === conflicto.detalle.inscripcionCanonicaId,
                )
                const deDuplicada = vista.duplicada.resumen.corredor?.inscripciones.find(
                  (i) => i.id === conflicto.detalle.inscripcionDuplicadaId,
                )
                if (!deCanonica || !deDuplicada) return null

                const opciones = [
                  { valor: 'canonica' as const, titulo: 'Conservar la de la canónica', conservada: deCanonica, descartada: deDuplicada },
                  { valor: 'duplicada' as const, titulo: 'Conservar la de la duplicada', conservada: deDuplicada, descartada: deCanonica },
                ]

                return (
                  <Card key={idCarrera} className="border rounded-3 mb-3">
                    <Card.Body>
                      <Card.Title as="h3" className="h6 fw-bold">{nombreCarrera(idCarrera)}</Card.Title>
                      {opciones.map(({ valor, titulo, conservada, descartada }) => {
                        const bloqueada = tieneDatos(descartada)
                        return (
                          <Form.Check
                            key={valor}
                            type="radio"
                            id={`${idCarrera}-${valor}`}
                            name={`resolucion-${idCarrera}`}
                            className="mb-2"
                            disabled={bloqueada}
                            checked={resoluciones[idCarrera] === valor}
                            onChange={() => setResoluciones((previas) => ({ ...previas, [idCarrera]: valor }))}
                            label={
                              <span>
                                <span className="fw-semibold">{titulo}</span>
                                {conflicto.detalle.sugerida === valor && (
                                  <Badge pill bg="info-subtle" text="info-emphasis" className="ms-2">Sugerida</Badge>
                                )}
                                <span className="d-block text-secondary small">
                                  Se conserva: {describirInscripcion(conservada)}
                                </span>
                                <span className="d-block text-secondary small">
                                  Se elimina: {describirInscripcion(descartada)}
                                </span>
                                {bloqueada && (
                                  <span className="d-block text-danger small">
                                    No se puede eliminar: tiene kit, clasificación o certificado.
                                  </span>
                                )}
                              </span>
                            }
                          />
                        )
                      })}
                    </Card.Body>
                  </Card>
                )
              })}
            </section>
          )}

          <div className="d-flex justify-content-end mt-4">
            <Button
              type="button"
              variant="primary"
              className="d-inline-flex align-items-center gap-2"
              disabled={!puedeFusionar || cargando}
              onClick={() => setConfirmando(true)}
            >
              <GitMerge size={16} aria-hidden="true" />
              Fusionar personas
            </Button>
          </div>

          <ConfirmacionModal
            show={confirmando}
            titulo="Fusionar personas"
            descripcion={`Se eliminará el registro duplicado de ${vista.duplicada.nombre} ${vista.duplicada.apellido} y todo su historial pasará a la persona canónica. Esta acción no se puede deshacer.`}
            textoConfirmar="Fusionar"
            iconoConfirmar={<GitMerge size={16} aria-hidden="true" />}
            cargando={fusionando}
            onConfirmar={confirmar}
            onCancelar={() => setConfirmando(false)}
          />
        </>
      )}
    </Container>
  )
}

export default DetalleDuplicado