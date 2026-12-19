//frontend/src/components/certificados/CertificateCanvas.tsx
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { dynamicFields, FIRMA_ALTO, FIRMA_ANCHO, type Bloque, type CertificateTemplate } from '../../pages/certificados/certificateData'

export type ModoVista = 'campos' | 'ejemplo'

// El certificado se dibuja siempre horizontal (A4 apaisado) sobre una hoja fija de 840x594 y se escala al ancho disponible
const HOJA_ANCHO = 840
const HOJA_ALTO = 594
const TINTA = '#1f2937'
const TAMANOS = { chico: 14, mediano: 18, grande: 26 } as const

type Estilo = CertificateTemplate['style']

const tinte = (color: string, porcentaje: number) => `color-mix(in srgb, ${color} ${porcentaje}%, transparent)`

/** Un campo dinámico: resaltado con su nombre (modo campos) o reemplazado por un dato inventado (modo ejemplo) */
function Campo({ token, modo, estilo }: { token: string; modo: ModoVista; estilo: Estilo }) {
  const campo = dynamicFields.find((c) => c.token === token)
  if (!campo) return <>{token}</>
  if (modo === 'ejemplo') return <>{campo.example}</>
  return (
    <span
      title={`Se completa con: ${campo.label.toLowerCase()} (${campo.token})`}
      style={{
        display: 'inline-block',
        padding: '0 8px',
        borderRadius: 6,
        border: `1.5px dashed ${estilo.primaryColor}`,
        background: tinte(estilo.primaryColor, 12),
        fontWeight: 600,
        lineHeight: 1.25,
        whiteSpace: 'nowrap',
      }}
    >
      {campo.label}
    </span>
  )
}

/** Reemplaza los {{campos}} de un texto por su representación; lo demás queda como está */
function conCampos(texto: string, modo: ModoVista, estilo: Estilo): ReactNode {
  return texto.split(/(\{\{\w+\}\})/).map((parte, i) =>
    /^\{\{\w+\}\}$/.test(parte) ? <Campo key={i} token={parte} modo={modo} estilo={estilo} /> : <Fragment key={i}>{parte}</Fragment>,
  )
}

