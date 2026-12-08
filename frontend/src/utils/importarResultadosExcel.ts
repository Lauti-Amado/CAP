//frontend/src/utils/importarResultadosExcel.ts
import * as XLSX from 'xlsx'
import type { FilaImportacionResultado } from '../types/clasificacionApi'

const INT_MAX = 2147483647
const MS_POR_DIA = 86400 * 1000

const FORMATO_HMS = /^(\d{1,2}):([0-5]\d):([0-5]\d)(?:[.,](\d{1,3}))?$/
const FORMATO_MS = /^(\d{1,3}):([0-5]\d)(?:[.,](\d{1,3}))?$/

const ESTADOS_NO_NUMERICO_PUESTO = new Set([
  '',
  '-',
  '—',
  'pendiente',
  'no finalizo',
  'no largo',
  'descalificado',
])

function normalizarCabecera(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[._]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type TipoColumna = 'puesto' | 'dorsal' | 'dni' | 'tiempoOficial' | 'tiempoNeto'

const ALIAS_COLUMNAS: Record<string, TipoColumna> = {
  puesto: 'puesto',
  pos: 'puesto',
  posicion: 'puesto',
  'puesto general': 'puesto',
  'puesto gral': 'puesto',
  dorsal: 'dorsal',
  'nro dorsal': 'dorsal',
  'numero dorsal': 'dorsal',
  'num dorsal': 'dorsal',
  nro: 'dorsal',
  dni: 'dni',
  documento: 'dni',
  'nro documento': 'dni',
  't oficial': 'tiempoOficial',
  'tiempo oficial': 'tiempoOficial',
  oficial: 'tiempoOficial',
  tiempo: 'tiempoOficial',
  tiempos: 'tiempoOficial',
  'tiempo llegada': 'tiempoOficial',
  'tiempo de llegada': 'tiempoOficial',
  'tiempos de llegada': 'tiempoOficial',
  hora: 'tiempoOficial',
  't neto': 'tiempoNeto',
  'tiempo neto': 'tiempoNeto',
  neto: 'tiempoNeto',
}

function esCeldaVacia(valor: unknown): boolean {
  if (valor === null || valor === undefined) return true
  const texto = String(valor).trim()
  return texto === '' || texto === '-' || texto === '—' || texto.toUpperCase() === 'N/A'
}

function esTextoTiempo(valor: unknown): boolean {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor > 0 && valor < 10
  }
  const texto = String(valor ?? '').trim()
  return FORMATO_HMS.test(texto) || FORMATO_MS.test(texto)
}

export function parsearTiempoExcelAMilisegundos(valor: unknown, filaArchivo: number): number | null {
  if (esCeldaVacia(valor)) return null

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor <= 0 || valor >= 10) {
      throw new Error(`Fila ${filaArchivo}: El valor numérico de tiempo "${valor}" no tiene un formato horario válido.`)
    }
    const ms = Math.round(valor * MS_POR_DIA)
    if (ms <= 0 || ms > INT_MAX) {
      throw new Error(`Fila ${filaArchivo}: El tiempo está fuera del rango permitido.`)
    }
    return ms
  }

  const texto = String(valor).trim()

  const hms = FORMATO_HMS.exec(texto)
  if (hms) {
    const [, horas, minutos, segundos, fraccion = '0'] = hms
    const ms =
      (Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos)) * 1000 +
      Number(fraccion.padEnd(3, '0'))
    if (ms <= 0 || ms > INT_MAX) {
      throw new Error(`Fila ${filaArchivo}: El tiempo "${texto}" debe ser mayor a cero.`)
    }
    return ms
  }

  const msMatch = FORMATO_MS.exec(texto)
  if (msMatch) {
    const [, minutos, segundos, fraccion = '0'] = msMatch
    const ms = (Number(minutos) * 60 + Number(segundos)) * 1000 + Number(fraccion.padEnd(3, '0'))
    if (ms <= 0 || ms > INT_MAX) {
      throw new Error(`Fila ${filaArchivo}: El tiempo "${texto}" debe ser mayor a cero.`)
    }
    return ms
  }

  throw new Error(
    `Fila ${filaArchivo}: Formato de tiempo inválido "${texto}". Usá HH:MM:SS.mmm o MM:SS (ej. 00:30:00.000).`,
  )
}

