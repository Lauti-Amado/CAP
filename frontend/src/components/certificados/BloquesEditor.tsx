//frontend/src/components/certificados/BloquesEditor.tsx
import { Button, ButtonGroup, Card, Form } from 'react-bootstrap'
import { ArrowDown, ArrowUp, Bold, Italic, PenLine, Trash2, Type } from 'lucide-react'
import FirmaPad from './FirmaPad'
import {
  fuentes,
  MAX_BLOQUES,
  nuevaFirma,
  nuevoTexto,
  type Bloque,
  type CertificateTemplate,
  type ColorTexto,
  type TamanoTexto,
} from '../../pages/certificados/certificateData'
import type { ErroresFormulario } from '../../utils/validar'

type Props = {
  bloques: Bloque[]
  estilo: CertificateTemplate['style']
  errores: ErroresFormulario
  onChange: (bloques: Bloque[]) => void
}

const TAMANOS: { valor: TamanoTexto; etiqueta: string }[] = [
  { valor: 'chico', etiqueta: 'Chico' },
  { valor: 'mediano', etiqueta: 'Mediano' },
  { valor: 'grande', etiqueta: 'Grande' },
]

const botonIcono = { width: 36, height: 36 }
const claseBotonIcono = 'd-inline-flex align-items-center justify-content-center p-0'

