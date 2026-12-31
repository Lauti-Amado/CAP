//frontend/src/pages/administracion/categorias/ConfiguracionClasificaciones.tsx
import { useCallback, useEffect, useState } from 'react';
import { useRecargaEnVivo } from '../../../hooks/useRecargaEnVivo';
import { TABLAS_CATEGORIAS } from '../../../utils/tablasEnVivo';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Lock, Pencil, Plus, Shapes, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, Col, Container, Modal, Row, Spinner} from 'react-bootstrap';
import { ApiError } from '../../../services/apiService';
import { eliminarCategoria, listarCategorias} from '../../../services/categoriaService';
import type { CategoriaDTO } from '../../../types/categoria';

const esCategoriaProtegida = (nombre: string) =>
  ['Edad CAP', 'Discapacidades', 'Sexo'].some(
    (nombreProtegido) =>
      nombreProtegido.toLowerCase() === nombre.trim().toLowerCase()
  );

// Cantidad de criterios que se adelantan como etiquetas en la tarjeta; el resto se ve al desplegar
const CRITERIOS_ADELANTADOS = 3;

type TarjetaCategoriaProps = {
  categoria: CategoriaDTO;
  protegida: boolean;
  onEditar: () => void;
  onEliminar: () => void;
};

function TarjetaCategoria({ categoria, protegida, onEditar, onEliminar }: TarjetaCategoriaProps) {
  const [desplegada, setDesplegada] = useState(false);

  const { criterios } = categoria;
  const adelantados = criterios.slice(0, CRITERIOS_ADELANTADOS);
  const restantes = criterios.length - adelantados.length;
  const idCriterios = `criterios-${categoria.id}`;

  return (
    <Card
      className="h-100 shadow-sm"
      style={{
        borderColor: '#e6e9f3',
        borderTop: `3px solid ${protegida ? '#6b7280' : '#087f3f'}`,
        borderRadius: '10px',
        overflow: 'hidden',
      }}
    >
      <Card.Body className="d-flex flex-column p-3">

        {/* ICONO, NOMBRE Y CANTIDAD DE CRITERIOS */}
        <div className="d-flex align-items-start gap-3 mb-2">
          <span
            className="d-inline-flex align-items-center justify-content-center flex-shrink-0"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: protegida ? '#eff3f0' : '#e8f5eb',
              color: protegida ? '#657069' : '#217947',
            }}
          >
            <Shapes size={18} aria-hidden="true" />
          </span>

          <div className="flex-grow-1" style={{ minWidth: 0 }}>
            <Card.Title
              className="h6 fw-bold mb-1 text-break"
              style={{ color: '#172033' }}
            >
              {categoria.nombre}
            </Card.Title>

            <div className="d-flex flex-wrap align-items-center gap-1">
              <Badge pill bg="success-subtle" text="success-emphasis" className="fw-semibold">
                {criterios.length} {criterios.length === 1 ? 'criterio' : 'criterios'}
              </Badge>
              {protegida && (
                <Badge
                  pill
                  bg="secondary-subtle"
                  text="secondary-emphasis"
                  className="fw-semibold d-inline-flex align-items-center gap-1"
                >
                  <Lock size={10} aria-hidden="true" />
                  Fija
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* DESCRIPCIÓN (máximo 2 líneas; completa al pasar el mouse) */}
        <Card.Text
          className="small mb-3"
          title={categoria.descripcion || undefined}
          style={{
            color: categoria.descripcion ? '#637069' : '#8a938d',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {categoria.descripcion || 'Sin descripción.'}
        </Card.Text>

        {/* CRITERIOS */}
        {criterios.length === 0 ? (
          <p className="small mb-0" style={{ color: '#8a938d' }}>
            Sin criterios definidos.
          </p>
        ) : (
          <div className="mt-auto">
            {!desplegada && (
              <div className="d-flex flex-wrap gap-1">
                {adelantados.map((criterio, indice) => (
                  <span
                    key={`${criterio.nombre}-${indice}`}
                    className="text-truncate"
                    title={`${criterio.nombre}: ${criterio.valor}`}
                    style={{
                      maxWidth: '100%',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      border: '1px solid #e6e9f3',
                      backgroundColor: '#f8faf9',
                      color: '#172033',
                      fontSize: '11px',
                      fontWeight: 500,
                    }}
                  >
                    {criterio.nombre}
                  </span>
                ))}
              </div>
            )}

            {desplegada && (
              <ul
                id={idCriterios}
                className="list-unstyled small mb-0"
                style={{ maxHeight: '180px', overflowY: 'auto' }}
              >
                {criterios.map((criterio, indice) => (
                  <li
                    key={`${criterio.nombre}-${indice}`}
                    className="d-flex justify-content-between align-items-baseline gap-2 py-1"
                    style={{ borderBottom: '1px solid #eef1f4' }}
                  >
                    <span className="fw-semibold text-break" style={{ color: '#172033' }}>
                      {criterio.nombre}
                    </span>
                    <span className="text-end text-break" style={{ color: '#637069' }}>
                      {criterio.valor}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {(restantes > 0 || desplegada) && (
              <Button
                variant="link"
                size="sm"
                className="p-0 mt-2 text-decoration-none d-inline-flex align-items-center gap-1 fw-semibold"
                style={{ color: '#006c35', fontSize: '12px' }}
                aria-expanded={desplegada}
                aria-controls={idCriterios}
                onClick={() => setDesplegada((v) => !v)}
              >
                {desplegada ? (
                  <>
                    Ver menos
                    <ChevronUp size={14} aria-hidden="true" />
                  </>
                ) : (
                  <>
                    Ver los {criterios.length} criterios
                    <ChevronDown size={14} aria-hidden="true" />
                  </>
                )}
              </Button>
            )}
          </div>
        )}

      </Card.Body>

      {/* ACCIONES */}
      <Card.Footer className="bg-white d-flex justify-content-end align-items-center gap-2 px-3 py-2" style={{ borderColor: '#e6e9f3' }}>
        {protegida ? (
          <span className="small me-auto" style={{ color: '#8a938d' }}>
            Categoría del sistema: no se puede editar ni eliminar.
          </span>
        ) : (
          <>
            <Button
              variant="outline-secondary"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              aria-label={`Editar ${categoria.nombre}`}
              onClick={onEditar}
            >
              <Pencil size={13} aria-hidden="true" />
              Editar
            </Button>
            <Button
              variant="outline-danger"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              aria-label={`Eliminar ${categoria.nombre}`}
              onClick={onEliminar}
            >
              <Trash2 size={13} aria-hidden="true" />
              Eliminar
            </Button>
          </>
        )}
      </Card.Footer>
    </Card>
  );
}

function ConfiguracionClasificaciones() {
  const navigate = useNavigate();

  const [categorias, setCategorias] = useState<CategoriaDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [porEliminar, setPorEliminar] = useState<CategoriaDTO | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // Cargar categorías
  // silenciosa: sin ruedita ni mensaje de error (recarga en vivo)
  const cargarCategorias = useCallback(async (silenciosa = false) => {
    if (!silenciosa) {
      setCargando(true);
      setError('');
    }

    try {
      setCategorias(await listarCategorias());
    } catch (e) {
      if (silenciosa) return;
      setError(
        e instanceof ApiError
          ? e.message
          : 'No se pudieron cargar las categorías.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarCategorias();
  }, [cargarCategorias]);

  useRecargaEnVivo(TABLAS_CATEGORIAS, () => cargarCategorias(true));

  // Confirmar eliminación
  const confirmarEliminacion = async () => {
    if (!porEliminar) return;

    setEliminando(true);
    setError('');

    try {
      await eliminarCategoria(porEliminar.id);
      setPorEliminar(null);
      await cargarCategorias();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : 'No se pudo eliminar la categoría.'
      );
    } finally {
      setEliminando(false);
    }
  };

  return (
    <Container fluid className="main-content p-4">

      {/* ENCABEZADO */}
      <header className="mb-4">
        <h1 className="h2 fw-bold mb-1">
          Administración de categorías
        </h1>

        <p className="text-secondary mb-0">
          Configurá las categorías que se utilizan en la modalidad de
          clasificación por categorías.
        </p>
      </header>

      {/* TÍTULO Y BOTÓN NUEVA CATEGORÍA */}
      <Row className="align-items-center justify-content-between g-3 mb-3">

        <Col>
          <h2 className="h6 fw-bold mb-1">
            Categorías configuradas
          </h2>

          <p className="text-secondary small mb-0">
            Las modalidades General y Por discapacidades son fijas
            y no se administran desde aquí.
          </p>
        </Col>

        <Col xs="auto">
          <Button
            variant="success"
            size="sm"
            className="d-inline-flex align-items-center gap-2 fw-semibold"
            onClick={() =>
              navigate('/administrador/configuraciones/categorias/nueva')
            }
          >
            <Plus size={14} aria-hidden="true" />
            Nueva categoría
          </Button>
        </Col>

      </Row>

      {/* MENSAJE DE ERROR */}
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}

      {/* ESTADO DE CARGA */}
      {cargando ? (

        <div
          className="d-flex align-items-center gap-2 text-secondary py-4"
          role="status"
        >
          <Spinner animation="border" size="sm" />
          <span>Cargando categorías...</span>
        </div>

      ) : categorias.length === 0 ? (

        /* SIN CATEGORÍAS */
        <Card>
          <Card.Body className="text-center py-5">

            <h3 className="h6 fw-bold">
              Todavía no hay categorías configuradas
            </h3>

            <p className="text-secondary small mb-3">
              Creá una categoría para utilizarla en la clasificación
              de corredores.
            </p>

            <Button
              variant="success"
              size="sm"
              onClick={() =>
                navigate('/administrador/configuraciones/categorias/nueva')
              }
            >
              <Plus size={14} className="me-1" aria-hidden="true" />
              Nueva categoría
            </Button>

          </Card.Body>
        </Card>

      ) : (

        /* LISTADO DE CATEGORÍAS */
        <Row className="g-3" aria-label="Categorías configuradas">

          {categorias.map((categoria) => (
            <Col xs={12} md={6} xl={4} key={categoria.id}>
              <TarjetaCategoria
                categoria={categoria}
                protegida={esCategoriaProtegida(categoria.nombre)}
                onEditar={() =>
                  navigate(`/administrador/configuraciones/categorias/${categoria.id}`)
                }
                onEliminar={() => setPorEliminar(categoria)}
              />
            </Col>
          ))}

        </Row>
      )}

      {/* MODAL DE CONFIRMACIÓN */}
      <Modal
        show={porEliminar !== null}
        onHide={() => setPorEliminar(null)}
        centered
        backdrop={eliminando ? 'static' : true}
        keyboard={!eliminando}
      >

        <Modal.Header closeButton={!eliminando}>
          <Modal.Title className="h5">
            Eliminar categoría
          </Modal.Title>
        </Modal.Header>

        <Modal.Body>
          ¿Deseás eliminar{' '}
          <strong>{porEliminar?.nombre}</strong>?
          Esta acción no se puede deshacer.
        </Modal.Body>

        <Modal.Footer>

          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => setPorEliminar(null)}
            disabled={eliminando}
          >
            Cancelar
          </Button>

          <Button
            variant="danger"
            size="sm"
            onClick={() => void confirmarEliminacion()}
            disabled={eliminando}
          >
            {eliminando ? (
              <>
                <Spinner
                  animation="border"
                  size="sm"
                  className="me-2"
                />
                Eliminando...
              </>
            ) : (
              'Eliminar'
            )}
          </Button>

        </Modal.Footer>

      </Modal>

    </Container>
  );
}

export default ConfiguracionClasificaciones;