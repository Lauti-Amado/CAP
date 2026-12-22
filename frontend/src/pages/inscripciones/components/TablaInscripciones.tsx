//frontend/src/pages/inscripciones/components/TablaInscripciones.tsx
import { useRef, type CSSProperties } from 'react'
import { Badge, Button, Card, Spinner, Table } from 'react-bootstrap'
import { ChevronLeft, ChevronRight, CircleAlert, Eye, PackageCheck } from 'lucide-react'
import type { InscripcionListadoDTO } from '../../../types/inscripcion'
import { useFilasVisibles } from '../../../hooks/useFilasVisibles'
import {
  ESTILO_MODALIDAD_DISTANCIA,
  PAGO_DETALLE,
  crearEstiloBadge,
  estadoVisibleKits,
  faltaRequisitoKit,
  formatearFechaNacimientoConEdad,
  type EstiloPillPersonalizado,
} from '../../../utils/inscripcion'

type TablaInscripcionesProps = {
  inscripciones: InscripcionListadoDTO[]
  cargando: boolean
  paginaActual: number
  totalPaginas: number
  total: number
  onCambiarPagina: (pagina: number) => void
  onVerDetalle: (inscripcionId: string) => void
  onDarKit: (dni: string) => void
  onCambiarFilasVisibles: (filas: number) => void
}

const estiloBadgeUsuario = {
  backgroundColor: '#f0fdfa',
  color: '#0f766e',
  '--bs-border-color': '#99f6e4',
  fontSize: '0.68rem',
  letterSpacing: '0.03em',
} as CSSProperties

const estiloBadgeSinUsuario = {
  backgroundColor: '#f3f4f6',
  color: '#6b7280',
  '--bs-border-color': '#d1d5db',
  fontSize: '0.68rem',
  letterSpacing: '0.03em',
} as CSSProperties

function CustomPillBadge({
  texto,
  estilo,
}: {
  texto: string
  estilo: EstiloPillPersonalizado
}) {
  return (
    <Badge
      pill
      bg=""
      className="fw-semibold px-3 py-1 border"
      style={crearEstiloBadge(estilo)}
    >
      {texto}
    </Badge>
  )
}

