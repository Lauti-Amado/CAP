//frontend/src/pages/administracion/Administracion.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Badge, Button, Card, Col, Container, Row, Spinner, Table } from 'react-bootstrap'
import { Award, Cpu, GitMerge, KeyRound, Pencil, Shapes, Trophy, UserCheck, UserCog, UserX, type LucideIcon } from 'lucide-react'
import type { EstadoUsuario, RolUsuario, UsuarioAdministracion } from '../../types/administracion'
import { cambiarEstadoUsuario, listarUsuarios } from '../../services/usuarioGestionService'
import ClavesRespaldoModal from '../../components/modales/ClavesRespaldoModal'
import ConfirmacionModal from '../../components/modales/ConfirmacionModal'
import { useDniDuplicados } from '../../hooks/useDniDuplicados'
import { useVersionEnVivo } from '../../hooks/useRecargaEnVivo'
import { TABLAS_USUARIOS } from '../../utils/tablasEnVivo'
import { useAuth } from '../../context/AuthContext'

type Atajo = {
  titulo: string
  descripcion: string
  icon: LucideIcon
  path?: string // sin path = pantalla todavía no creada
}

const RUTA_PERSONAS_DUPLICADAS = '/administrador/configuraciones/personas-duplicadas'

const atajos: Atajo[] = [
  {
    titulo: 'Grand Prix',
    descripcion: 'Alta e historial de temporadas.',
    icon: Trophy,
    path: '/administrador/configuraciones/grand-prix',
  },
  {
    titulo: 'Categorías',
    descripcion: 'Clasificaciones de corredores.',
    icon: Shapes,
    path: '/administrador/configuraciones/categorias',
  },
  {
    titulo: 'Configuración RFID',
    descripcion: 'Parámetros de cronometraje.',
    icon: Cpu,
    path: '/administrador/configuraciones/rfid',
  },
  {
    titulo: 'Certificados',
    descripcion: 'Plantillas de premiación.',
    icon: Award,
    path: '/administrador/configuraciones/certificados',
  },
  {
    titulo: 'Personas duplicadas',
    descripcion: 'Fusión de personas con el mismo DNI.',
    icon: GitMerge,
    path: RUTA_PERSONAS_DUPLICADAS,
  },
]

const estiloRol: Record<RolUsuario, { bg: string; text?: string }> = {
  Administrador: { bg: 'success' },
  Clasificador: { bg: 'primary-subtle', text: 'primary-emphasis' },
}

const estiloEstado: Record<EstadoUsuario, { bg: string; text: string }> = {
  Activo: { bg: 'success-subtle', text: 'success-emphasis' },
  Inactivo: { bg: 'secondary-subtle', text: 'secondary-emphasis' },
}

const celda = 'px-3 py-3'

