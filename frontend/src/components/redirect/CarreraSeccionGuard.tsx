//frontend/src/components/redirect/CarreraSeccionGuard.tsx
import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { Container, Spinner } from 'react-bootstrap'
import { useCarrera } from '../../context/CarreraContext'
import { useCarreraSeleccion, type SeccionClasificador } from '../../context/SeleccionarCarreraContext'
import { carreraPermitidaEnSeccion, carreraPorSlug } from '../../utils/carreraSeccion'

// Envuelve las rutas con la carrera en la URL (/clasificador/<seccion>/:nombreCarrera/...) y no deja usar una carrera
// que no corresponde a la sección (por ejemplo, una URL vieja o una carrera que cambió de etapa).
//
// Una carrera que estaba permitida mientras se la estaba usando sigue permitida hasta salir de la sección: así,
// al finalizar la carrera desde Clasificaciones la pantalla no desaparece en el momento.
export function CarreraSeccionGuard({ seccion }: { seccion: SeccionClasificador }) {
  const { carreras, cargando } = useCarrera()
  const { guardarCarrera } = useCarreraSeleccion()
  const { nombreCarrera } = useParams()
  const permitidaAntes = useRef<string | null>(null)

  const carrera = carreraPorSlug(carreras, nombreCarrera)
  const permitidaAhora = carrera ? carreraPermitidaEnSeccion(seccion, carrera, carreras) : false
  if (carrera && permitidaAhora) permitidaAntes.current = carrera.id

  const puedeUsarse = Boolean(carrera) && (permitidaAhora || carrera?.id === permitidaAntes.current)

  // La carrera de la URL pasa a ser la de la sección (así el resto de las pantallas la resuelven igual)
  useEffect(() => {
    if (carrera && puedeUsarse) guardarCarrera(seccion, carrera)
  }, [carrera, puedeUsarse, guardarCarrera, seccion])

  if (cargando) {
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

  // Se vuelve a la entrada de la sección, que lleva a la carrera que corresponde o avisa que no hay ninguna
  if (!puedeUsarse) return <Navigate to={`/clasificador/${seccion}`} replace />

  return <Outlet />
}