export default function BloquesEditor({ bloques, estilo, errores, onChange }: Props) {
  const llenos = bloques.length >= MAX_BLOQUES
  const cambiar = (id: string, cambios: Partial<Bloque>) =>
    onChange(bloques.map((b) => (b.id === id ? ({ ...b, ...cambios } as Bloque) : b)))
  const mover = (indice: number, delta: -1 | 1) => {
    const copia = [...bloques]
    const destino = indice + delta
    if (destino < 0 || destino >= copia.length) return
    ;[copia[indice], copia[destino]] = [copia[destino]!, copia[indice]!]
    onChange(copia)
  }

  const colores: { valor: ColorTexto; etiqueta: string; muestra: string }[] = [
    { valor: 'primario', etiqueta: 'Principal', muestra: estilo.primaryColor },
    { valor: 'secundario', etiqueta: 'Detalle', muestra: estilo.secondaryColor },
    { valor: 'oscuro', etiqueta: 'Oscuro', muestra: '#1f2937' },
  ]

  return (
    <div>
      <p className="small text-secondary">
        Aparecen en el pie del certificado, de izquierda a derecha en el orden de esta lista (máximo {MAX_BLOQUES}). Una firma es un
        dibujo con nombre y cargo; un texto sirve, por ejemplo, para poner el nombre de la organización.
      </p>

      <div className="d-flex flex-wrap gap-2 mb-3">
        <Button variant="outline-success" disabled={llenos} onClick={() => onChange([...bloques, nuevaFirma()])}>
          <PenLine size={16} className="me-1" aria-hidden="true" /> Agregar firma
        </Button>
        <Button variant="outline-success" disabled={llenos} onClick={() => onChange([...bloques, nuevoTexto(estilo.fontFamily)])}>
          <Type size={16} className="me-1" aria-hidden="true" /> Agregar texto
        </Button>
      </div>

      {bloques.length === 0 && (
        <div className="small text-secondary border rounded p-3 text-center">Todavía no hay firmas ni textos en el pie.</div>
      )}

      <div className="d-flex flex-column gap-3">
        {bloques.map((b, i) => (
          <Card key={b.id} className="shadow-sm">
            <Card.Header className="d-flex align-items-center gap-2 bg-white py-2">
              {b.tipo === 'firma' ? <PenLine size={15} aria-hidden="true" /> : <Type size={15} aria-hidden="true" />}
              <span className="fw-bold small flex-grow-1">{b.tipo === 'firma' ? 'Firma' : 'Texto'} {i + 1}</span>
              <Button variant="outline-success" className={claseBotonIcono} style={botonIcono} aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>
                <ArrowUp size={18} aria-hidden="true" />
              </Button>
              <Button variant="outline-success" className={claseBotonIcono} style={botonIcono} aria-label="Bajar" disabled={i === bloques.length - 1} onClick={() => mover(i, 1)}>
                <ArrowDown size={18} aria-hidden="true" />
              </Button>
              <Button variant="outline-danger" className={claseBotonIcono} style={botonIcono} aria-label="Quitar" onClick={() => onChange(bloques.filter((x) => x.id !== b.id))}>
                <Trash2 size={18} aria-hidden="true" />
              </Button>
            </Card.Header>

            <Card.Body className="d-flex flex-column gap-2">
              {b.tipo === 'firma' ? (
                <>
                  <FirmaPad trazo={b.trazo} onChange={(trazo) => cambiar(b.id, { trazo })} />
                  <Form.Group controlId={`firma-nombre-${b.id}`}>
                    <Form.Label className="small fw-bold mb-1">Firmado por</Form.Label>
                    <Form.Control
                      size="sm"
                      maxLength={60}
                      placeholder="Nombre y apellido"
                      value={b.nombre}
                      isInvalid={!!errores[`blocks.${i}.nombre`]}
                      onChange={(e) => cambiar(b.id, { nombre: e.target.value })}
                    />
                  </Form.Group>
                  <Form.Group controlId={`firma-cargo-${b.id}`}>
                    <Form.Label className="small fw-bold mb-1">Cargo o entidad</Form.Label>
                    <Form.Control
                      size="sm"
                      maxLength={60}
                      placeholder="Ej: Presidente del CAP"
                      value={b.cargo}
                      isInvalid={!!errores[`blocks.${i}.cargo`]}
                      onChange={(e) => cambiar(b.id, { cargo: e.target.value })}
                    />
                  </Form.Group>
                </>
              ) : (
                <>
                  <Form.Group controlId={`texto-${b.id}`}>
                    <Form.Label className="small fw-bold mb-1">Texto</Form.Label>
                    <Form.Control
                      size="sm"
                      maxLength={120}
                      placeholder="Ej: Círculo de Atletas Veteranos Platense"
                      value={b.texto}
                      isInvalid={!!errores[`blocks.${i}.texto`]}
                      onChange={(e) => cambiar(b.id, { texto: e.target.value })}
                    />
                    <Form.Control.Feedback type="invalid">{errores[`blocks.${i}.texto`]}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group controlId={`texto-fuente-${b.id}`}>
                    <Form.Label className="small fw-bold mb-1">Letra</Form.Label>
                    <Form.Select size="sm" value={b.fuente} onChange={(e) => cambiar(b.id, { fuente: e.target.value })}>
                      {fuentes.map((f) => <option key={f.valor} value={f.valor}>{f.etiqueta}</option>)}
                    </Form.Select>
                  </Form.Group>

                  <div>
                    <div className="small fw-bold mb-1">Tamaño y estilo</div>
                    <div className="d-flex flex-wrap gap-2">
                      <ButtonGroup aria-label="Tamaño del texto">
                        {TAMANOS.map((t) => (
                          <Button key={t.valor} variant={b.tamano === t.valor ? 'success' : 'outline-success'} onClick={() => cambiar(b.id, { tamano: t.valor })}>
                            {t.etiqueta}
                          </Button>
                        ))}
                      </ButtonGroup>
                      <ButtonGroup aria-label="Estilo del texto">
                        <Button variant={b.negrita ? 'success' : 'outline-success'} aria-pressed={b.negrita} aria-label="Negrita" onClick={() => cambiar(b.id, { negrita: !b.negrita })}>
                          <Bold size={16} aria-hidden="true" />
                        </Button>
                        <Button variant={b.cursiva ? 'success' : 'outline-success'} aria-pressed={b.cursiva} aria-label="Cursiva" onClick={() => cambiar(b.id, { cursiva: !b.cursiva })}>
                          <Italic size={16} aria-hidden="true" />
                        </Button>
                      </ButtonGroup>
                    </div>
                  </div>

                  <div>
                    <div className="small fw-bold mb-1">Color</div>
                    <ButtonGroup aria-label="Color del texto">
                      {colores.map((c) => (
                        <Button key={c.valor} variant={b.color === c.valor ? 'success' : 'outline-success'} onClick={() => cambiar(b.id, { color: c.valor })}>
                          <span className="d-inline-block rounded-circle border me-1 align-middle" style={{ width: 12, height: 12, background: c.muestra }} aria-hidden="true" />
                          {c.etiqueta}
                        </Button>
                      ))}
                    </ButtonGroup>
                  </div>
                </>
              )}
            </Card.Body>
          </Card>
        ))}
      </div>
    </div>
  )
}