function BloquePie({ bloque, modo, estilo }: { bloque: Bloque; modo: ModoVista; estilo: Estilo }) {
  if (bloque.tipo === 'firma') {
    return (
      <div style={{ flex: '1 1 0', minWidth: 0, maxWidth: 220, textAlign: 'center' }}>
        <svg
          viewBox={`0 0 ${FIRMA_ANCHO} ${FIRMA_ALTO}`}
          style={{ width: 150, height: 60, display: 'block', margin: '0 auto' }}
          aria-label={bloque.nombre ? `Firma de ${bloque.nombre}` : 'Firma'}
        >
          {bloque.trazo && <path d={bloque.trazo} fill="none" stroke={TINTA} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
        <div style={{ borderTop: `1.5px solid ${estilo.primaryColor}`, paddingTop: 4 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: TINTA, minHeight: 20 }}>{bloque.nombre}</div>
          <div style={{ fontSize: 13, color: TINTA, opacity: 0.75, minHeight: 17 }}>{bloque.cargo}</div>
        </div>
      </div>
    )
  }

  const color = bloque.color === 'primario' ? estilo.primaryColor : bloque.color === 'secundario' ? estilo.secondaryColor : TINTA
  return (
    <div
      style={{
        flex: '1 1 0',
        minWidth: 0,
        maxWidth: 260,
        textAlign: 'center',
        color,
        fontFamily: bloque.fuente,
        fontSize: TAMANOS[bloque.tamano],
        fontWeight: bloque.negrita ? 700 : 400,
        fontStyle: bloque.cursiva ? 'italic' : 'normal',
        lineHeight: 1.25,
        overflowWrap: 'anywhere',
      }}
    >
      {bloque.texto ? conCampos(bloque.texto, modo, estilo) : <span style={{ opacity: 0.35 }}>Texto sin completar</span>}
    </div>
  )
}

function Hoja({ plantilla, modo }: { plantilla: CertificateTemplate; modo: ModoVista }) {
  const { style: s, blocks } = plantilla
  const radio = s.rounded ? 16 : 0
  const marca = s.watermarkText.trim() || 'CAP'
  const tamanoMarca = Math.max(46, Math.min(170, 980 / Math.max(marca.length, 1)))

  return (
    <div
      style={{
        position: 'relative',
        width: HOJA_ANCHO,
        height: HOJA_ALTO,
        overflow: 'hidden',
        boxSizing: 'border-box',
        background: s.backgroundColor,
        fontFamily: s.fontFamily,
        color: TINTA,
        borderRadius: radio,
        boxShadow: s.shadows ? '0 10px 28px rgba(27,41,60,.22)' : 'none',
        border: '1px solid rgba(0,0,0,.08)',
      }}
    >
      {s.watermark && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: 'rotate(-24deg)',
            color: s.primaryColor,
            opacity: 0.08,
            fontSize: tamanoMarca,
            fontWeight: 800,
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          {marca}
        </div>
      )}

      <div style={{ position: 'absolute', inset: 20, border: `4px solid ${s.secondaryColor}`, borderRadius: radio ? radio - 4 : 0 }} />
      <div style={{ position: 'absolute', inset: 32, border: `1.5px solid ${tinte(s.secondaryColor, 55)}`, borderRadius: radio ? radio - 8 : 0 }} />

      <div
        style={{
          position: 'absolute',
          inset: 32,
          padding: '30px 44px 26px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '0.08em', color: s.primaryColor }}>CERTIFICADO</div>
        <div style={{ fontSize: 15, letterSpacing: '0.32em', color: s.primaryColor, opacity: 0.85, marginTop: 2 }}>DE PARTICIPACIÓN</div>
        <div style={{ width: 70, height: 3, borderRadius: 2, background: s.secondaryColor, margin: '14px 0 18px' }} />

        <div style={{ fontSize: 16 }}>Se otorga el presente reconocimiento a</div>
        <div style={{ fontSize: 38, fontWeight: 700, margin: '8px 0 4px', color: s.primaryColor, lineHeight: 1.2 }}>
          <Campo token="{{nombre}}" modo={modo} estilo={s} />
        </div>
        <div style={{ width: 300, height: 1.5, background: tinte(s.primaryColor, 45), marginBottom: 14 }} />

        <div style={{ fontSize: 17, lineHeight: 1.9, maxWidth: 620 }}>
          Por haber completado la carrera <b><Campo token="{{carrera}}" modo={modo} estilo={s} /></b> en la distancia de{' '}
          <b><Campo token="{{distancia}}" modo={modo} estilo={s} /></b>, con el puesto <b><Campo token="{{puesto}}" modo={modo} estilo={s} /></b>{' '}
          y un tiempo de <b><Campo token="{{tiempo}}" modo={modo} estilo={s} /></b>.
        </div>

        <div style={{ marginTop: 'auto', width: '100%', display: 'flex', justifyContent: 'space-evenly', alignItems: 'flex-end', gap: 18 }}>
          {blocks.map((b) => (
            <BloquePie key={b.id} bloque={b} modo={modo} estilo={s} />
          ))}
        </div>
      </div>
    </div>
  )
}

type Props = { template: CertificateTemplate; modo: ModoVista; maxWidth?: number }

export default function CertificateCanvas({ template, modo, maxWidth = 760 }: Props) {
  const contenedor = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(maxWidth)

  useEffect(() => {
    const el = contenedor.current
    if (!el) return
    const medir = () => setAncho(Math.min(maxWidth, el.clientWidth || maxWidth))
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [maxWidth])

  const escala = ancho / HOJA_ANCHO
  const caja: CSSProperties = { width: ancho, height: HOJA_ALTO * escala, margin: '0 auto', position: 'relative' }

  return (
    <div ref={contenedor} style={{ width: '100%', maxWidth, margin: '0 auto' }}>
      <div style={caja}>
        <div style={{ position: 'absolute', top: 0, left: 0, transform: `scale(${escala})`, transformOrigin: 'top left' }}>
          <Hoja plantilla={template} modo={modo} />
        </div>
      </div>
    </div>
  )
}