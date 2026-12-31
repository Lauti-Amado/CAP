//frontend/src/utils/tablasEnVivo.ts
// Tablas de la base local que muestra cada pantalla, para recargarla sola cuando cambian (useRecargaEnVivo).
// Son los nombres de las tablas de schema.prisma. Ante la duda, sobra una tabla: es una recarga de más, no un error.

export const TABLAS_CARRERAS = ['Carrera', 'DistanciaCarrera', 'Distancia', 'Lugar', 'Localidad', 'EjecucionCarrera'] as const

export const TABLAS_INSCRIPCIONES = [
  'Inscripcion', 'Corredor', 'Persona', 'Afiliacion', 'Equipo', 'AptoMedico',
  'Compra', 'DetalleCompra', 'Comprobante', 'Producto', 'ProductoVariante', 'PrecioAfiliacion',
  'EntregaKit', 'Dorsal', 'Chip',
] as const

export const TABLAS_CLASIFICACION = [
  'Clasificacion', 'Resultado', 'ResultadoCategoria', 'EjecucionCarrera', 'LecturaRFID',
  'Inscripcion', 'Corredor', 'Persona', 'Dorsal', 'Chip',
] as const

export const TABLAS_CATEGORIAS = ['Categoria', 'CriterioCategoria', 'ResultadoCategoria'] as const

export const TABLAS_USUARIOS = ['Usuario', 'UsuarioRol', 'RolAdministrativo', 'Persona', 'ClaveRespaldo', 'UsoClaveRespaldo'] as const

export const TABLAS_CERTIFICADOS = ['PlantillaCertificado', 'CertificadoCarrera', 'Resultado', 'Clasificacion'] as const

// Para pantallas que juntan datos de muchas tablas (por ejemplo, el Grand Prix): cualquier cambio las recarga
export const CUALQUIER_TABLA: readonly string[] = []

export function juntar(...grupos: readonly (readonly string[])[]): string[] {
  return [...new Set(grupos.flat())]
}
