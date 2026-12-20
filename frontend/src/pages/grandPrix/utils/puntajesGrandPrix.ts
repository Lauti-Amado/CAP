import {
  MIN_PUESTOS_POR_DISTANCIA,
  PUESTOS_INICIALES_POR_DISTANCIA,
  PUNTAJE_POR_FINALIZAR_DEFAULT,
  PUNTAJES_INICIALES_POR_DISTANCIA,
  type DistanciaPuntajeForm,
  type GrandPrixForm,
} from '../../../schemas/grandPrixSchema'
import type {
  ConfiguracionDistanciaPuntaje,
  DatosGuardarGrandPrix,
  GrandPrixCircuit,
  PuntajePuesto,
} from '../grandPrixData'

export function formatearNombreGrandPrix(anio: number): string {
  return `Grand Prix ${anio}`
}

export function crearDistanciaFormVacia(
  incluyePorFinalizar = false,
): DistanciaPuntajeForm {
  return {
    kilometraje: '',
    porFinalizar: incluyePorFinalizar ? PUNTAJE_POR_FINALIZAR_DEFAULT : '',
    puntajes: PUNTAJES_INICIALES_POR_DISTANCIA.map((valor) => ({ valor })),
  }
}

function sugerirAnioNuevo(aniosExistentes: readonly number[]): number {
  const anioActual = new Date().getFullYear()
  if (!aniosExistentes.includes(anioActual)) return anioActual
  return Math.max(anioActual, ...aniosExistentes) + 1
}

export function circuitoAFormulario(
  circuito?: GrandPrixCircuit,
  aniosExistentes: readonly number[] = [],
): GrandPrixForm {
  if (!circuito) {
    return {
      anio: String(sugerirAnioNuevo(aniosExistentes)),
      incluyePorFinalizar: false,
      distancias: [],
    }
  }

  const puntajesGuardados = circuito.puntajes ?? []
  const configuracionPorKm = new Map<number, number>()

  for (const config of circuito.configuracionDistancias ?? []) {
    if (Number.isFinite(config.kilometraje) && config.kilometraje > 0) {
      configuracionPorKm.set(
        config.kilometraje,
        Math.max(MIN_PUESTOS_POR_DISTANCIA, Math.trunc(config.cantidadPuestos)),
      )
    }
  }

  const kilometrajesUnicos = new Set<number>([
    ...configuracionPorKm.keys(),
    ...(circuito.distanciasPuntaje ?? []),
    ...puntajesGuardados.map(({ kilometraje }) => kilometraje),
  ])

  const kilometrajesOrdenados = [...kilometrajesUnicos]
    .filter((km) => Number.isFinite(km) && km > 0)
    .sort((a, b) => a - b)

  const incluyePorFinalizar =
    circuito.incluyePorFinalizar ??
    Boolean(
      circuito.puestosPuntaje?.includes(0) ||
        puntajesGuardados.some(({ puesto }) => puesto === 0),
    )

  const distancias: DistanciaPuntajeForm[] = kilometrajesOrdenados.map((km) => {
    const puntajesDeDistancia = puntajesGuardados.filter(
      ({ kilometraje }) => kilometraje === km,
    )
    const maxPuestoGuardado = puntajesDeDistancia.reduce(
      (maximo, item) => (item.puesto > maximo ? item.puesto : maximo),
      0,
    )
    const cantidadConfigurada = configuracionPorKm.get(km)
    const tieneConfigOPuntajes =
      cantidadConfigurada !== undefined || maxPuestoGuardado > 0

    const cantidadPuestos = tieneConfigOPuntajes
      ? Math.max(
          MIN_PUESTOS_POR_DISTANCIA,
          cantidadConfigurada ?? 0,
          maxPuestoGuardado,
        )
      : PUESTOS_INICIALES_POR_DISTANCIA

    const porPuesto = new Map<number, string>()
    let porFinalizar = ''
    for (const item of puntajesDeDistancia) {
      if (item.puesto === 0) {
        porFinalizar = String(item.puntos)
      } else if (item.puesto >= 1) {
        porPuesto.set(item.puesto, String(item.puntos))
      }
    }

    return {
      kilometraje: String(km),
      porFinalizar,
      puntajes: tieneConfigOPuntajes
        ? Array.from({ length: cantidadPuestos }, (_, indice) => ({
            valor: porPuesto.get(indice + 1) ?? '',
          }))
        : PUNTAJES_INICIALES_POR_DISTANCIA.map((valor) => ({ valor })),
    }
  })

  return {
    anio: String(circuito.year),
    incluyePorFinalizar,
    distancias,
  }
}

export function formularioADatosGrandPrix(
  datos: GrandPrixForm,
): DatosGuardarGrandPrix {
  const filasOrdenadas = datos.distancias
    .map((fila) => ({
      fila,
      kilometraje: Number(fila.kilometraje.trim().replace(',', '.')),
    }))
    .sort((a, b) => a.kilometraje - b.kilometraje)

  const puntajes: PuntajePuesto[] = []
  const configuracionDistancias: ConfiguracionDistanciaPuntaje[] = []
  let maxPuestos = 0

  for (const { fila, kilometraje } of filasOrdenadas) {
    const cantidadPuestos = Math.max(
      MIN_PUESTOS_POR_DISTANCIA,
      fila.puntajes.length,
    )
    if (cantidadPuestos > maxPuestos) maxPuestos = cantidadPuestos

    configuracionDistancias.push({ kilometraje, cantidadPuestos })

    if (datos.incluyePorFinalizar && fila.porFinalizar.trim() !== '') {
      puntajes.push({
        kilometraje,
        puesto: 0,
        puntos: Number(fila.porFinalizar.trim()),
      })
    }

    fila.puntajes.forEach(({ valor }, indice) => {
      if (valor.trim() === '') return
      puntajes.push({
        kilometraje,
        puesto: indice + 1,
        puntos: Number(valor.trim()),
      })
    })
  }

  const puestosPuntaje = [
    ...(datos.incluyePorFinalizar ? [0] : []),
    ...Array.from({ length: maxPuestos }, (_, indice) => indice + 1),
  ]

  return {
    year: Number(datos.anio.trim()),
    puntajes,
    configuracionDistancias,
    distanciasPuntaje: configuracionDistancias.map(({ kilometraje }) => kilometraje),
    puestosPuntaje,
    incluyePorFinalizar: datos.incluyePorFinalizar,
  }
}
