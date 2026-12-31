//frontend/src/types/sincronizacion.ts
export type EstadoSincronizacion = 'conectado' | 'sincronizando' | 'sin-conexion'  | 'no-disponible'

// Respuesta de GET /api/sincronizacion/estado y de los avisos "estado" de /api/sincronizacion/eventos
// (solo se tipan los campos que el frontend usa hoy)
export type EstadoSincronizacionApi = {
  color: 'gris' | 'verde' | 'amarillo' | 'rojo'
  // Si este equipo sincroniza (BASE_LOCAL=powersync y servicio configurado) y si alguien inició sesión
  habilitada: boolean
  haySesion: boolean
  // Cuándo terminó la última sincronización con la web (ISO), o null si todavía no hubo ninguna
  ultimaSincronizacion: string | null
  // Cantidad de DNI con más de una Persona; el sistema solo avisa, la fusión la hace el Administrador
  dniDuplicados: number
  ultimaRevisionDuplicados: string | null
}