//frontend/src/pages/clasificacion/DashboardClasificacion.tsx
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Row } from 'react-bootstrap';
import { AlertTriangle, CalendarDays, Clock, MapPin, Play, Ruler, Square,} from 'lucide-react';
import EstadoCarreraBadge from '../../components/carrera/EstadoCarreraBadge';
import ParticipantesCard from '../../components/clasificacion/ParticipantesCard';
import EstadisticasClasificacion from '../../components/clasificacion/EstadisticasClasificacion';
import FinalizarCarreraModal from './modales/FinalizarCarreraModal';
import AvisoContingenciaRfid from '../../components/rfid/AvisoContingenciaRfid';
import { useCronometroCarrera } from '../../hooks/useCronometroCarrera';
import { useAuth } from '../../context/AuthContext';
import { useCarrera } from '../../context/CarreraContext';
import { useCarreraActual } from '../../hooks/useCarreraActual';
import { ApiError } from '../../services/apiService';
import { iniciarCarrera, finalizarCarrera } from '../../services/carreraService';
import { useClasificacion } from '../../hooks/useClasificacion';
import { useResumenClasificacion } from '../../hooks/useResumenClasificacion';
import { clasificacionAParticipante } from '../../utils/clasificacionUtils';
import type { EstadoClasificacionApi } from '../../types/clasificacionApi';

