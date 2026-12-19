//frontend/src/components/redirect/SinCarreraDisponible.tsx
import { Alert, Container } from 'react-bootstrap'
import type { SeccionClasificador } from '../../context/SeleccionarCarreraContext'
import { MENSAJE_SIN_CARRERA } from '../../utils/carreraSeccion'

// Se muestra cuando la sección no tiene ninguna carrera que corresponda (y no hay nada para elegir)
export function SinCarreraDisponible({ seccion }: { seccion: SeccionClasificador }) {
  const { titulo, detalle } = MENSAJE_SIN_CARRERA[seccion]

  return (
    <Container className="py-5" style={{ maxWidth: '720px' }}>
      <Alert variant="info" className="mb-0">
        <Alert.Heading className="h6">{titulo}</Alert.Heading>
        {detalle}
      </Alert>
    </Container>
  )
}