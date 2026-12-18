//frontend/src/services/entregaKitService.ts
import { apiFetch } from './apiService'
import type {
  CorredorEntregaKitDTO,
  EntregaKitDTO,
  EntregaRecienteDTO,
} from '../types/entregaKits'

/**
 * Obtiene las últimas entregas de kits de una carrera.
 */
export function obtenerEntregasRecientes(
  carreraId: string,
  limite = 3
): Promise<EntregaRecienteDTO[]> {
  return apiFetch<EntregaRecienteDTO[]>(
    `/carreras/${carreraId}/entregas-recientes?limite=${limite}`

  )
}

/**
 * Busca un corredor por DNI dentro de una carrera.
 */
export function buscarCorredorPorDni(
  carreraId: string,
  dni: string
): Promise<CorredorEntregaKitDTO> {
  const params = new URLSearchParams({ dni })

  return apiFetch<CorredorEntregaKitDTO>(
    `/carreras/${carreraId}/corredores?${params.toString()}`  )
}

/**
 * Registra la entrega del kit y el dorsal asignado.
 */
export function registrarEntregaKit(
  inscripcionId: string,
  numeroDorsal: string,
  chipNumero?: string
): Promise<EntregaKitDTO> {
  return apiFetch<EntregaKitDTO>(
    `/inscripciones/${inscripcionId}/entrega-kit`,
    {
      method: 'POST',
      body: JSON.stringify({ numero: numeroDorsal, ...(chipNumero ? { chipNumero } : {}) }),
    }
  )
}