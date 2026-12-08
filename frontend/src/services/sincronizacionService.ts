//frontend/src/services/sincronizacionService.ts
import { apiFetch } from './apiService'
import type { EstadoSincronizacionApi } from '../types/sincronizacion'

export const obtenerEstadoSincronizacion = () =>
  apiFetch<EstadoSincronizacionApi>('/sincronizacion/estado')