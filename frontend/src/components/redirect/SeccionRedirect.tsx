//frontend/src/components/redirect/SeccionRedirect.tsx
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Container, Spinner } from 'react-bootstrap'
import { useCarrera } from '../../context/CarreraContext'
import { useCarreraSeleccion, type SeccionClasificador } from '../../context/SeleccionarCarreraContext'
import {
  carreraAutomaticaDeSeccion,
  carreraPermitidaEnSeccion,
  esSeccionAutomatica,
  slugDeNavegacion,
} from '../../utils/carreraSeccion'
import { SinCarreraDisponible } from './SinCarreraDisponible'

// Entrada de cada sección del Clasificador: lleva a la carrera que corresponde (ver utils/carreraSeccion.ts).
// En Resultados respeta la carrera elegida antes, si todavía tiene resultados; si no, va a la última finalizada.
export function SeccionRedirect({ seccion }: { seccion: SeccionClasificador }) {
  const { carreras, cargando, getCarreraById } = useCarrera()
  const { obtenerIdCarrera, guardarCarrera } = useCarreraSeleccion()
  const navigate = useNavigate()

  const idGuardada = obtenerIdCarrera(seccion)
  const guardada = !esSeccionAutomatica(seccion) && idGuardada ? getCarreraById(idGuardada) : undefined
  const destino =
    guardada && carreraPermitidaEnSeccion(seccion, guardada, carreras)
      ? guardada
      : carreraAutomaticaDeSeccion(seccion, carreras)

  useEffect(() => {
    if (cargando || !destino) return
    guardarCarrera(seccion, destino)
    navigate(`/clasificador/${seccion}/${slugDeNavegacion(destino)}`, { replace: true })
  }, [cargando, destino, guardarCarrera, navigate, seccion])

  if (cargando || destino) {
    return (
      <Container className="py-5">
        <div className="d-flex justify-content-center align-items-center py-5">
          <Spinner animation="border" role="status">
            <span className="visually-hidden">Cargando carreras...</span>
          </Spinner>
        </div>
      </Container>
    )
  }

  return <SinCarreraDisponible seccion={seccion} />
}