const DashboardClasificacion = () => {
  const navigate = useNavigate();
  const { nombreCarrera } = useParams();
  const { tieneRol } = useAuth();
  const { recargar } = useCarrera();
  const carrera = useCarreraActual();
  const { estado, transcurrido } = useCronometroCarrera(carrera);

  const [mostrarFinalizar, setMostrarFinalizar] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clasificación paginada desde el backend
  const {
    datos,
    total,
    totalPaginas,
    cargando: cargandoClasificacion,
    error: errorDatos,
    filtros,
    cambiarFiltro,
    cambiarPagina,
  } = useClasificacion(carrera?.id);

  // Totales de la carrera (independientes de la página y los filtros de la tabla)
  const resumen = useResumenClasificacion(carrera?.id, true);

  const ejecutar = async (accion: (id: string) => Promise<unknown>) => {
    if (!carrera || procesando) return;

    setProcesando(true);
    setError(null);

    try {
      await accion(carrera.id);
      await recargar();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : 'No se pudo completar la acción.',
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleIniciarCarrera = () => void ejecutar(iniciarCarrera);

  const confirmarFinalizacion = async () => {
    await ejecutar(finalizarCarrera);
    setMostrarFinalizar(false);
  };

  if (!carrera) {
    return (
      <main className="p-4">
        <p className="text-secondary">No se encontró la carrera.</p>
      </main>
    );
  }

  const esAdministrador = tieneRol('Administrador');

  const puedeIniciar = esAdministrador && carrera.estado === 'Entrega_kits';

  const motivoNoIniciar = !esAdministrador
    ? 'Solo un administrador puede iniciar la carrera.'
    : 'La carrera debe estar en etapa de entrega de kits.';

  const distanciaTexto = [...new Set(carrera.distancias.map((d) => d.kilometraje))]
    .sort((a, b) => a - b)
    .map((km) => `${km} km`)
    .join(' · ');

  const fechaTexto = new Date(carrera.fechaHoraCarrera).toLocaleDateString(
    'es-AR',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    },
  );

  const lugarTexto = `${carrera.lugar.nombre}, ${carrera.lugar.localidad}`;

  return (
    <main
      className="p-4"
      style={{ minHeight: '100vh', backgroundColor: '#f8f9ff' }}
    >
      <header className="mb-4">
        <h1
          className="mb-2 text-dark"
          style={{ fontSize: '2rem', fontWeight: 800 }}
        >
          Dashboard de Clasificación
        </h1>

        <p
          className="mb-0 d-flex flex-wrap align-items-center gap-2 text-muted"
          style={{ fontSize: '0.85rem' }}
        >
          <span className="d-inline-flex align-items-center gap-1">
            <Ruler size={14} aria-hidden="true" />
            {distanciaTexto}
          </span>
          <span aria-hidden="true">•</span>
          <span className="d-inline-flex align-items-center gap-1">
            <CalendarDays size={14} aria-hidden="true" />
            {fechaTexto}
          </span>
          <span aria-hidden="true">•</span>
          <span className="d-inline-flex align-items-center gap-1">
            <MapPin size={14} aria-hidden="true" />
            {lugarTexto}
          </span>
        </p>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <AvisoContingenciaRfid enCurso={carrera.estado === 'En_curso'} />

      <Card
        className="mb-4 shadow-sm"
        style={{ borderLeft: '4px solid #22c55e', borderRadius: '8px' }}
      >
        <Card.Body className="d-flex flex-wrap justify-content-between align-items-center gap-3 p-4">
          <div>
            <EstadoCarreraBadge estado={estado} />

            <div
              className="mt-2 text-uppercase text-muted fw-semibold"
              style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}
            >
              TIEMPO DE CARRERA
            </div>

            <div
              className="fw-bold text-dark font-monospace"
              style={{
                fontSize: '2.8rem',
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {transcurrido}
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            {estado === 'sin-iniciar' && (
              <div className="text-end">
                <Button
                  className="d-inline-flex align-items-center gap-2 px-4 py-2 fw-bold text-white border-0"
                  style={{ backgroundColor: '#16a34a' }}
                  disabled={!puedeIniciar || procesando}
                  onClick={handleIniciarCarrera}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = '#15803d')
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = '#16a34a')
                  }
                >
                  <Play size={14} fill="currentColor" aria-hidden="true" />
                  INICIAR CARRERA
                </Button>

                {!puedeIniciar && (
                  <p
                    className="mt-1 mb-0 text-muted text-start"
                    style={{ fontSize: '0.72rem', maxWidth: '260px' }}
                  >
                    {motivoNoIniciar}
                  </p>
                )}
              </div>
            )}

            {estado === 'en-curso' && (
              <div className="text-end">
                <Button
                  className="d-inline-flex align-items-center gap-2 px-4 py-2 fw-bold text-white border-0"
                  style={{ backgroundColor: '#b91c1c' }}
                  onClick={() => setMostrarFinalizar(true)}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = '#991b1b')
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = '#b91c1c')
                  }
                  disabled={!esAdministrador || procesando}
                >
                  <Square size={13} fill="currentColor" aria-hidden="true" />
                  DETENER CARRERA
                </Button>

                {esAdministrador ? (
                  <p
                    className="d-flex align-items-center gap-1 mt-1 mb-0 text-danger text-start"
                    style={{ fontSize: '0.72rem', maxWidth: '260px' }}
                  >
                    <AlertTriangle
                      size={12}
                      className="flex-shrink-0"
                      aria-hidden="true"
                    />
                    Detener la carrera finalizará el cronómetro oficial.
                  </p>
                ) : (
                  <p
                    className="mt-1 mb-0 text-muted text-start"
                    style={{ fontSize: '0.72rem', maxWidth: '260px' }}
                  >
                    Solo un administrador puede detener la carrera.
                  </p>
                )}
              </div>
            )}
          </div>
        </Card.Body>
      </Card>

      {errorDatos && (
        <div className="alert alert-danger" role="alert">
          {errorDatos}
        </div>
      )}

      <EstadisticasClasificacion
        participantes={resumen?.participantes ?? 0}
        llegados={resumen?.llegados ?? 0}
        pendientes={resumen?.pendientes ?? 0}
        progreso={resumen?.progreso ?? 0}
      />

      <Row className="g-4">
        {/* Participantes */}
        <Col xs={12} lg={8}>
          <ParticipantesCard
            participantes={datos.map(clasificacionAParticipante)}
            onVerClasificacion={(p) =>
              navigate(`/clasificador/clasificaciones/${nombreCarrera}/${p.id}`)
            }
            paginaActual={filtros.pagina ?? 1}
            totalPaginas={totalPaginas}
            total={total}
            onCambiarPagina={cambiarPagina}
            busqueda={filtros.busqueda ?? ''}
            onBusquedaChange={(v) => cambiarFiltro('busqueda', v || undefined)}
            filtroEstado={filtros.estado ?? ''}
            onFiltroEstadoChange={(v) =>
              cambiarFiltro('estado', (v || undefined) as EstadoClasificacionApi | undefined)
            }
            filtroDistancia={filtros.distancia ? String(filtros.distancia) : ''}
            onFiltroDistanciaChange={(v) =>
              cambiarFiltro('distancia', v ? Number(v) : undefined)
            }
            filtroSexo={filtros.sexo ?? ''}
            onFiltroSexoChange={(v) =>
              cambiarFiltro('sexo', (v || undefined) as 'Masculino' | 'Femenino' | undefined)
            }
            cargando={cargandoClasificacion}
          />
        </Col>

        {/* Acciones rápidas */}
        <Col xs={12} lg={4}>
          <Card className="h-100 shadow-sm border" style={{ borderRadius: '8px' }}>
            <Card.Body className="d-flex flex-column p-4">
              <h3
                className="text-uppercase text-muted fw-bold mb-3"
                style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}
              >
                ACCIONES RÁPIDAS
              </h3>

              <Button
                className="flex-grow-1 d-flex flex-column align-items-center justify-content-center text-center gap-2 p-4 text-white border-0"
                style={{
                  backgroundColor: '#16a34a',
                  borderRadius: '8px',
                  minHeight: '180px',
                }}
                onClick={() =>
                  navigate(`/clasificador/clasificaciones/${nombreCarrera}/tiempo-real`)
                }
                onMouseEnter={(e) =>
                  (e.currentTarget.style.backgroundColor = '#15803d')
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.backgroundColor = '#16a34a')
                }
              >
                <span
                  className="d-inline-flex align-items-center justify-content-center rounded-circle"
                  style={{
                    width: '64px',
                    height: '64px',
                    backgroundColor: 'rgba(255, 255, 255, 0.2)',
                  }}
                >
                  <Clock size={28} aria-hidden="true" />
                </span>

                <strong className="fs-5">Clasificaciones en tiempo real</strong>

                <span className="text-white-50" style={{ fontSize: '0.85rem' }}>
                  Seguimiento en directo
                </span>
              </Button>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <FinalizarCarreraModal
        show={mostrarFinalizar}
        nombreCarrera={carrera.nombre}
        tiempoTranscurrido={transcurrido}
        estadoActual="EN CURSO"
        onConfirmar={() => void confirmarFinalizacion()}
        onCancelar={() => setMostrarFinalizar(false)}
      />
    </main>
  );
};

export default DashboardClasificacion;
