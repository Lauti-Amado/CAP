//frontend/src/pages/administracion/ConfiguracionRfid.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Cpu, Power, Save } from 'lucide-react'
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ApiError } from '../../services/apiService'
import { guardarConfiguracionRfid, obtenerConfiguracionRfid } from '../../services/rfidService'
import { configuracionRfidSchema, type ConfiguracionRfidForm } from '../../schemas/rfidSchema'
import { useEstadoRfid } from '../../hooks/useEstadoRfid'
import EstadoLectorRfid from '../../components/rfid/EstadoLectorRfid'
import type { ConfiguracionRfid as ConfiguracionRfidApi } from '../../types/rfid'

const aFormulario = (c: ConfiguracionRfidApi): ConfiguracionRfidForm => ({
  host: c.cloudbox.host ?? '',
  puerto: c.cloudbox.puerto,
  codigoLector: c.codigoLector,
  bounceSegundos: c.bounceSegundos,
  lecturasMinimas: c.lecturasMinimas,
  minutosSinLecturas: c.minutosSinLecturas,
})

const aApi = (f: ConfiguracionRfidForm): ConfiguracionRfidApi => ({
  cloudbox: { host: f.host || null, puerto: f.puerto },
  codigoLector: f.codigoLector,
  bounceSegundos: f.bounceSegundos,
  lecturasMinimas: f.lecturasMinimas,
  minutosSinLecturas: f.minutosSinLecturas,
})

type Campo = {
  nombre: Exclude<keyof ConfiguracionRfidForm, 'host'>
  etiqueta: string
  ayuda: string
}

const PARAMETROS: Campo[] = [
  { nombre: 'bounceSegundos', etiqueta: 'Bounce time (segundos)', ayuda: 'Lecturas del mismo chip dentro de este lapso son una sola pasada. Lo aplica la CloudBox. Provisorio: 5.' },
  { nombre: 'lecturasMinimas', etiqueta: 'Lecturas mínimas por pasada', ayuda: 'Una pasada con menos lecturas se descarta como lectura falsa. Provisorio: 1 (no descarta nada).' },
  { nombre: 'minutosSinLecturas', etiqueta: 'Minutos sin lecturas', ayuda: 'Una antena que no leyó en este lapso se muestra en gris.' },
  { nombre: 'codigoLector', etiqueta: 'Código del lector', ayuda: 'Identifica a esta CloudBox. Cambialo solo si hay más de una.' },
]

// Configuración RFID de esta notebook (rfid.json, docs/rfid/cloudbox.md). Guardar vuelve a conectar con la CloudBox.
function ConfiguracionRfid() {
  const navigate = useNavigate()
  const { estado, setEstado } = useEstadoRfid()
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ConfiguracionRfidForm>({ resolver: zodResolver(configuracionRfidSchema) })

  useEffect(() => {
    let activo = true
    obtenerConfiguracionRfid()
      .then((configuracion) => { if (activo) reset(aFormulario(configuracion)) })
      .catch((e: unknown) => {
        if (activo) setError(e instanceof ApiError ? e.message : 'No se pudo cargar la configuración RFID.')
      })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [reset])

  const guardar = async (datos: ConfiguracionRfidForm) => {
    setError('')
    setGuardado(false)
    try {
      setEstado(await guardarConfiguracionRfid(aApi(datos)))
      setGuardado(true)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo guardar la configuración RFID.')
    }
  }

  // Sin dirección el lector queda apagado y la clasificación es manual
  const apagar = handleSubmit((datos) => {
    setValue('host', '')
    return guardar({ ...datos, host: '' })
  })

  if (cargando) {
    return (
      <Container fluid as="main" className="p-4">
        <Spinner animation="border" role="status" aria-label="Cargando" />
      </Container>
    )
  }

  return (
    <Container fluid as="main" className="p-4 min-vh-100">
      <header className="mb-4 d-flex flex-wrap justify-content-between align-items-start gap-3">
        <div>
          <h1 className="h2 fw-bold mb-1 d-flex align-items-center gap-2">
            <Cpu size={24} className="text-success" aria-hidden="true" />
            Configuración RFID
          </h1>
          <p className="text-secondary mb-0">
            Conexión con la CloudBox y parámetros de lectura de esta notebook. No se comparten con las otras notebooks.
          </p>
        </div>
        <Button variant="outline-secondary" className="d-inline-flex align-items-center gap-2" onClick={() => navigate('/administrador/configuraciones')}>
          <ArrowLeft size={16} aria-hidden="true" />
          Volver
        </Button>
      </header>

      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
      {guardado && (
        <Alert variant="success" dismissible onClose={() => setGuardado(false)}>
          Configuración guardada. {estado?.configurado ? 'Conectando con la CloudBox…' : 'El lector RFID quedó apagado: la clasificación es manual.'}
        </Alert>
      )}

      <Row className="g-4">
        <Col xs={12} lg={7}>
          <Card className="border shadow-sm">
            <Card.Body className="p-4">
              <Form onSubmit={handleSubmit(guardar)} noValidate>
                <h2 className="h5 fw-bold mb-3">CloudBox</h2>
                <Row className="g-3 mb-4">
                  <Col xs={12} md={8}>
                    <Form.Group controlId="rfidHost">
                      <Form.Label className="fw-semibold">Dirección IP</Form.Label>
                      <Form.Control placeholder="192.168.1.10" isInvalid={!!errors.host} {...register('host')} />
                      <Form.Text>Vacía, el lector queda apagado.</Form.Text>
                      <Form.Control.Feedback type="invalid">{errors.host?.message}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={12} md={4}>
                    <Form.Group controlId="rfidPuerto">
                      <Form.Label className="fw-semibold">Puerto</Form.Label>
                      <Form.Control type="number" isInvalid={!!errors.puerto} {...register('puerto', { valueAsNumber: true })} />
                      <Form.Text>Por defecto, 8080.</Form.Text>
                      <Form.Control.Feedback type="invalid">{errors.puerto?.message}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                </Row>

                <h2 className="h5 fw-bold mb-3">Parámetros de lectura</h2>
                <Row className="g-3 mb-4">
                  {PARAMETROS.map(({ nombre, etiqueta, ayuda }) => (
                    <Col xs={12} md={6} key={nombre}>
                      <Form.Group controlId={`rfid-${nombre}`}>
                        <Form.Label className="fw-semibold">{etiqueta}</Form.Label>
                        <Form.Control type="number" isInvalid={!!errors[nombre]} {...register(nombre, { valueAsNumber: true })} />
                        <Form.Text>{ayuda}</Form.Text>
                        <Form.Control.Feedback type="invalid">{errors[nombre]?.message}</Form.Control.Feedback>
                      </Form.Group>
                    </Col>
                  ))}
                </Row>

                <div className="d-flex flex-wrap gap-2 justify-content-end">
                  <Button type="button" variant="outline-danger" className="d-inline-flex align-items-center gap-2" disabled={isSubmitting} onClick={apagar}>
                    <Power size={16} aria-hidden="true" />
                    Apagar lector
                  </Button>
                  <Button type="submit" variant="success" className="d-inline-flex align-items-center gap-2" disabled={isSubmitting}>
                    {isSubmitting ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
                    Guardar y conectar
                  </Button>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} lg={5}>
          <Card className="border shadow-sm">
            <Card.Body className="p-4">
              <h2 className="h5 fw-bold mb-3">Estado</h2>
              <EstadoLectorRfid estado={estado} />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  )
}

export default ConfiguracionRfid