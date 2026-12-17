//frontend/src/types/dashboard.ts
import type { EstadoCarrera } from './carrera'
import type { EstadoSincronizacion } from './sincronizacion'

export type DashboardActivity = {
  id: string
  tipo: 'lectura' | 'kit' | 'inscripcion'
  descripcion: string
  fechaHora: string
}

export type DashboardData = {
  nextRace: {
    name: string
    estado: EstadoCarrera
    startsAt: string
    location: string
  } | null
  registrations: {
    confirmed: number
    capacity: number
  }
  rfid: {
   connected: boolean
   antennas: { name: string; working: boolean }[]
  } | null
  activities: DashboardActivity[]
  unreadNotifications: number | null

  sincronizacion: {                     
    estado: EstadoSincronizacion
    ultimaVez: string | null
  }
}