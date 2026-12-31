//frontend/src/pages/entregaKits/DetalleCorredor.tsx
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Alert, Col, Container, Row, Spinner } from 'react-bootstrap'

import CabeceraDetalleCorredor from './components/CabeceraDetalleCorredor'
import PanelInfoCorredorKits from './components/PanelInfoCorredorKits'
import AsignacionKitCard from './components/AsignacionKitCard'
import RequisitosPendientes from './components/RequisitosPendientes'

import { useCarreraActual } from '../../hooks/useCarreraActual'
import { useVersionEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../utils/tablasEnVivo'
import { useBreadcrumbLabel } from '../../hooks/useBreadcrumbLabel'
import { ApiError } from '../../services/apiService'
import { buscarCorredorPorDni, registrarEntregaKit } from '../../services/entregaKitService'
import {
  cargarAptoMedico,
  confirmarPagoInscripcion,
  obtenerInscripcion,
} from '../../services/inscripcionService'
import type { CorredorEntregaKitDTO, ProductoKitDTO } from '../../types/entregaKits'
import type { DorsalForm } from '../../schemas/kitSchema'

function DetalleCorredor() {
  const { dni, nombreCarrera } = useParams<{
    dni: string
    nombreCarrera: string
  }>()

  const navigate = useNavigate()
  const location = useLocation()
  const vieneDeInscripciones =
    (location.state as { desde?: string } | null)?.desde === 'inscripciones'

  const carreraSeleccionada = useCarreraActual('entrega-kits')

  const [corredor, setCorredor] = useState<CorredorEntregaKitDTO | null>(null)
  const [productos, setProductos] = useState<ProductoKitDTO[]>([])
  const [cargando, setCargando] = useState(true)
  const [entregando, setEntregando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [entregaConfirmada, setEntregaConfirmada] = useState(false)
  const [resolviendoRequisito, setResolviendoRequisito] = useState(false)
  const [errorRequisito, setErrorRequisito] = useState<string | null>(null)

  const nombreCompleto = corredor
    ? `${corredor.corredor.nombre} ${corredor.corredor.apellido}`
    : undefined

  const labelBreadcrumb = cargando
    ? 'Cargando...'
    : nombreCompleto
      ? nombreCompleto
      : error
        ? 'Entregar kit'
        : 'Corredor no encontrado'

  useBreadcrumbLabel(labelBreadcrumb)

  // Se recarga sola si cambian los datos del corredor (pago, apto, kit). Lo que se está escribiendo en la
  // asignación del kit no se pierde: ese formulario guarda su propio estado
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    if (!dni || !carreraSeleccionada) return

    let cancelado = false
    const silenciosa = esRecargaEnVivo()

    async function cargarCorredor() {
      if (!silenciosa) setCargando(true)
      setError(null)

      try {
        const resultado = await buscarCorredorPorDni(carreraSeleccionada!.id, dni!)
        const detalleInscripcion = await obtenerInscripcion(resultado.inscripcionId).catch(
          () => null,
        )

        const productosAdquiridos: ProductoKitDTO[] =
          detalleInscripcion?.pago.productos ??
          (resultado.talleRemera
            ? [{ nombre: 'Remera', variante: resultado.talleRemera, cantidad: 1 }]
            : [])

        if (!cancelado) {
          setCorredor(resultado)
          setProductos(productosAdquiridos)
        }
      } catch (err) {
        if (cancelado || silenciosa) return

        if (err instanceof ApiError && err.status === 404) {
          setCorredor(null)
        } else {
          console.error('Error al consultar el corredor:', err)
          setError('No se pudieron cargar los datos del corredor.')
        }
      } finally {
        if (!cancelado) setCargando(false)
      }
    }

    void cargarCorredor()

    return () => {
      cancelado = true
    }
  }, [dni, carreraSeleccionada, versionEnVivo, esRecargaEnVivo])

  const volverAlOrigen = () => {
    navigate(
      vieneDeInscripciones
        ? `/clasificador/entrega-kits/${nombreCarrera}/inscripciones`
        : `/clasificador/entrega-kits/${nombreCarrera}`,
    )
  }

  async function entregarKit(datos: DorsalForm) {
    if (!corredor || !corredor.habilitadoParaRetirarKit || entregando) return

    setEntregando(true)
    setError(null)

    try {
      const entrega = await registrarEntregaKit(corredor.inscripcionId, datos.dorsal, datos.chip)

      setCorredor((actual) =>
        actual
          ? {
              ...actual,
              habilitadoParaRetirarKit: false,
              inscripcion: {
                ...actual.inscripcion,
                estado: 'Confirmada',
              },
              entregaKit: entrega,
            }
          : actual,
      )

      setEntregaConfirmada(true)
    } catch (err) {
      console.error('Error al registrar la entrega:', err)

      setError(
        err instanceof ApiError ? err.message : 'No se pudo registrar la entrega del kit.',
      )
    } finally {
      setEntregando(false)
    }
  }

  async function resolverRequisito(accion: () => Promise<unknown>, mensajeError: string) {
    if (!dni || !carreraSeleccionada) return

    setResolviendoRequisito(true)
    setErrorRequisito(null)

    try {
      await accion()
      setCorredor(await buscarCorredorPorDni(carreraSeleccionada.id, dni))
    } catch (err) {
      console.error(mensajeError, err)
      setErrorRequisito(err instanceof ApiError ? err.message : mensajeError)
    } finally {
      setResolviendoRequisito(false)
    }
  }

  if (cargando) {
    return (
      <Container fluid as="main" className="d-flex flex-column px-3 px-md-4 py-2 py-md-3">
        <CabeceraDetalleCorredor
          vieneDeInscripciones={vieneDeInscripciones}
          onVolver={volverAlOrigen}
        />

        <div className="d-flex align-items-center justify-content-center gap-2 my-auto py-5 text-secondary">
          <Spinner animation="border" size="sm" variant="success" />
          <span>Buscando corredor...</span>
        </div>
      </Container>
    )
  }

  if (error && !corredor) {
    return (
      <Container fluid as="main" className="d-flex flex-column px-3 px-md-4 py-2 py-md-3">
        <CabeceraDetalleCorredor
          vieneDeInscripciones={vieneDeInscripciones}
          onVolver={volverAlOrigen}
        />

        <Alert variant="danger">{error}</Alert>
      </Container>
    )
  }

  if (!corredor) {
    return (
      <Container fluid as="main" className="d-flex flex-column px-3 px-md-4 py-2 py-md-3">
        <CabeceraDetalleCorredor
          vieneDeInscripciones={vieneDeInscripciones}
          onVolver={volverAlOrigen}
        />

        <Alert variant="warning" className="mb-0">
          No se encontró un corredor inscripto con el DNI ingresado en esta carrera.
        </Alert>
      </Container>
    )
  }

  return (
    <Container fluid as="main" className="d-flex flex-column px-3 px-md-4 py-2 py-md-3">
      <CabeceraDetalleCorredor
        nombreCorredor={nombreCompleto}
        vieneDeInscripciones={vieneDeInscripciones}
        onVolver={volverAlOrigen}
      />

      <Row className="g-3 flex-grow-1 align-items-stretch">
        <Col xs={12} md={5} lg={4} className="d-flex flex-column">
          <PanelInfoCorredorKits datos={corredor} />
        </Col>

        <Col xs={12} md={7} lg={8} className="d-flex flex-column">
          <AsignacionKitCard
            datos={corredor}
            productos={productos}
            entregando={entregando}
            entregaRecienConfirmada={entregaConfirmada}
            error={error}
            requisitos={
              <RequisitosPendientes
                datos={corredor}
                cantidadProductos={productos.reduce((total, item) => total + item.cantidad, 0)}
                procesando={resolviendoRequisito}
                error={errorRequisito}
                onConfirmarPago={() =>
                  resolverRequisito(
                    () => confirmarPagoInscripcion(corredor.inscripcionId),
                    'No se pudo registrar el pago.',
                  )
                }
                onAprobarApto={(fechaVencimiento) =>
                  resolverRequisito(
                    () => cargarAptoMedico(corredor.inscripcionId, fechaVencimiento),
                    'No se pudo cargar el apto médico.',
                  )
                }
              />
            }
            onEntregarKit={entregarKit}
            onLimpiarConfirmacion={() => setEntregaConfirmada(false)}
          />
        </Col>
      </Row>
    </Container>
  )
}

export default DetalleCorredor
