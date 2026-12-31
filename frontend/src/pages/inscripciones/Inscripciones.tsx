//frontend/src/pages/inscripciones/Inscripciones.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Container, Spinner } from 'react-bootstrap'
import { Undo2, UserRoundPlus } from 'lucide-react'

import FiltrosInscripcionesCard from './components/FiltrosInscripcionesCard'
import TablaInscripciones from './components/TablaInscripciones'

import { useCarrera } from '../../context/CarreraContext'
import { useCarreraActual } from '../../hooks/useCarreraActual'
import { useEstadoSesion } from '../../hooks/useEstadoSesion'
import { obtenerInscripciones } from '../../services/inscripcionService'
import { useVersionEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_INSCRIPCIONES } from '../../utils/tablasEnVivo'
import {
  filtrosInscripcionesSchema,
  type FiltrosInscripcionesForm,
} from '../../schemas/inscripcionFiltrosSchema'
import {
  obtenerOpcionesDistanciaCarrera,
  parsearDistanciaModalidad,
} from '../../utils/inscripcion'
import type {
  FiltrosListadoInscripciones,
  InscripcionListadoDTO,
} from '../../types/inscripcion'

// La página guardada en la sesión puede venir rota (vacía, 0 o negativa): en ese caso se usa la primera
const paginaValida = (pagina: unknown) =>
  typeof pagina === 'number' && Number.isInteger(pagina) && pagina >= 1 ? pagina : 1

const filtrosIniciales: FiltrosInscripcionesForm = {
  dni: '',
  distanciaModalidad: '',
  pago: '',
  estado: '',
}