function Administracion() {
  const navigate = useNavigate()
  const { usuario: sesion } = useAuth()
  const dniDuplicados = useDniDuplicados()
  const [mostrarClaves, setMostrarClaves] = useState(false)
  const [paginaActual, setPaginaActual] = useState(1)
  const [usuarios, setUsuarios] = useState<UsuarioAdministracion[]>([])
  const [total, setTotal] = useState(0)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aDesactivar, setADesactivar] = useState<UsuarioAdministracion | null>(null)
  const [cambiandoEstado, setCambiandoEstado] = useState<string | null>(null) // id del usuario
  const [errorEstado, setErrorEstado] = useState<string | null>(null)

  // Se recarga sola cuando cambian usuarios, roles o claves (por ejemplo, desde la web o desde otra notebook)
  const { version: versionEnVivo, esRecargaEnVivo } = useVersionEnVivo(TABLAS_USUARIOS)

  useEffect(() => {
    let activo = true
    const silenciosa = esRecargaEnVivo()
    if (!silenciosa) setCargando(true)
    setError(null)

    listarUsuarios(paginaActual)
      .then((respuesta) => {
        if (!activo) return
        setUsuarios(respuesta.datos)
        setTotal(respuesta.total)
        setTotalPaginas(respuesta.totalPaginas)
      })
      .catch((e) => {
        if (activo && !silenciosa) setError(e instanceof Error ? e.message : 'No se pudieron cargar los usuarios')
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => { activo = false }
  }, [paginaActual, versionEnVivo, esRecargaEnVivo])

  const cambiarEstado = async (usuario: UsuarioAdministracion, estado: EstadoUsuario) => {
    setCambiandoEstado(usuario.id)
    setErrorEstado(null)
    try {
      const actualizado = await cambiarEstadoUsuario(usuario.id, estado)
      setUsuarios((actuales) => actuales.map((u) => (u.id === actualizado.id ? actualizado : u)))
      setADesactivar(null)
    } catch (e) {
      setErrorEstado(e instanceof Error ? e.message : 'No se pudo cambiar el estado del usuario')
    } finally {
      setCambiandoEstado(null)
    }
  }

  // Activar no necesita confirmación; desactivar sí, porque corta la sesión y anula las claves
  const alternarEstado = (usuario: UsuarioAdministracion) => {
    if (usuario.estado === 'Activo') setADesactivar(usuario)
    else void cambiarEstado(usuario, 'Activo')
  }

  return (
    <Container fluid as="main" className="p-4 min-vh-100">
      {/* =========================
          ENCABEZADO
      ========================= */}
      <header className="mb-4">
        <h1 className="h2 fw-bold mb-1">Panel de Administración</h1>
        <p className="text-secondary small mb-0">
          Gestione la configuración global, roles de sistema y parámetros operativos de las carreras.
        </p>
      </header>

      {/* =========================
          ACCESOS
      ========================= */}
      <Row as="section" xs={1} sm={2} md={3} xl={5} className="g-3 mb-3 justify-content-center" aria-label="Accesos de administración">
        {atajos.map(({ titulo, descripcion, icon: Icon, path }) => {
          // El detector avisa cuántos DNI están repetidos; la fusión se hace en la pantalla de destino
          const aviso = path === RUTA_PERSONAS_DUPLICADAS ? dniDuplicados : 0

          return (
          <Col key={titulo}>
            <Button
              variant="light"
              className="border shadow-sm h-100 w-100 p-3 text-start"
              onClick={() => path && navigate(path)}
            >
              <span className="d-flex justify-content-between align-items-start mb-3">
                <span className="d-inline-flex rounded bg-primary-subtle text-primary p-2">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {aviso > 0 && (
                  <Badge pill bg="warning" text="dark" title={`${aviso} DNI con más de una persona`}>
                    {aviso} para revisar
                  </Badge>
                )}
              </span>
              <span className="d-block h6 fw-bold mb-1">{titulo}</span>
              <span className="d-block text-secondary small">{descripcion}</span>
            </Button>
          </Col>
          )
        })}
      </Row>

      {/* =========================
          CLAVES DE RESPALDO
      ========================= */}
      <div className="mb-4">
        <Button
          variant="outline-danger"
          size="sm"
          className="d-inline-flex align-items-center gap-2"
          onClick={() => setMostrarClaves(true)}
        >
          <KeyRound size={14} aria-hidden="true" />
          Claves de respaldo
        </Button>
      </div>

      {/* =========================
          GESTIÓN DE USUARIOS
      ========================= */}
      <Card className="border rounded-3 overflow-hidden">
        <Card.Body className="p-3 pb-2">
          <Card.Title as="h2" className="h5 fw-bold mb-1 d-flex align-items-center gap-2">
            <UserCog size={18} className="text-success" aria-hidden="true" />
            Gestión de Usuarios
          </Card.Title>
          <Card.Text className="text-secondary small mb-0">
            Administre el acceso al sistema CAP Gestión.
          </Card.Text>
        </Card.Body>

        {errorEstado && (
          <Alert variant="danger" dismissible onClose={() => setErrorEstado(null)} className="mx-3 py-2 small">
            {errorEstado}
          </Alert>
        )}

        <div className="table-responsive">
          <Table hover className="align-middle mb-0 small">
            <thead className="table-light">
              <tr>
                <th className={`${celda} fw-semibold text-body-secondary`}>Nombre</th>
                <th className={`${celda} fw-semibold text-body-secondary`}>DNI</th>
                <th className={`${celda} fw-semibold text-body-secondary`}>Correo</th>
                <th className={`${celda} fw-semibold text-body-secondary`}>Roles</th>
                <th className={`${celda} fw-semibold text-body-secondary`}>Estado</th>
                <th className={`${celda} fw-semibold text-body-secondary text-end`}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando && (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <span className="spinner-border spinner-border-sm" role="status" aria-label="Cargando" />
                  </td>
                </tr>
              )}

              {!cargando && error && (
                <tr>
                  <td colSpan={6} className="text-center text-danger py-4">{error}</td>
                </tr>
              )}

              {!cargando && !error && usuarios.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-secondary py-4">No hay usuarios para mostrar.</td>
                </tr>
              )}

              {!cargando && !error && usuarios.map((usuario) => {
                const activo = usuario.estado === 'Activo'
                const esSesionPropia = usuario.id === sesion?.id
                const IconoEstado = activo ? UserX : UserCheck
                const accionEstado = activo ? 'Desactivar' : 'Activar'

                return (
                <tr key={usuario.id}>
                  <td className={`${celda} fw-semibold`}>{usuario.nombre}</td>
                  <td className={celda}>{usuario.dni}</td>
                  <td className={celda}>{usuario.correo}</td>
                  <td className={celda}>
                    <div className="d-flex flex-wrap gap-1">
                      {usuario.roles.map((rol) => (
                        <Badge key={rol} pill bg={estiloRol[rol].bg} text={estiloRol[rol].text}>
                          {rol}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className={celda}>
                    <Badge pill bg={estiloEstado[usuario.estado].bg} text={estiloEstado[usuario.estado].text}>
                      {usuario.estado}
                    </Badge>
                  </td>
                  <td className={`${celda} text-end text-nowrap`}>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="text-secondary p-1"
                      aria-label={`Editar roles de ${usuario.nombre}`}
                      onClick={() => navigate(`/administrador/configuraciones/${usuario.id}`)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </Button>
                    {/* Nadie puede desactivarse a sí mismo: así siempre queda un administrador activo */}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className={`p-1 ${activo ? 'text-danger' : 'text-success'}`}
                      aria-label={`${accionEstado} a ${usuario.nombre}`}
                      title={esSesionPropia ? 'No podés desactivar tu propio usuario' : `${accionEstado} usuario`}
                      disabled={esSesionPropia || cambiandoEstado === usuario.id}
                      onClick={() => alternarEstado(usuario)}
                    >
                      {cambiandoEstado === usuario.id
                        ? <Spinner animation="border" size="sm" aria-hidden="true" />
                        : <IconoEstado size={14} aria-hidden="true" />}
                    </Button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </Table>
        </div>

        <Card.Footer className="bg-white border-top-0 d-flex justify-content-between align-items-center small text-secondary px-3 py-3">
          <span>Mostrando {usuarios.length} de {total} usuarios</span>
          <div className="d-flex gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              size="sm"
              disabled={paginaActual === 1}
              onClick={() => setPaginaActual(paginaActual - 1)}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline-secondary"
              size="sm"
              disabled={paginaActual === totalPaginas}
              onClick={() => setPaginaActual(paginaActual + 1)}
            >
              Siguiente
            </Button>
          </div>
        </Card.Footer>
      </Card>

      <ClavesRespaldoModal show={mostrarClaves} onCerrar={() => setMostrarClaves(false)} />

      <ConfirmacionModal
        show={aDesactivar !== null}
        titulo="Desactivar usuario"
        descripcion={`${aDesactivar?.nombre ?? ''} no va a poder iniciar sesión, ni con el acceso de contingencia, y se anulan sus claves de respaldo. Si tiene la sesión abierta, la pierde. Lo podés volver a activar cuando quieras.`}
        textoConfirmar="Desactivar"
        iconoConfirmar={<UserX size={16} aria-hidden="true" />}
        cargando={aDesactivar !== null && cambiandoEstado === aDesactivar.id}
        onConfirmar={() => aDesactivar && void cambiarEstado(aDesactivar, 'Inactivo')}
        onCancelar={() => setADesactivar(null)}
      />
    </Container>
  )
}

export default Administracion