function TablaInscripciones({
  inscripciones,
  cargando,
  paginaActual,
  totalPaginas,
  total,
  onCambiarPagina,
  onVerDetalle,
  onDarKit,
  onCambiarFilasVisibles,
}: TablaInscripcionesProps) {
  const paginasEfectivas = Math.max(1, totalPaginas)
  const contenedor = useRef<HTMLDivElement>(null)
  useFilasVisibles(contenedor, onCambiarFilasVisibles, inscripciones.length)

  return (
    // Sin scroll: este contenedor ocupa el alto disponible y la página trae solo las filas que entran.
    // La tarjeta mide lo que ocupan sus filas, así el pie queda pegado a la última y no sobra espacio abajo
    <div ref={contenedor} className="flex-grow-1 overflow-hidden" style={{ minHeight: 0 }}>
      <Card className="shadow-sm overflow-hidden">
        <Table hover responsive className="mb-0 align-middle">
          <thead className="table-light">
            <tr>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">DNI</th>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">
                Corredor
              </th>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">
                Distancia
              </th>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">
                Fecha de nacimiento
              </th>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">Pago</th>
              <th className="py-2 px-3 small fw-semibold text-uppercase text-secondary">Estado</th>
              <th
                className="py-2 px-3 small fw-semibold text-uppercase text-secondary text-nowrap"
                style={{ width: '1%' }}
              >
                Acciones
              </th>
            </tr>
          </thead>

          <tbody>
            {cargando && inscripciones.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-5 text-secondary">
                  <Spinner animation="border" size="sm" variant="success" className="me-2" />
                  <span>Cargando inscripciones...</span>
                </td>
              </tr>
            ) : inscripciones.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-5 text-secondary">
                  No se encontraron inscripciones para los filtros seleccionados.
                </td>
              </tr>
            ) : (
              inscripciones.map((inscripcion) => {
                const estiloModalidad =
                  ESTILO_MODALIDAD_DISTANCIA[inscripcion.distancia.tipoDistancia]
                const pagoInfo = inscripcion.pago.pagado
                  ? PAGO_DETALLE.pagado
                  : PAGO_DETALLE.pendiente
                const faltaRequisito = faltaRequisitoKit(
                  inscripcion.estado,
                  inscripcion.requisitosPendientes,
                )
                const estadoInfo = estadoVisibleKits(inscripcion.estado, faltaRequisito)
                const nacimiento = formatearFechaNacimientoConEdad(
                  inscripcion.corredor.fechaNacimiento,
                )
                const tieneUsuario = Boolean(
                  inscripcion.corredor.email && inscripcion.corredor.email.trim() !== '',
                )

                return (
                  <tr key={inscripcion.id} data-fila>
                    <td className="py-2 px-3 fw-medium text-nowrap">{inscripcion.corredor.dni}</td>

                    <td className="py-2 px-3 text-nowrap">
                      <div className="d-inline-flex align-items-center gap-2">
                        <span className="fw-semibold">
                          {inscripcion.corredor.nombre} {inscripcion.corredor.apellido}
                        </span>

                        <Badge
                          pill
                          bg=""
                          className="fw-semibold px-2 py-1 border"
                          style={tieneUsuario ? estiloBadgeUsuario : estiloBadgeSinUsuario}
                        >
                          {tieneUsuario ? 'USUARIO' : 'SIN USUARIO'}
                        </Badge>
                      </div>
                    </td>

                    <td className="py-2 px-3 text-nowrap">
                      <CustomPillBadge
                        texto={`${inscripcion.distancia.kilometraje}K ${inscripcion.distancia.tipoDistancia}`}
                        estilo={estiloModalidad}
                      />
                    </td>

                    <td className="py-2 px-3 text-nowrap">
                      {nacimiento ? (
                        <>
                          <span>{nacimiento.fecha}</span>{' '}
                          <span className="text-secondary">({nacimiento.edad} años)</span>
                        </>
                      ) : (
                        <span className="text-secondary">—</span>
                      )}
                    </td>

                    <td className="py-2 px-3 text-nowrap">
                      <Badge
                        pill
                        bg={`${pagoInfo.variante}-subtle`}
                        text={`${pagoInfo.variante}-emphasis`}
                        className={`fw-semibold px-3 py-1 border border-${pagoInfo.variante}-subtle`}
                      >
                        {pagoInfo.etiqueta}
                      </Badge>
                    </td>

                    <td className="py-2 px-3 text-nowrap">
                      <CustomPillBadge texto={estadoInfo.etiqueta} estilo={estadoInfo.estilo} />
                    </td>

                    <td className="py-2 px-3 text-nowrap">
                      <div className="d-inline-flex align-items-center gap-2">
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          className="d-inline-flex align-items-center justify-content-center p-2"
                          aria-label="Ver detalle de inscripción"
                          title="Ver detalle"
                          onClick={() => onVerDetalle(inscripcion.id)}
                        >
                          <Eye size="1.05em" aria-hidden="true" />
                        </Button>

                        {inscripcion.estado !== 'Confirmada' && (
                          <Button
                            type="button"
                            variant={faltaRequisito ? 'warning' : 'success'}
                            size="sm"
                            className="d-inline-flex align-items-center gap-1 rounded-pill px-3 py-1 fw-semibold"
                            onClick={() => onDarKit(inscripcion.corredor.dni)}
                          >
                            {faltaRequisito ? (
                              <CircleAlert size="1.05em" aria-hidden="true" />
                            ) : (
                              <PackageCheck size="1.05em" aria-hidden="true" />
                            )}
                            <span>{faltaRequisito ? 'Falta requisito' : 'Dar kit'}</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </Table>

      <Card.Footer className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3 flex-shrink-0">
        <div className="d-flex align-items-center gap-2 text-secondary">
          <span>
            Mostrando <strong className="text-body">{inscripciones.length}</strong> de{' '}
            <strong className="text-body">{total}</strong> inscripciones
          </span>

          {cargando && inscripciones.length > 0 && (
            <Spinner
              animation="border"
              size="sm"
              variant="success"
              role="status"
              aria-label="Actualizando inscripciones"
            />
          )}
        </div>

        <div className="d-flex align-items-center gap-2 ms-auto">
          <Button
            type="button"
            variant="outline-success"
            className="d-inline-flex align-items-center gap-1 fw-semibold px-3 py-1"
            disabled={paginaActual <= 1 || cargando}
            onClick={() => onCambiarPagina(paginaActual - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft size="1.2em" aria-hidden="true" />
            <span>Anterior</span>
          </Button>

          <span className="fw-semibold text-body-secondary px-2 text-nowrap">
            Página {paginaActual} de {paginasEfectivas}
          </span>

          <Button
            type="button"
            variant="outline-success"
            className="d-inline-flex align-items-center gap-1 fw-semibold px-3 py-1"
            disabled={paginaActual >= paginasEfectivas || cargando}
            onClick={() => onCambiarPagina(paginaActual + 1)}
            aria-label="Página siguiente"
          >
            <span>Siguiente</span>
            <ChevronRight size="1.2em" aria-hidden="true" />
          </Button>
        </div>
        </Card.Footer>
      </Card>
    </div>
  )
}

export default TablaInscripciones
