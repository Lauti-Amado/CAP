//frontend/src/components/rfid/EstadoLectorRfid.tsx
import { Alert, Badge } from 'react-bootstrap'
import type { EstadoRfid } from '../../types/rfid'

// La CloudBox de RUFUS maneja un Zebra FX9600 de 8 puertos (docs/rfid/cloudbox.md)
const CANTIDAD_ANTENAS = 8
// Más que esto de diferencia con la hora de la CloudBox ya corre los tiempos de forma visible
const TOLERANCIA_HORA_MS = 1000

const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso))

const ESTADO_CONEXION = {
  conectada: { bg: 'success', texto: 'CloudBox conectada' },
  desconectada: { bg: 'danger', texto: 'CloudBox desconectada' },
} as const

const ESTADO_LECTOR = {
  presente: { bg: 'success', texto: 'Lector encontrado' },
  noEncontrado: { bg: 'danger', texto: 'Lector no encontrado' },
  desconocido: { bg: 'secondary', texto: 'Lector sin datos' },
} as const

const ESTADO_SESION = {
  sinIniciar: { bg: 'secondary', texto: 'Sesión sin iniciar' },
  iniciada: { bg: 'success', texto: 'Sesión iniciada' },
  detenida: { bg: 'secondary', texto: 'Sesión detenida' },
  error: { bg: 'danger', texto: 'Sesión con error' },
} as const

type Props = { estado: EstadoRfid | null }

// Estado del lector RFID para el dashboard y la Configuración RFID. Sin CloudBox configurada solo avisa que la
// clasificación es manual, como hasta ahora.
function EstadoLectorRfid({ estado }: Props) {
  if (!estado) {
    return <p className="mb-0 small text-secondary">No se pudo consultar el estado del lector RFID.</p>
  }

  if (!estado.configurado) {
    return (
      <p className="mb-0 small text-secondary">
        Lector RFID apagado: la clasificación es manual. La CloudBox se configura en Administración &gt; Configuración RFID.
      </p>
    )
  }

  const conexion = ESTADO_CONEXION[estado.conexion]
  const lector = ESTADO_LECTOR[estado.lector]
  const sesion = ESTADO_SESION[estado.sesion.estado]
  const diferencia = estado.diferenciaHoraMs
  const horaCorrida = diferencia !== null && Math.abs(diferencia) > TOLERANCIA_HORA_MS

  return (
    <div className="d-flex flex-column gap-2 small">
      <div className="d-flex flex-wrap gap-2">
        <Badge bg={conexion.bg}>{conexion.texto}</Badge>
        {estado.conexion === 'conectada' && <Badge bg={lector.bg}>{lector.texto}</Badge>}
        <Badge bg={sesion.bg} title={estado.sesion.detalle ?? undefined}>{sesion.texto}</Badge>
      </div>

      <span className="text-secondary">
        {estado.host}:{estado.puerto}
        {' · '}
        {estado.ultimaPasada ? `Última pasada: ${hora(estado.ultimaPasada)}` : 'Todavía no llegó ninguna pasada'}
      </span>

      {estado.conexion === 'desconectada' && estado.ultimoError && (
        <span className="text-danger">{estado.ultimoError}</span>
      )}
      {estado.sesion.estado === 'error' && estado.sesion.detalle && (
        <span className="text-danger">La CloudBox respondió: {estado.sesion.detalle}</span>
      )}

      {horaCorrida && (
        <Alert variant="warning" className="py-2 mb-0">
          La hora de la CloudBox difiere en {Math.round(Math.abs(diferencia) / 1000)} s de la de esta notebook, y los
          tiempos van a salir corridos. Ajustá la hora en la CloudBox (GPS o NTP).
        </Alert>
      )}

      <div className="d-flex flex-wrap gap-1" aria-label="Antenas">
        {Array.from({ length: CANTIDAD_ANTENAS }, (_, i) => {
          const lectura = estado.antenas[String(i + 1)]
          const reciente = estado.antenasRecientes.includes(String(i + 1))
          return (
            <Badge
              key={i}
              bg={reciente ? 'success-subtle' : 'light'}
              text={reciente ? 'success-emphasis' : 'secondary'}
              className="border"
              title={lectura ? `Última lectura: ${hora(lectura.fecha)}` : 'Sin lecturas'}
            >
              Antena {i + 1}
            </Badge>
          )
        })}
      </div>
    </div>
  )
}

export default EstadoLectorRfid