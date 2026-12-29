//frontend/src/pages/entregaKits/components/PanelInfoCorredorKits.tsx
import type { ReactNode } from 'react'
import { Badge, Card, ListGroup } from 'react-bootstrap'
import { CreditCard, Stethoscope, UserRound } from 'lucide-react'

import type { CorredorEntregaKitDTO } from '../../../types/entregaKits'
import {
  ESTILO_EQUIPO_PILL,
  ESTILO_MODALIDAD_DISTANCIA,
  PAGO_DETALLE,
  calcularCategoriaEdad,
  crearEstiloBadge,
  formatearFechaCorta,
  requiereAptoMedico,
} from '../../../utils/inscripcion'

type PanelInfoCorredorKitsProps = {
  datos: CorredorEntregaKitDTO
}

function EncabezadoTarjeta({ icono, titulo }: { icono: ReactNode; titulo: ReactNode }) {
  return (
    <Card.Header className="bg-body-tertiary py-2 px-3">
      <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
        <span className="d-inline-flex rounded-circle bg-success-subtle text-success p-2 flex-shrink-0">
          {icono}
        </span>
        <span className="d-flex flex-wrap align-items-center gap-1">{titulo}</span>
      </h2>
    </Card.Header>
  )
}

function FilaDato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <ListGroup.Item className="flex-fill d-flex justify-content-between align-items-center gap-3 px-0 py-1">
      <span className="small text-secondary">{etiqueta}</span>
      <div className="text-end text-break">{children}</div>
    </ListGroup.Item>
  )
}

function PanelInfoCorredorKits({ datos }: PanelInfoCorredorKitsProps) {
  const { corredor, distancia, equipo, inscripcion, aptoMedico } = datos

  const nombreCompleto = `${corredor.nombre} ${corredor.apellido}`
  const categoria = calcularCategoriaEdad(corredor.fechaNacimiento)
  const estiloModalidad = ESTILO_MODALIDAD_DISTANCIA[distancia.tipoDistancia]
  const pagoInfo = inscripcion.pagada ? PAGO_DETALLE.pagado : PAGO_DETALLE.pendiente

  const aptoRequeridoPorDistancia = requiereAptoMedico(distancia.kilometraje)
  const aptoBadge = !aptoRequeridoPorDistancia
    ? { texto: 'No requerido', variante: 'secondary' as const }
    : aptoMedico?.aprobado
      ? { texto: 'Vigente', variante: 'success' as const }
      : { texto: 'Pendiente', variante: 'danger' as const }

  return (
    <div className="flex-grow-1 d-flex flex-column gap-2">
      {/* DATOS DEL CORREDOR */}
      <Card className="shadow-sm flex-grow-1 d-flex flex-column">
        <EncabezadoTarjeta
          icono={<UserRound size="1.05em" aria-hidden="true" />}
          titulo="Datos del corredor"
        />

        <Card.Body className="py-1 px-3 d-flex flex-column flex-grow-1">
          <ListGroup variant="flush" className="flex-grow-1 d-flex flex-column">
            <FilaDato etiqueta="Nombre">
              <strong>{nombreCompleto}</strong>
            </FilaDato>

            <FilaDato etiqueta="DNI">
              <strong>{corredor.dni}</strong>
            </FilaDato>

            <FilaDato etiqueta="Género">
              <strong>{corredor.sexo}</strong>
            </FilaDato>

            <FilaDato etiqueta="Categoría">
              <strong>{categoria}</strong>
            </FilaDato>

            <FilaDato etiqueta="Distancia">
              <Badge
                pill
                bg=""
                className="fw-semibold px-3 py-1 border"
                style={crearEstiloBadge(estiloModalidad)}
              >
                {distancia.kilometraje}K {distancia.tipoDistancia}
              </Badge>
            </FilaDato>

            {equipo?.nombre && (
              <FilaDato etiqueta="Equipo">
                <Badge
                  pill
                  bg=""
                  className="fw-semibold px-3 py-1 border"
                  style={crearEstiloBadge(ESTILO_EQUIPO_PILL)}
                >
                  {equipo.nombre}
                </Badge>
              </FilaDato>
            )}
          </ListGroup>
        </Card.Body>
      </Card>

      {/* ESTADO DE INSCRIPCIÓN */}
      <Card className="shadow-sm flex-shrink-0">
        <EncabezadoTarjeta
          icono={<CreditCard size="1.05em" aria-hidden="true" />}
          titulo="Estado de inscripción"
        />

        <Card.Body className="py-2 px-3">
          <div className="d-flex justify-content-between align-items-center">
            <span className="small text-secondary">Inscripción</span>
            <Badge
              pill
              bg={`${pagoInfo.variante}-subtle`}
              text={`${pagoInfo.variante}-emphasis`}
              className={`fw-semibold px-3 py-1 border border-${pagoInfo.variante}-subtle`}
            >
              {pagoInfo.etiqueta}
            </Badge>
          </div>
        </Card.Body>
      </Card>

      {/* APTO MÉDICO */}
      <Card className="shadow-sm flex-shrink-0">
        <EncabezadoTarjeta
          icono={<Stethoscope size="1.05em" aria-hidden="true" />}
          titulo={
            <>
              <span>Apto médico</span>
              <span className="fw-normal text-secondary">
                ({aptoRequeridoPorDistancia ? 'Requerido' : 'No requerido'})
              </span>
            </>
          }
        />

        <Card.Body className="py-2 px-3">
          <div className="d-flex justify-content-between align-items-center">
            <span className="small text-secondary">Estado</span>
            <Badge
              pill
              bg={`${aptoBadge.variante}-subtle`}
              text={`${aptoBadge.variante}-emphasis`}
              className={`fw-semibold px-3 py-1 border border-${aptoBadge.variante}-subtle`}
            >
              {aptoBadge.texto}
            </Badge>
          </div>

          {aptoRequeridoPorDistancia && aptoMedico?.fechaVencimiento && (
            <div className="d-flex justify-content-between align-items-center mt-2 pt-2 border-top small">
              <span className="text-secondary">Vencimiento</span>
              <strong>{formatearFechaCorta(aptoMedico.fechaVencimiento, true)}</strong>
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  )
}

export default PanelInfoCorredorKits
