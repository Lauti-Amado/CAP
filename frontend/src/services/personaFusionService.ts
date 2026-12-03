//frontend/src/services/personaFusionService.ts
import { apiFetch } from './apiService'
import type { DatosFusion, DniDuplicado, VistaPreviaFusion } from '../types/personaFusion'

export const listarDnisDuplicados = () =>
  apiFetch<DniDuplicado[]>('/personas-duplicadas')

export const obtenerDuplicado = (dni: string, canonicaId?: string, duplicadaId?: string) => {
  const params = new URLSearchParams()
  if (canonicaId) params.set('canonicaId', canonicaId)
  if (duplicadaId) params.set('duplicadaId', duplicadaId)
  const consulta = params.toString()
  return apiFetch<VistaPreviaFusion>(`/personas-duplicadas/${dni}${consulta ? `?${consulta}` : ''}`)
}

export const fusionarPersonas = (dni: string, datos: DatosFusion) =>
  apiFetch<void>(`/personas-duplicadas/${dni}/fusionar`, {
    method: 'POST',
    body: JSON.stringify(datos),
  })