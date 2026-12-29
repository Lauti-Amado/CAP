//frontend/src/components/rfid/AvisoContingenciaRfid.tsx
import { Alert } from 'react-bootstrap'
import { useEstadoRfid } from '../../hooks/useEstadoRfid'

type Props = { enCurso: boolean }

// Con la carrera en curso y la CloudBox configurada, avisa si cayó la lectura para seguir en manual.
// Sin CloudBox configurada no muestra nada: la clasificación ya es manual.
// No avisa por falta de lecturas: entre la largada y las primeras llegadas puede no haber ninguna durante mucho tiempo.
function AvisoContingenciaRfid({ enCurso }: Props) {
  const { estado } = useEstadoRfid()
  if (!enCurso || !estado?.configurado) return null

  const problemas: string[] = []
  if (estado.conexion === 'desconectada') problemas.push('no hay conexión con la CloudBox')
  else if (estado.lector === 'noEncontrado') problemas.push('la CloudBox no encuentra el lector')
  if (estado.sesion.estado === 'error') problemas.push(`no se pudo iniciar la sesión de cronometraje (${estado.sesion.detalle})`)
  if (problemas.length === 0) return null

  return (
    <Alert variant="warning" role="alert">
      <strong>Atención con el lector RFID:</strong> {problemas.join('; ')}. Si no se recupera, seguí con la
      clasificación manual.
    </Alert>
  )
}

export default AvisoContingenciaRfid