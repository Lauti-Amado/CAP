//frontend/src/pages/entregaKits/components/PanelProductosKit.tsx
import type { CSSProperties } from 'react'
import { Badge } from 'react-bootstrap'
import { Package, Shirt } from 'lucide-react'

import type { ProductoKitDTO } from '../../../types/entregaKits'

type PanelProductosKitProps = {
  productos: ProductoKitDTO[]
  kitYaEntregado: boolean
}

function esIndumentaria(nombreProducto: string): boolean {
  return /remera|camiseta|musculosa|buzo|campera/i.test(nombreProducto)
}

const estiloDestacadoEntrega = {
  backgroundColor: '#f0fdf4',
  '--bs-border-color': '#86efac',
} as CSSProperties

function PanelProductosKit({ productos, kitYaEntregado }: PanelProductosKitProps) {
  if (productos.length === 0) {
    return (
      <div className="h-100 border rounded-3 bg-body-tertiary p-3 p-md-4 d-flex flex-column align-items-center justify-content-center text-center">
        <span className="d-inline-flex p-2 rounded-circle bg-secondary-subtle text-secondary mb-2">
          <Shirt size="1.35em" aria-hidden="true" />
        </span>

        <div className="small fw-semibold text-uppercase text-secondary mb-1">
          Productos incluidos
        </div>

        <span className="text-secondary small">
          Sin productos adquiridos con la inscripción
        </span>
      </div>
    )
  }

  const totalUnidades = productos.reduce((acumulado, item) => acumulado + item.cantidad, 0)
  const etiquetaCantidad = `${totalUnidades} ${totalUnidades === 1 ? 'unidad' : 'unidades'}`

  return (
    <div
      className={`h-100 border rounded-3 p-3 p-md-4 d-flex flex-column ${
        kitYaEntregado ? 'bg-body-tertiary' : ''
      }`}
      style={kitYaEntregado ? undefined : estiloDestacadoEntrega}
    >
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <span
          className={`small fw-bold text-uppercase ${
            kitYaEntregado ? 'text-secondary' : 'text-success-emphasis'
          }`}
        >
          {kitYaEntregado ? 'Productos incluidos' : 'Productos a entregar'}
        </span>

        <Badge
          pill
          bg={kitYaEntregado ? 'secondary-subtle' : 'success'}
          text={kitYaEntregado ? 'secondary-emphasis' : undefined}
          className="fw-semibold px-2 py-1"
        >
          {etiquetaCantidad}
        </Badge>
      </div>

      <div className="d-flex flex-column justify-content-center gap-2 flex-grow-1">
        {productos.map((producto, indice) => {
          const IconoProducto = esIndumentaria(producto.nombre) ? Shirt : Package
          const esCantidadMultiple = producto.cantidad > 1

          return (
            <div
              key={`${producto.nombre}-${producto.variante}-${indice}`}
              className="bg-white border rounded-3 px-3 py-2 d-flex align-items-center justify-content-between gap-2"
            >
              <div className="d-flex align-items-center gap-2">
                <span className="d-inline-flex p-2 rounded-circle bg-success-subtle text-success flex-shrink-0">
                  <IconoProducto size="1.2em" aria-hidden="true" />
                </span>

                <div>
                  <strong className="d-block lh-sm">{producto.nombre}</strong>
                  {producto.variante && (
                    <Badge
                      pill
                      bg="success-subtle"
                      text="success-emphasis"
                      className="fw-semibold border border-success-subtle mt-1"
                    >
                      {producto.variante}
                    </Badge>
                  )}
                </div>
              </div>

              <Badge
                pill
                bg={esCantidadMultiple ? 'warning' : 'dark'}
                text={esCantidadMultiple ? 'dark' : 'light'}
                className="fs-6 px-3 py-1 flex-shrink-0"
              >
                x{producto.cantidad}
              </Badge>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default PanelProductosKit
