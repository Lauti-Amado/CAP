//frontend/src/pages/grandPrix/GrandPrix.tsx
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Button,
  Card,
  Col,
  Container,
  Form,
  InputGroup,
  Row,
} from 'react-bootstrap'
import {
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  Table as TableIcon,
} from 'lucide-react'
import {
  grandPrixStandings,
  leerGrandPrix,
  type PosicionGrandPrix,
} from './grandPrixData'
import { Tabla, type Columna } from '../../components/tabla/Tabla'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

export default function GrandPrix() {
  const { temporada: circuitId } = useParams()
  const navigate = useNavigate()
  const [tipoSeleccionado, setTipoSeleccionado] = useState('')
  const [criterioSeleccionado, setCriterioSeleccionado] = useState('')
  const [search, setSearch] = useState('')
  const [circuits] = useState(leerGrandPrix)
  const [paginaActual, setPaginaActual] = useState(1)

  const itemsPorPagina = 10

  const circuito = circuits.find((item) => item.id === circuitId) ?? circuits[0]
  const year = circuito?.year
  const posiciones = grandPrixStandings.filter((fila) => fila.idGrandPrix === circuito?.id)
  const tipos = [...new Set(posiciones.map((fila) => fila.tipo_clasificacion))]
  const tipo = tipos.find((item) => item === tipoSeleccionado) ?? tipos[0]
  const posicionesPorTipo = posiciones.filter((fila) => fila.tipo_clasificacion === tipo)
  const criterios = [...new Set(posicionesPorTipo.map((fila) => fila.criterio))]
  const criterio = criterios.find((item) => item === criterioSeleccionado) ?? criterios[0]
  const consulta = search.trim().toLocaleLowerCase('es-AR')

  const filtered = posicionesPorTipo
    .filter(({ criterio: criterioFila, corredor }) =>
      criterioFila === criterio &&
      `${corredor.nombreApellido} ${corredor.dni}`.toLocaleLowerCase('es-AR').includes(consulta)
    )
    .sort((a, b) => a.puesto - b.puesto)

  const totalPaginas = Math.max(1, Math.ceil(filtered.length / itemsPorPagina))

  const paginaVisible = Math.min(paginaActual, totalPaginas)
  const inicio = (paginaVisible - 1) * itemsPorPagina
  const datosPaginados = filtered.slice(inicio, inicio + itemsPorPagina).map((fila) => ({
    ...fila,
    id: fila.corredor.idUsuario,
  }))

  const columnas: Columna<PosicionGrandPrix>[] = useMemo(
    () => [
      {
        titulo: 'Puesto',
        key: 'puesto',
        render: (runner) => {
          let positionStyle: React.CSSProperties = {
            width: '24px',
            height: '24px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
            fontWeight: 700,
          }

          if (runner.puesto === 1) {
            positionStyle = {
              ...positionStyle,
              border: '1px solid #e6d8aeff',
              color: '#b88600',
              backgroundColor: '#fff7d9',
            }
          } else if (runner.puesto === 2) {
            positionStyle = {
              ...positionStyle,
              border: '1px solid #9ba7b3',
              color: '#333333',
              backgroundColor: '#f3f6fa',
            }
          } else if (runner.puesto === 3) {
            positionStyle = {
              ...positionStyle,
              border: '1px solid #e18b4c',
              color: '#b65c1e',
              backgroundColor: '#fff3eb',
            }
          }

          return <span style={positionStyle}>{runner.puesto}</span>
        },
      },
      {
        titulo: 'Corredor',
        key: 'name',
        render: (runner) => (
          <div className="d-flex align-items-center gap-2">
            <i
              style={{
                width: '30px',
                height: '30px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%',
                backgroundColor: '#dfe7f1',
                color: '#526173',
                fontSize: '0.8rem',
                fontStyle: 'normal',
                fontWeight: 700,
              }}
            >
              {runner.corredor.nombreApellido.split(' ').slice(0, 2).map((parte) => parte[0]).join('')}
            </i>
            <b style={{ fontSize: '0.8rem' }}>{runner.corredor.nombreApellido}</b>
          </div>
        ),
      },
      {
        titulo: 'DNI',
        key: 'dni',
        render: (runner) => <span style={{ fontSize: '0.8rem' }}>{runner.corredor.dni}</span>,
      },
      {
        titulo: 'Puntos Totales',
        key: 'points',
        alinear: 'right',
        render: (runner) => (
          <div className="text-end">
            <strong style={{ color: '#06763d', fontSize: '0.8rem' }}>
              {runner.puntajeTotal.toLocaleString('es-AR')}
            </strong>
          </div>
        ),
      },
    ],
    []
  )

  // ==========================
  // FUNCIONES DE EXPORTACIÓN
  // ==========================

  // 1. Exportar a CSV (JavaScript Nativo)
  const handleExportCSV = () => {
    if (filtered.length === 0) return

    const headers = ['PUESTO', 'CORREDOR', 'DNI', 'PUNTOS TOTALES']
    const rows = filtered.map((r) => [
      r.puesto,
      `"${r.corredor.nombreApellido}"`,
      `"${r.corredor.dni}"`,
      r.puntajeTotal,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `grand_prix_${year}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // 2. Exportar a Excel (.xlsx usando SheetJS / xlsx)
  const handleExportExcel = () => {
    if (filtered.length === 0) return

    const datosParaExcel = filtered.map((r) => ({
      Puesto: r.puesto,
      Corredor: r.corredor.nombreApellido,
      DNI: r.corredor.dni,
      'Puntos Totales': r.puntajeTotal,
    }))

    const worksheet = XLSX.utils.json_to_sheet(datosParaExcel)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Clasificación Grand Prix')

    XLSX.writeFile(workbook, `grand_prix_${year}.xlsx`)
  }

  // 3. Exportar a PDF (Usando jsPDF y jspdf-autotable)
  const handleExportPDF = () => {
    if (filtered.length === 0) return

    const doc = new jsPDF()

    doc.setFontSize(16)
    doc.text(`Clasificación - Grand Prix ${year}`, 14, 20)

    doc.setFontSize(10)
    doc.setTextColor(100)
    doc.text(
      `Filtros: ${tipo} | ${criterio} | Generado el: ${new Date().toLocaleDateString()}`,
      14,
      28
    )

    const columnasPDF = ['Puesto', 'Corredor', 'DNI', 'Puntos Totales']
    const filasPDF = filtered.map((r) => [
      r.puesto,
      r.corredor.nombreApellido,
      r.corredor.dni,
      r.puntajeTotal.toLocaleString('es-AR'),
    ])

    autoTable(doc, {
      head: [columnasPDF],
      body: filasPDF,
      startY: 35,
      theme: 'grid',
      headStyles: { fillColor: [22, 163, 74] }, // Color verde institucional (#16a34a)
      styles: { fontSize: 9 },
    })

    doc.save(`grand_prix_${year}.pdf`)
  }

  return (
    <Container
      fluid
      as="main"
      className="px-3 px-md-4 py-3"
      style={{
        minHeight: '100vh',
        color: '#293246',
        boxSizing: 'border-box',
      }}
    >
      {/* Titlebar */}
      <header className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3 mb-4">
        <div>
          <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 700, color: '#293246' }}>
            {circuito?.name ?? 'Grand Prix'}
          </h1>
          <p style={{ margin: '6px 0 0', color: '#68736d', fontSize: '11px' }}>
            Datos de ejemplo de la clasificación del circuito anual.
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline-secondary"
          size="sm"
          onClick={handleExportPDF}
          title="Exportar a PDF"
          className="fw-semibold d-inline-flex align-items-center gap-2"
        >
          <FileText size={16} className="text-success" aria-hidden="true" />
          PDF
        </Button>

        <Button
          type="button"
          variant="outline-secondary"
          size="sm"
          onClick={handleExportExcel}
          title="Exportar a Excel"
          className="fw-semibold d-inline-flex align-items-center gap-2"
        >
          <FileSpreadsheet size={16} className="text-success" aria-hidden="true" />
          Excel
        </Button>

        <Button
          type="button"
          variant="outline-secondary"
          size="sm"
          onClick={handleExportCSV}
          title="Exportar a CSV"
          className="fw-semibold d-inline-flex align-items-center gap-2"
        >
          <TableIcon size={16} className="text-success" aria-hidden="true" />
          CSV
        </Button>

        </div>
      </header>

      {/* Tarjeta de Filtros */}
      <Card
        as="section"
        className="mb-4 border shadow-none"
        style={{
          borderColor: '#ccd8d0',
          borderRadius: '8px',
          backgroundColor: '#ffffff',
          boxShadow: '0 4px 11px rgba(27,43,65,.04)',
        }}
      >
        <Card.Header
          className="bg-transparent px-3 py-3 border-bottom"
          style={{ borderColor: '#e3e8e5' }}
        >
          <h2 className="h6 fw-bold pb-2 mb-3 border-bottom">
            <Filter size={15} style={{ color: '#087840' }} />
            Filtros de Clasificación
          </h2>
        </Card.Header>

        <Card.Body className="p-3">
          <Row className="g-3">
            <Col xs={12} sm={6} md={3}>
              <Form.Group controlId="grand-prix-circuito">
                <Form.Label className="small fw-semibold">Grand Prix</Form.Label>
                <Form.Select
                  value={circuito?.id ?? ''}
                  disabled={!circuits.length}
                  onChange={(event) => {
                    navigate(`/clasificador/grand-prix/${encodeURIComponent(event.target.value)}`)
                    setTipoSeleccionado('')
                    setCriterioSeleccionado('')
                    setPaginaActual(1)
                  }}
                >
                  {!circuits.length && <option value="">Sin Grand Prix</option>}
                  {circuits.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Form.Select>
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={3}>
              <Form.Group controlId="grand-prix-tipo">
                <Form.Label className="small fw-semibold">Tipo de clasificación</Form.Label>
                <Form.Select
                  value={tipo ?? ''}
                  disabled={!tipos.length}
                  onChange={(event) => {
                    setTipoSeleccionado(event.target.value)
                    setCriterioSeleccionado('')
                    setPaginaActual(1)
                  }}
                >
                  {!tipos.length && <option value="">Sin clasificaciones</option>}
                  {tipos.map((item) => <option key={item} value={item}>{item === 'Categoria' ? 'Categoría' : item}</option>)}
                </Form.Select>
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={3}>
              <Form.Group controlId="grand-prix-criterio">
                <Form.Label className="small fw-semibold">Criterio</Form.Label>
                <Form.Select
                  value={criterio ?? ''}
                  disabled={!criterios.length}
                  onChange={(event) => {
                    setCriterioSeleccionado(event.target.value)
                    setPaginaActual(1)
                  }}
                >
                  {!criterios.length && <option value="">Sin criterios</option>}
                  {criterios.map((item) => <option key={item} value={item}>{item}</option>)}
                </Form.Select>
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={3}>
              <Form.Group>
                <Form.Label
                  className="form-label small fw-semibold"
                  style={{ marginBottom: '6px' }}
                >
                  BÚSQUEDA
                </Form.Label>
                <InputGroup
                  style={{
                    height: '36px',
                    border: '1px solid #ced7d2',
                    borderRadius: '4px',
                    overflow: 'hidden',
                  }}
                >
                  <InputGroup.Text
                    style={{
                      backgroundColor: '#ffffff',
                      border: 'none',
                      padding: '0 8px',
                      color: '#4f5a53',
                    }}
                  >
                    <Search size={15} />
                  </InputGroup.Text>
                  <Form.Control
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value)
                      setPaginaActual(1)
                    }}
                    placeholder="Buscar DNI o Nombre"
                    style={{
                      height: '100%',
                      border: 'none',
                      boxShadow: 'none',
                      color: '#39443d',
                    }}
                  />
                </InputGroup>
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Tabla usando componente Tabla */}
      <section className="mb-4">
        <Tabla
          columnas={columnas}
          datos={datosPaginados}
          paginaActual={paginaVisible}
          totalPaginas={totalPaginas}
          onCambiarPagina={setPaginaActual}
          textoPaginacion={`${filtered.length} corredores`}
          mostrarNumeros={false}
          mensajeVacio="No se encontraron corredores."
        />
      </section>
    </Container>
  )
}