function parsearPuesto(valor: unknown, filaArchivo: number): number | null {
  if (valor === null || valor === undefined) return null
  const texto = String(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

  if (ESTADOS_NO_NUMERICO_PUESTO.has(texto)) return null

  const numero = Number(texto)
  if (!Number.isInteger(numero) || numero <= 0 || numero > INT_MAX) {
    throw new Error(`Fila ${filaArchivo}: El puesto "${String(valor).trim()}" debe ser un número entero positivo.`)
  }
  return numero
}

export async function parsearExcelResultados(archivo: File): Promise<FilaImportacionResultado[]> {
  const buffer = await archivo.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const primeraHoja = workbook.SheetNames[0]

  if (!primeraHoja) {
    throw new Error('El archivo Excel no contiene hojas.')
  }

  const hoja = workbook.Sheets[primeraHoja]
  const matrizCruda = XLSX.utils.sheet_to_json<unknown[]>(hoja, {
    header: 1,
    raw: true,
    defval: '',
  })

  const filasNoVacias = matrizCruda
    .map((celdas, idx) => ({ celdas, filaArchivo: idx + 1 }))
    .filter(({ celdas }) => celdas.some((v) => String(v ?? '').trim() !== ''))

  if (filasNoVacias.length === 0) {
    throw new Error('El archivo Excel está vacío.')
  }

  const primeraFila = filasNoVacias[0].celdas
  const indicesColumna: Partial<Record<TipoColumna, number>> = {}

  primeraFila.forEach((celda, colIdx) => {
    const tipo = ALIAS_COLUMNAS[normalizarCabecera(String(celda ?? ''))]
    if (tipo && indicesColumna[tipo] === undefined) {
      indicesColumna[tipo] = colIdx
    }
  })

  let indiceInicioDatos = 1
  const tieneCabeceraReconocida =
    indicesColumna.tiempoOficial !== undefined ||
    indicesColumna.tiempoNeto !== undefined ||
    indicesColumna.puesto !== undefined ||
    indicesColumna.dni !== undefined ||
    indicesColumna.dorsal !== undefined

  if (!tieneCabeceraReconocida) {
    // Soportar archivos de una sola columna (o puesto + tiempo) sin fila de cabecera,
    // o con una cabecera personalizada en la primera fila seguida de tiempos en la segunda.
    if (esTextoTiempo(primeraFila[0])) {
      indicesColumna.tiempoOficial = 0
      indiceInicioDatos = 0
    } else if (
      primeraFila.length >= 2 &&
      /^\d+$/.test(String(primeraFila[0] ?? '').trim()) &&
      esTextoTiempo(primeraFila[1])
    ) {
      indicesColumna.puesto = 0
      indicesColumna.tiempoOficial = 1
      indiceInicioDatos = 0
    } else if (filasNoVacias.length > 1 && esTextoTiempo(filasNoVacias[1].celdas[0])) {
      indicesColumna.tiempoOficial = 0
      indiceInicioDatos = 1
    } else {
      throw new Error(
        'No se reconocieron columnas válidas. Incluí una columna de Tiempos (ej: Tiempos, Tiempo, T.OFICIAL) o los tiempos directamente en la primera columna.',
      )
    }
  }

  const tieneColumnaIdentidad = indicesColumna.dni !== undefined || indicesColumna.dorsal !== undefined
  const filas: FilaImportacionResultado[] = []
  let indiceDatos = 0

  for (let i = indiceInicioDatos; i < filasNoVacias.length; i++) {
    const { celdas, filaArchivo } = filasNoVacias[i]
    indiceDatos++

    const puesto =
      indicesColumna.puesto !== undefined
        ? parsearPuesto(celdas[indicesColumna.puesto], filaArchivo)
        : null
    const dorsalRaw =
      indicesColumna.dorsal !== undefined ? String(celdas[indicesColumna.dorsal] ?? '').trim() : ''
    const dniRaw =
      indicesColumna.dni !== undefined ? String(celdas[indicesColumna.dni] ?? '').trim() : ''
    const dorsal = !esCeldaVacia(dorsalRaw) ? dorsalRaw : null
    const dni = !esCeldaVacia(dniRaw) ? dniRaw : null

    const tiempoOficial =
      indicesColumna.tiempoOficial !== undefined
        ? parsearTiempoExcelAMilisegundos(celdas[indicesColumna.tiempoOficial], filaArchivo)
        : null
    const tiempoNeto =
      indicesColumna.tiempoNeto !== undefined
        ? parsearTiempoExcelAMilisegundos(celdas[indicesColumna.tiempoNeto], filaArchivo)
        : null

    const tiempoLlegada = tiempoOficial ?? tiempoNeto

    if (!tieneColumnaIdentidad && tiempoLlegada === null && puesto === null) {
      continue
    }

    filas.push({
      filaNumero: indiceDatos,
      puesto,
      dorsal,
      dni,
      tiempoLlegada,
    })
  }

  if (filas.length === 0) {
    throw new Error('No se encontraron tiempos válidos para importar en el archivo Excel.')
  }

  return filas
}
