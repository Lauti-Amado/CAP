//frontend/src/pages/inscripciones/DetalleInscripcion.tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Col, Container, Row, Spinner } from 'react-bootstrap'

import ConfirmarPagoModal from '../../components/modales/ConfirmarPagoModal'
import CabeceraDetalleInscripcion from './components/CabeceraDetalleInscripcion'
import CorredorParticipacionCards from './components/CorredorParticipacionCards'
import ResumenLateralInscripcion from './components/ResumenLateralInscripcion'

import type { InscripcionDetalleDTO } from '../../types/inscripcion'
import { useBreadcrumbLabel } from '../../hooks/useBreadcrumbLabel'
import {
  cargarAptoMedico,
  confirmarPagoInscripcion,
  obtenerInscripcion,
} from '../../services/inscripcionService'
import { useVersionEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../utils/tablasEnVivo'
import { faltaRequisitoKit } from '../../utils/inscripcion'

function DetalleInscripcion() {
  const { id, nombreCarrera } = useParams<{
    id: string
    nombreCarrera: string
  }>()

  const navigate = useNavigate()

  const [inscripcion, setInscripcion] = useState<InscripcionDetalleDTO | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [cargandoApto, setCargandoApto] = useState(false)
  const [fechaVencimiento, setFechaVencimiento] = useState('')
  const [mensajeApto, setMensajeApto] = useState<string | null>(null)
  const [errorApto, setErrorApto] = useState<string | null>(null)

  const [confirmandoPago, setConfirmandoPago] = useState(false)
  const [procesandoPago, setProcesandoPago] = useState(false)
  const [errorPago, setErrorPago] = useState<string | null>(null)

  const labelBreadcrumb = cargando
    ? 'Cargando...'
    : inscripcion
      ? `${inscripcion.corredor.nombre} ${inscripcion.corredor.apellido}`
      : 'Detalle de inscripción'

  useBreadcrumbLabel(labelBreadcrumb)

  // Se recarga sola cuando cambian los datos de la inscripción (pago, apto, kit), sin tocar lo que se está cargando
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    let cancelado = false
    const silenciosa = esRecargaEnVivo()

    async function cargarDetalle() {
      if (!id) {
        setError('No se recibió el identificador de la inscripción.')
        setCargando(false)
        return
      }

      try {
        if (!silenciosa) setCargando(true)
        setError(null)

        const resultado = await obtenerInscripcion(id)

        if (!cancelado) {
          setInscripcion(resultado)
        }
      } catch (err) {
        if (!cancelado && !silenciosa) {
          setError(
            err instanceof Error ? err.message : 'No se pudo cargar el detalle de la inscripción.',
          )
        }
      } finally {
        if (!cancelado) {
          setCargando(false)
        }
      }
    }

    void cargarDetalle()

    return () => {
      cancelado = true
    }
  }, [id, versionEnVivo, esRecargaEnVivo])

  async function handleCargarApto() {
    if (!id || !fechaVencimiento) return

    try {
      setCargandoApto(true)
      setErrorApto(null)
      setMensajeApto(null)

      const actualizado = await cargarAptoMedico(id, fechaVencimiento)

      setInscripcion(actualizado)
      setFechaVencimiento('')
      setMensajeApto('Apto médico cargado correctamente.')
    } catch (err) {
      setErrorApto(err instanceof Error ? err.message : 'No se pudo cargar el apto médico.')
    } finally {
      setCargandoApto(false)
    }
  }

  async function handleConfirmarPago() {
    if (!id) return

    try {
      setProcesandoPago(true)
      setErrorPago(null)

      await confirmarPagoInscripcion(id)
      setInscripcion(await obtenerInscripcion(id))
      setConfirmandoPago(false)
    } catch (err) {
      setConfirmandoPago(false)
      setErrorPago(err instanceof Error ? err.message : 'No se pudo registrar el pago.')
    } finally {
      setProcesandoPago(false)
    }
  }

  const volverAInscripciones = () => {
    navigate(`/clasificador/entrega-kits/${nombreCarrera}/inscripciones`)
  }

  if (cargando) {
    return (
      <Container fluid as="main" className="px-3 px-md-4 py-2 py-md-3">
        <CabeceraDetalleInscripcion onVolver={volverAInscripciones} />

        <div className="d-flex align-items-center justify-content-center gap-2 py-5 text-secondary">
          <Spinner animation="border" size="sm" variant="success" />
          <span>Cargando detalle de inscripción...</span>
        </div>
      </Container>
    )
  }

  if (error || !inscripcion) {
    return (
      <Container fluid as="main" className="px-3 px-md-4 py-2 py-md-3">
        <CabeceraDetalleInscripcion onVolver={volverAInscripciones} />

        <Row>
          <Col xs={12} md={8} lg={6}>
            <Alert variant="danger">
              <Alert.Heading className="h5">No se pudo cargar la inscripción</Alert.Heading>
              {error ?? 'No se encontró la inscripción solicitada.'}
            </Alert>
          </Col>
        </Row>
      </Container>
    )
  }

  const { corredor, carrera, distancia, pago, entrega, aptoMedico } = inscripcion
  const cantidadProductos = pago.productos.reduce((total, p) => total + p.cantidad, 0)
  const faltaRequisito = faltaRequisitoKit(inscripcion.estado, {
    pago: !pago.pagado,
    aptoMedico: aptoMedico.requerido && !aptoMedico.vigente,
  })

  return (
    <Container fluid as="main" className="px-3 px-md-4 py-2 py-md-3">
      <CabeceraDetalleInscripcion
        estado={inscripcion.estado}
        faltaRequisito={faltaRequisito}
        onVolver={volverAInscripciones}
      />

      <Row className="g-3">
        <Col xs={12} lg={8}>
          <CorredorParticipacionCards
            corredor={corredor}
            carrera={carrera}
            distancia={distancia}
          />
        </Col>

        <Col xs={12} lg={4}>
          <ResumenLateralInscripcion
            estadoInscripcion={inscripcion.estado}
            distanciaKilometraje={distancia.kilometraje}
            pago={pago}
            entrega={entrega}
            aptoMedico={aptoMedico}
            fechaVencimiento={fechaVencimiento}
            cargandoApto={cargandoApto}
            mensajeApto={mensajeApto}
            errorApto={errorApto}
            onFechaVencimientoChange={(valor) => {
              setFechaVencimiento(valor)
              setErrorApto(null)
              setMensajeApto(null)
            }}
            onRegistrarApto={() => void handleCargarApto()}
            puedeRegistrarPago={!pago.pagado && inscripcion.estado !== 'Anulada' && !entrega}
            errorPago={errorPago}
            onRegistrarPago={() => {
              setErrorPago(null)
              setConfirmandoPago(true)
            }}
          />
        </Col>
      </Row>

      <ConfirmarPagoModal
        show={confirmandoPago}
        nombreCompleto={`${corredor.nombre} ${corredor.apellido}`}
        dni={corredor.dni}
        importe={pago.total}
        detalle={`la inscripción ${distancia.kilometraje}K ${distancia.tipoDistancia}${
          cantidadProductos > 0
            ? ` y ${cantidadProductos} ${cantidadProductos === 1 ? 'producto' : 'productos'}`
            : ''
        }`}
        procesando={procesandoPago}
        onConfirmar={() => void handleConfirmarPago()}
        onCancelar={() => setConfirmandoPago(false)}
      />
    </Container>
  )
}

export default DetalleInscripcion
