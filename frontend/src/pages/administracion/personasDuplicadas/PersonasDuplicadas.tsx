//frontend/src/pages/administracion/personasDuplicadas/PersonasDuplicadas.tsx
import { useEffect, useState } from 'react'
import { useVersionEnVivo } from '../../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../../utils/tablasEnVivo'
import { useNavigate } from 'react-router-dom'
import { Alert, Badge, Button, Card, Container, Table } from 'react-bootstrap'
import { ArrowLeft, GitMerge } from 'lucide-react'
import type { DniDuplicado } from '../../../types/personaFusion'
import { listarDnisDuplicados } from '../../../services/personaFusionService'

const celda = 'px-3 py-3'

function PersonasDuplicadas() {
  const navigate = useNavigate()
  const [duplicados, setDuplicados] = useState<DniDuplicado[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Se actualiza sola: por ejemplo, cuando la sincronización trae o resuelve un duplicado
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    let activo = true
    const silenciosa = esRecargaEnVivo()

    listarDnisDuplicados()
      .then((datos) => { if (activo) setDuplicados(datos) })
      .catch((e) => {
        if (activo && !silenciosa) setError(e instanceof Error ? e.message : 'No se pudieron cargar las personas duplicadas')
      })
      .finally(() => { if (activo) setCargando(false) })

    return () => { activo = false }
  }, [versionEnVivo, esRecargaEnVivo])

  return (
    <Container fluid as="main" className="p-4 min-vh-100">
      <Button
        type="button"
        variant="link"
        className="p-0 mb-3 text-secondary d-inline-flex align-items-center gap-1"
        onClick={() => navigate('/administrador/configuraciones')}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Volver a Administración
      </Button>

      <header className="mb-4">
        <h1 className="h2 fw-bold mb-1">Personas duplicadas</h1>
        <p className="text-secondary small mb-0">
          Personas que comparten DNI tras una sincronización. Revíselas y fusiónelas para que el historial
          quede en una sola.
        </p>
      </header>

      <Card className="border rounded-3 overflow-hidden">
        <div className="table-responsive">
          <Table hover className="align-middle mb-0 small">
            <thead className="table-light">
              <tr>
                <th className={`${celda} fw-semibold text-body-secondary`}>DNI</th>
                <th className={`${celda} fw-semibold text-body-secondary`}>Personas</th>
                <th className={`${celda} fw-semibold text-body-secondary text-end`}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando && (
                <tr>
                  <td colSpan={3} className="text-center py-4">
                    <span className="spinner-border spinner-border-sm" role="status" aria-label="Cargando" />
                  </td>
                </tr>
              )}

              {!cargando && error && (
                <tr>
                  <td colSpan={3} className="p-0">
                    <Alert variant="danger" className="m-3">{error}</Alert>
                  </td>
                </tr>
              )}

              {!cargando && !error && duplicados.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-center text-secondary py-4">
                    No hay personas duplicadas.
                  </td>
                </tr>
              )}

              {!cargando && !error && duplicados.map(({ dni, cantidad }) => (
                <tr key={dni}>
                  <td className={`${celda} fw-semibold`}>{dni}</td>
                  <td className={celda}>
                    <Badge pill bg="warning-subtle" text="warning-emphasis">{cantidad} registros</Badge>
                  </td>
                  <td className={`${celda} text-end`}>
                    <Button
                      type="button"
                      variant="outline-primary"
                      size="sm"
                      className="d-inline-flex align-items-center gap-2"
                      onClick={() => navigate(`/administrador/configuraciones/personas-duplicadas/${dni}`)}
                    >
                      <GitMerge size={14} aria-hidden="true" />
                      Revisar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>
    </Container>
  )
}

export default PersonasDuplicadas