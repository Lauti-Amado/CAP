//frontend/src/hooks/useDashboard.ts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCarrera } from '../context/CarreraContext'
import { useDetalleCarrera } from './useDetalleCarrera'
import { obtenerActividadCarrera } from '../services/dashboardService'
import type { Carrera } from '../types/carrera'
import type { DashboardActivity, DashboardData } from '../types/dashboard'

const INTERVALO_ACTIVIDAD_MS = 30_000
// Máximo que acepta el backend; el dashboard muestra pocas y "Ver todo" despliega el resto
const LIMITE_ACTIVIDAD = 50

// "Limpiar" solo oculta en este equipo la actividad ya vista: no borra nada de la base.
// Se recuerda por carrera en el navegador; las actividades nuevas vuelven a aparecer.
const claveLimpieza = (carreraId: string) => `cap.dashboard.actividadLimpiadaHasta.${carreraId}`

function leerLimpieza(carreraId: string): number | null {
  try {
    const valor = localStorage.getItem(claveLimpieza(carreraId))
    const tiempo = valor ? new Date(valor).getTime() : NaN
    return Number.isNaN(tiempo) ? null : tiempo
  } catch {
    return null
  }
}

function guardarLimpieza(carreraId: string, hasta: number | null) {
  try {
    if (hasta === null) localStorage.removeItem(claveLimpieza(carreraId))
    else localStorage.setItem(claveLimpieza(carreraId), new Date(hasta).toISOString())
  } catch {
    /* sin almacenamiento: la limpieza vale solo hasta recargar la pantalla */
  }
}

// La carrera en curso o, si no hay, la próxima que todavía no terminó
function carreraDelDashboard(carreras: Carrera[]): Carrera | null {
  const vigentes = carreras.filter((c) => c.estado !== 'Finalizada' && c.estado !== 'Cancelada')

  const enCurso = vigentes.find((c) => c.estado === 'En_curso')
  if (enCurso) return enCurso

  const hoy = new Date().setHours(0, 0, 0, 0)
  const proximas = vigentes
    .filter((c) => new Date(c.fechaHoraCarrera).getTime() >= hoy)
    .sort((a, b) => new Date(a.fechaHoraCarrera).getTime() - new Date(b.fechaHoraCarrera).getTime())

  return proximas[0] ?? null
}

export function useDashboard() {
  const { carreras, cargando } = useCarrera()
  const carrera = useMemo(() => carreraDelDashboard(carreras), [carreras])
  const carreraId = carrera?.id

  const { carrera: detalle } = useDetalleCarrera(carreraId)
  const [actividad, setActividad] = useState<DashboardActivity[]>([])
  const [limpiadaHasta, setLimpiadaHasta] = useState<number | null>(null)
  const [refrescando, setRefrescando] = useState(false)
  const cargarRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    setLimpiadaHasta(carreraId ? leerLimpieza(carreraId) : null)
  }, [carreraId])

  // La actividad se refresca sola mientras el dashboard está abierto
  useEffect(() => {
    if (!carreraId) {
      setActividad([])
      return undefined
    }
    let activo = true

    const cargar = () =>
      obtenerActividadCarrera(carreraId, LIMITE_ACTIVIDAD)
        .then((datos) => { if (activo) setActividad(datos) })
        .catch(() => { /* es secundaria: se deja la última lista cargada ante un error transitorio*/ })

    cargarRef.current = cargar
    void cargar()
    const intervalo = setInterval(() => void cargar(), INTERVALO_ACTIVIDAD_MS)

    return () => {
      activo = false
      clearInterval(intervalo)
    }
  }, [carreraId])

  const refrescar = useCallback(async () => {
    setRefrescando(true)
    try {
      await cargarRef.current()
    } finally {
      setRefrescando(false)
    }
  }, [])

  // Oculta lo que hay hasta ahora (nunca antes de la actividad más nueva, por si el reloj de este equipo está atrasado)
  const limpiarActividad = useCallback(() => {
    if (!carreraId) return
    const masNueva = actividad.reduce((max, a) => Math.max(max, new Date(a.fechaHora).getTime()), 0)
    const hasta = Math.max(Date.now(), masNueva)
    guardarLimpieza(carreraId, hasta)
    setLimpiadaHasta(hasta)
  }, [carreraId, actividad])

  const mostrarActividadOculta = useCallback(() => {
    if (carreraId) guardarLimpieza(carreraId, null)
    setLimpiadaHasta(null)
  }, [carreraId])

  const actividadVisible = limpiadaHasta === null
    ? actividad
    : actividad.filter((a) => new Date(a.fechaHora).getTime() > limpiadaHasta)

  const data: DashboardData = {
    nextRace: carrera
      ? {
          name: carrera.nombre,
          startsAt: carrera.fechaHoraCarrera,
          location: `${carrera.lugar.nombre}, ${carrera.lugar.localidad}`,
        }
      : null,
    registrations: {
      confirmed: detalle?.cantidadInscriptosConfirmados ?? 0,
      capacity: carrera?.participantesMax ?? 0,
    },
    activities: actividadVisible,
    rfid: null,
    unreadNotifications: null,
    sincronizacion: {
      estado: 'no-disponible',
      ultimaVez: null,
    },
  }

  // El panel RFID usa la última lectura real, aunque la lista de actividad esté limpiada
  const ultimaLectura = actividad.find((a) => a.tipo === 'lectura') ?? null

  return {
    data,
    cargando,
    ultimaLectura,
    hayActividadOculta: limpiadaHasta !== null,
    refrescando,
    refrescar,
    limpiarActividad,
    mostrarActividadOculta,
  }
}