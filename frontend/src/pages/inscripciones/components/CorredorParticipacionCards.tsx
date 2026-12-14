//frontend/src/pages/inscripciones/components/CorredorParticipacionCards.tsx
import type { ReactNode } from 'react'
import { Badge, Card, Col, Row } from 'react-bootstrap'
import { Medal, UserRound } from 'lucide-react'

import type { InscripcionDetalleDTO, TipoDistanciaBackend } from '../../../types/inscripcion'
import {
  ESTILO_EQUIPO_PILL,
  ESTILO_MODALIDAD_DISTANCIA,
  crearEstiloBadge,
  formatearFechaNacimientoConEdad,
} from '../../../utils/inscripcion'

type CorredorParticipacionCardsProps = {
  corredor: InscripcionDetalleDTO['corredor']
  carrera: InscripcionDetalleDTO['carrera']
  distancia: InscripcionDetalleDTO['distancia']
}

function formatearTexto(texto: string): string {
  return texto.replaceAll('_', ' ')
}

function esTipoDistanciaConocido(tipo: string): tipo is TipoDistanciaBackend {
  return tipo === 'Competitiva' || tipo === 'Participativa'
}

function EncabezadoSeccion({ icono, titulo }: { icono: ReactNode; titulo: string }) {
  return (
    <Card.Header className="bg-body-tertiary py-2 px-3">
      <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
        <span className="d-inline-flex rounded-circle bg-success-subtle text-success p-2">
          {icono}
        </span>
        <span>{titulo}</span>
      </h2>
    </Card.Header>
  )
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div>
      <small className="d-block text-secondary text-uppercase">{etiqueta}</small>
      <div className="mt-1 text-break">{children}</div>
    </div>
  )
}

function CorredorParticipacionCards({
  corredor,
  carrera,
  distancia,
}: CorredorParticipacionCardsProps) {
  const nacimiento = formatearFechaNacimientoConEdad(corredor.fechaNacimiento)
  const esUsuarioSistema = Boolean(corredor.email && corredor.email.trim() !== '')
  const equipoLimpio = corredor.equipo?.trim() ?? ''

  const textoModalidad = formatearTexto(distancia.tipoDistancia)
  const estiloModalidad = esTipoDistanciaConocido(distancia.tipoDistancia)
    ? ESTILO_MODALIDAD_DISTANCIA[distancia.tipoDistancia]
    : null

  return (
    <div className="d-flex flex-column gap-3">
      <Card className="shadow-sm">
        <EncabezadoSeccion
          icono={<UserRound size="1.05em" aria-hidden="true" />}
          titulo="Datos del corredor"
        />

        <Card.Body className="py-3 px-3">
          <Row xs={1} sm={2} xl={3} className="g-3">
            <Col>
              <Dato etiqueta="Nombre completo">
                <strong>
                  {corredor.nombre} {corredor.apellido}
                </strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="DNI">
                <strong>{corredor.dni}</strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="Fecha de nacimiento">
                {nacimiento ? (
                  <>
                    <strong>{nacimiento.fecha}</strong>{' '}
                    <span className="text-secondary">({nacimiento.edad} años)</span>
                  </>
                ) : (
                  <span className="text-secondary">No disponible</span>
                )}
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="Género">
                <strong>{formatearTexto(corredor.sexo)}</strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="Teléfono">
                <strong>{corredor.telefono}</strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="Discapacidad">
                <strong>
                  {corredor.discapacidad ? formatearTexto(corredor.discapacidad) : 'No declara'}
                </strong>
              </Dato>
            </Col>

            {esUsuarioSistema ? (
              <>
                <Col>
                  <Dato etiqueta="Email">
                    <strong>{corredor.email}</strong>
                  </Dato>
                </Col>

                {equipoLimpio !== '' && (
                  <Col>
                    <Dato etiqueta="Equipo">
                      <Badge
                        pill
                        bg=""
                        className="fw-semibold px-3 py-1 border"
                        style={crearEstiloBadge(ESTILO_EQUIPO_PILL)}
                      >
                        {equipoLimpio}
                      </Badge>
                    </Dato>
                  </Col>
                )}
              </>
            ) : (
              <Col>
                <Dato etiqueta="Cuenta">
                  <Badge
                    pill
                    bg="secondary-subtle"
                    text="secondary-emphasis"
                    className="fw-medium px-3 py-1 border border-secondary-subtle"
                  >
                    No es usuario del sistema
                  </Badge>
                </Dato>
              </Col>
            )}
          </Row>

          <hr className="my-3" />

          <h3 className="small fw-bold text-uppercase text-secondary mb-2">
            Contacto de emergencia
          </h3>

          <Row xs={1} sm={3} className="g-3">
            <Col>
              <Dato etiqueta="Nombre">
                <strong>
                  {corredor.contactoEmergencia.nombre} {corredor.contactoEmergencia.apellido}
                </strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="DNI">
                <strong>{corredor.contactoEmergencia.dni}</strong>
              </Dato>
            </Col>

            <Col>
              <Dato etiqueta="Teléfono">
                <strong>{corredor.contactoEmergencia.telefono}</strong>
              </Dato>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <Card className="shadow-sm">
        <EncabezadoSeccion
          icono={<Medal size="1.05em" aria-hidden="true" />}
          titulo="Datos de participación"
        />

        <Card.Body className="py-3 px-3">
          <Row xs={1} sm={3} className="g-2">
            <Col>
              <div className="h-100 bg-body-tertiary border rounded py-2 px-3">
                <Dato etiqueta="Carrera">
                  <strong>{carrera.nombre}</strong>
                </Dato>
              </div>
            </Col>

            <Col>
              <div className="h-100 bg-body-tertiary border rounded py-2 px-3">
                <Dato etiqueta="Distancia">
                  <strong>{distancia.kilometraje}K</strong>
                </Dato>
              </div>
            </Col>

            <Col>
              <div className="h-100 bg-body-tertiary border rounded py-2 px-3">
                <Dato etiqueta="Modalidad">
                  {estiloModalidad ? (
                    <Badge
                      pill
                      bg=""
                      className="fw-semibold px-3 py-1 border"
                      style={crearEstiloBadge(estiloModalidad)}
                    >
                      {textoModalidad}
                    </Badge>
                  ) : (
                    <strong>{textoModalidad}</strong>
                  )}
                </Dato>
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>
    </div>
  )
}

export default CorredorParticipacionCards
