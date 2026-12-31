//frontend/src/pages/entregaKits/BuscarCorredor.tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Col, Container, Row } from 'react-bootstrap'

import CorredorNoEncontrado from './CorredorNoEncontrado'
import CabeceraCarreraKits from './components/CabeceraCarreraKits'
import BuscadorDniCard from './components/BuscadorDniCard'
import UltimasEntregasCard from './components/UltimasEntregasCard'

import { useCarreraActual } from '../../hooks/useCarreraActual'
import { useVersionEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../utils/tablasEnVivo'
import { ApiError } from '../../services/apiService'
import { buscarCorredorPorDni, obtenerEntregasRecientes } from '../../services/entregaKitService'
import type { EntregaRecienteDTO } from '../../types/entregaKits'
import type { DniBusquedaForm } from '../../schemas/kitSchema'

function BuscarCorredor() {
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null)
  const [errorEntregas, setErrorEntregas] = useState<string | null>(null)
  const [dniNoEncontrado, setDniNoEncontrado] = useState<string | null>(null)
  const [busquedaResetKey, setBusquedaResetKey] = useState(0)
  const [cargandoEntregas, setCargandoEntregas] = useState(true)
  const [ultimasEntregas, setUltimasEntregas] = useState<EntregaRecienteDTO[]>([])

  const navigate = useNavigate()
  const { nombreCarrera } = useParams()
  const carreraSeleccionada = useCarreraActual()

  // Las últimas entregas se actualizan solas (también las que hacen otras notebooks)
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    if (!carreraSeleccionada) return

    let cancelado = false
    const silenciosa = esRecargaEnVivo()

    async function cargarEntregas() {
      if (!silenciosa) setCargandoEntregas(true)
      setErrorEntregas(null)

      try {
        const entregas = await obtenerEntregasRecientes(carreraSeleccionada!.id, 3)

        if (!cancelado) {
          setUltimasEntregas(entregas)
        }
      } catch (error) {
        console.error('Error al obtener las últimas entregas:', error)

        if (!cancelado && !silenciosa) {
          setErrorEntregas('No se pudieron cargar las últimas entregas.')
        }
      } finally {
        if (!cancelado) {
          setCargandoEntregas(false)
        }
      }
    }

    void cargarEntregas()

    return () => {
      cancelado = true
    }
  }, [carreraSeleccionada, versionEnVivo, esRecargaEnVivo])

  const buscarCorredor = async ({ dni: dniIngresado }: DniBusquedaForm) => {
    if (!carreraSeleccionada) {
      setErrorBusqueda('No hay una carrera seleccionada.')
      return
    }

    setErrorBusqueda(null)
    setDniNoEncontrado(null)

    try {
      await buscarCorredorPorDni(carreraSeleccionada.id, dniIngresado)

      navigate(`/clasificador/entrega-kits/${nombreCarrera}/${encodeURIComponent(dniIngresado)}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setDniNoEncontrado(dniIngresado.trim())
        return
      }

      console.error('Error al buscar el corredor:', error)
      setErrorBusqueda('No se pudo consultar el corredor. Intente nuevamente.')
    }
  }

  return (
    <Container fluid as="main" className="d-flex flex-column px-3 px-md-4 py-2 py-md-3">
      <CabeceraCarreraKits
        carrera={carreraSeleccionada}
        onVerInscripciones={() =>
          navigate(`/clasificador/entrega-kits/${nombreCarrera}/inscripciones`)
        }
      />

      <div className="my-auto py-1">
        <Row className="justify-content-center">
          <Col xs={12} md={11} lg={9} xl={8} xxl={7}>
            <BuscadorDniCard
              key={busquedaResetKey}
              errorBusqueda={errorBusqueda}
              onBuscar={buscarCorredor}
              onLimpiarError={() => {
                setErrorBusqueda(null)
                setDniNoEncontrado(null)
              }}
            />

            {dniNoEncontrado !== null && (
              <CorredorNoEncontrado
                dni={dniNoEncontrado}
                onInscribir={() => {
                  navigate(
                    `/clasificador/entrega-kits/${nombreCarrera}/inscripciones/nueva?dni=${encodeURIComponent(dniNoEncontrado)}`,
                  )
                }}
                onVolver={() => {
                  setDniNoEncontrado(null)
                  setBusquedaResetKey((clave) => clave + 1)
                }}
              />
            )}

            <UltimasEntregasCard
              entregas={ultimasEntregas}
              cargando={cargandoEntregas}
              error={errorEntregas}
            />
          </Col>
        </Row>
      </div>
    </Container>
  )
}

export default BuscarCorredor