function Inscripciones() {
  const navigate = useNavigate()
  const location = useLocation()
  const { nombreCarrera } = useParams()

  const { cargando: cargandoCarreras } = useCarrera()
  const carreraActual = useCarreraActual('entrega-kits')

  const [valoresFiltro, setValoresFiltro] = useEstadoSesion<FiltrosInscripcionesForm>(
    `inscripciones:${nombreCarrera}:filtros`,
    filtrosIniciales,
  )
  const [paginaActual, setPaginaActual] = useEstadoSesion(
    `inscripciones:${nombreCarrera}:pagina`,
    1,
  )

  const [inscripciones, setInscripciones] = useState<InscripcionListadoDTO[]>([])
  const [total, setTotal] = useState(0)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Cuántas filas entran sin scroll; hasta medirlas no se consulta nada
  const [filasPorPagina, setFilasPorPagina] = useState<number | null>(null)
  const filasAnteriores = useRef<number | null>(null)

  // Si cambia el alto disponible, se sigue mostrando la página donde estaba el primer corredor visible
  const cambiarFilasVisibles = useCallback(
    (filas: number) => {
      const anteriores = filasAnteriores.current
      filasAnteriores.current = filas
      setFilasPorPagina(filas)
      if (anteriores !== null && anteriores !== filas) {
        setPaginaActual((pagina) => Math.floor(((paginaValida(pagina) - 1) * anteriores) / filas) + 1)
      }
    },
    [setPaginaActual],
  )

  const cambiarFiltro = <K extends keyof FiltrosInscripcionesForm>(
    campo: K,
    valor: FiltrosInscripcionesForm[K],
  ) => {
    setValoresFiltro((actual) => ({ ...actual, [campo]: valor }))
    setPaginaActual(1)
  }

  const opcionesDistancia = useMemo(
    () => (carreraActual ? obtenerOpcionesDistanciaCarrera(carreraActual.distancias) : []),
    [carreraActual],
  )

  const validacionFiltros = useMemo(
    () => filtrosInscripcionesSchema.safeParse(valoresFiltro),
    [valoresFiltro],
  )

  const errorDni = !validacionFiltros.success
    ? validacionFiltros.error.flatten().fieldErrors.dni?.[0]
    : undefined

  const filtrosConsulta = useMemo<FiltrosListadoInscripciones | null>(() => {
    if (!carreraActual || !validacionFiltros.success || filasPorPagina === null) return null

    const datos = validacionFiltros.data
    const distancia = parsearDistanciaModalidad(datos.distanciaModalidad)

    return {
      carreraId: carreraActual.id,
      ...(datos.dni ? { dni: datos.dni } : {}),
      ...(distancia
        ? {
            kilometraje: distancia.kilometraje,
            tipoDistancia: distancia.tipoDistancia,
          }
        : {}),
      ...(datos.pago !== '' ? { pagado: datos.pago === 'true' } : {}),
      ...(datos.estado ? { estado: datos.estado } : {}),
      pagina: paginaValida(paginaActual),
      limite: filasPorPagina,
    }
  }, [carreraActual, validacionFiltros, paginaActual, filasPorPagina])

  // Se recarga sola cuando cambian las inscripciones (otra notebook, la web o este equipo)
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_INSCRIPCIONES)

  useEffect(() => {
    if (!filtrosConsulta) return

    let cancelado = false
    const silenciosa = esRecargaEnVivo()

    async function cargarInscripciones(filtrosActuales: FiltrosListadoInscripciones) {
      try {
        if (!silenciosa) setCargando(true)
        setError(null)

        const resultado = await obtenerInscripciones(filtrosActuales)

        if (cancelado) return

        setInscripciones(resultado.datos)
        setTotal(resultado.total)
        setTotalPaginas(resultado.totalPaginas)
      } catch (err) {
        // En una recarga en vivo, ante un error se deja lo que ya se mostraba
        if (cancelado || silenciosa) return

        setError(
          err instanceof Error ? err.message : 'No se pudieron cargar las inscripciones.',
        )
        setInscripciones([])
        setTotal(0)
        setTotalPaginas(1)
      } finally {
        if (!cancelado) setCargando(false)
      }
    }

    void cargarInscripciones(filtrosConsulta)

    return () => {
      cancelado = true
    }
  }, [filtrosConsulta, versionEnVivo, esRecargaEnVivo])

  // Corrige la página guardada si está rota o quedó fuera de rango (por ejemplo, al agrandar la ventana)
  useEffect(() => {
    if (paginaValida(paginaActual) !== paginaActual) setPaginaActual(1)
    else if (!cargando && total > 0 && paginaActual > totalPaginas) setPaginaActual(Math.max(1, totalPaginas))
  }, [cargando, total, paginaActual, totalPaginas, setPaginaActual])

  const handleIrAtras = () => {
    const pathVolver = location.pathname.replace(/\/inscripciones\/?$/, '/buscar-corredor')

    navigate({
      pathname: pathVolver,
      search: location.search,
    })
  }

  if (cargandoCarreras && !carreraActual) {
    return (
      <Container
        fluid
        as="main"
        className="h-100 d-flex align-items-center justify-content-center p-4"
      >
        <Spinner animation="border" variant="success" role="status">
          <span className="visually-hidden">Cargando carrera...</span>
        </Spinner>
      </Container>
    )
  }

  return (
    <Container
      fluid
      as="main"
      className="h-100 d-flex flex-column overflow-hidden px-3 px-md-4 py-2 py-md-3"
    >
      <header className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3 flex-shrink-0">
        <div>
          <h1 className="h3 fw-bold mb-1">
            {carreraActual ? `Inscripciones ${carreraActual.nombre}` : 'Inscripciones'}
          </h1>
          <p className="text-secondary mb-0">
            Consultá el padrón de corredores de esta carrera y el estado de entrega de sus kits.
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <Button
            type="button"
            variant="success"
            className="d-inline-flex align-items-center justify-content-center gap-2 fw-semibold"
            onClick={() =>
              navigate(`/clasificador/entrega-kits/${nombreCarrera}/inscripciones/nueva`)
            }
          >
            <UserRoundPlus size="1.05em" aria-hidden="true" />
            <span>Nueva inscripción</span>
          </Button>

          <Button
            type="button"
            variant="outline-success"
            className="d-inline-flex align-items-center justify-content-center gap-2 fw-semibold"
            onClick={handleIrAtras}
          >
            <Undo2 size="1.05em" aria-hidden="true" />
            <span>Volver a buscar corredor</span>
          </Button>
        </div>
      </header>

      <FiltrosInscripcionesCard
        valores={valoresFiltro}
        opcionesDistancia={opcionesDistancia}
        errorDni={errorDni}
        onCambiar={cambiarFiltro}
      />

      {error && (
        <Alert variant="danger" className="mb-3 flex-shrink-0">
          {error}
        </Alert>
      )}

      {!carreraActual ? (
        <Alert variant="warning" className="mb-0 flex-shrink-0">
          No se encontró una carrera seleccionada para mostrar sus inscripciones.
        </Alert>
      ) : (
        <TablaInscripciones
          inscripciones={inscripciones}
          cargando={cargando}
          paginaActual={paginaActual}
          totalPaginas={totalPaginas}
          total={total}
          onCambiarPagina={setPaginaActual}
                    onCambiarFilasVisibles={cambiarFilasVisibles}
          onVerDetalle={(inscripcionId) =>
            navigate(`/clasificador/entrega-kits/${nombreCarrera}/inscripciones/${inscripcionId}`)
          }
          onDarKit={(dni) =>
            navigate(
              `/clasificador/entrega-kits/${nombreCarrera}/${encodeURIComponent(dni)}`,
              { state: { desde: 'inscripciones' } },
            )
          }
        />
      )}
    </Container>
  )
}

export default Inscripciones
