//frontend/src/services/rfidService.ts
import { apiFetch } from './apiService'
import type { ConfiguracionRfid, EstadoRfid } from '../types/rfid'

export const obtenerEstadoRfid = () =>
  apiFetch<EstadoRfid>('/rfid/estado')

export const obtenerConfiguracionRfid = () =>
  apiFetch<ConfiguracionRfid>('/rfid/configuracion')

export const guardarConfiguracionRfid = (configuracion: ConfiguracionRfid) =>
  apiFetch<EstadoRfid>('/rfid/configuracion', {
    method: 'PUT',
    body: JSON.stringify(configuracion),
  })