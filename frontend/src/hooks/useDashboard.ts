//frontend/src/hooks/useDashboard.ts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCarrera } from '../context/CarreraContext'
import { useDetalleCarrera } from './useDetalleCarrera'
import { obtenerActividadCarrera } from '../services/dashboardService'
import { obtenerEstadoSincronizacion } from '../services/sincronizacionService'
import type { Carrera } from '../types/carrera'
import type { DashboardActivity, DashboardData } from '../types/dashboard'
import type { EstadoSincronizacion, EstadoSincronizacionApi } from '../types/sincronizacion'

const INTERVALO_ACTIVIDAD_MS = 30_000
const INTERVALO_SINCRONIZACION_MS = 15_000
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

// La carrera más próxima en el tiempo, sea cual sea su estado: la que largue antes a partir de hoy (una carrera
// en curso cuenta como "ahora") y, si ya pasaron todas, la más reciente.
function carreraMasProxima(carreras: Carrera[]): Carrera | null {
  if (carreras.length === 0) return null

  const ahora = Date.now()
  const hoy = new Date().setHours(0, 0, 0, 0)
  const momento = (c: Carrera) => (c.estado === 'En_curso' ? ahora : new Date(c.fechaHoraCarrera).getTime())

  const desdeHoy = carreras.filter((c) => momento(c) >= hoy).sort((a, b) => momento(a) - momento(b))
  if (desdeHoy.length > 0) return desdeHoy[0]

  return [...carreras].sort((a, b) => momento(b) - momento(a))[0]
}

// Semáforo del backend (gris, verde, amarillo, rojo) -> estados que muestra el dashboard
const ESTADO_POR_COLOR: Record<EstadoSincronizacionApi['color'], EstadoSincronizacion> = {
  verde: 'conectado',
  amarillo: 'sincronizando',
  rojo: 'sin-conexion',
  gris: 'no-disponible',
}

function formatearUltimaSincronizacion(iso: string | null): string | null {
  if (!iso) return null
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return null
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(fecha)
}

export function useDashboard() {
  const { carreras, cargando } = useCarrera()
  const carrera = useMemo(() => carreraMasProxima(carreras), [carreras])
  const carreraId = carrera?.id

  const { carrera: detalle } = useDetalleCarrera(carreraId)
  const [actividad, setActividad] = useState<DashboardActivity[]>([])
  const [limpiadaHasta, setLimpiadaHasta] = useState<number | null>(null)
  const [refrescando, setRefrescando] = useState(false)
  const cargarRef = useRef<() => Promise<void>>(async () => {})
  const [estadoSincronizacion, setEstadoSincronizacion] = useState<EstadoSincronizacionApi | null>(null)

  // Estado real de la sincronización, que se actualiza solo mientras el dashboard está abierto
  useEffect(() => {
    let activo = true

    const cargar = () =>
      obtenerEstadoSincronizacion()
        .then((estado) => { if (activo) setEstadoSincronizacion(estado) })
        .catch(() => { if (activo) setEstadoSincronizacion(null) })

    void cargar()
    const intervalo = setInterval(() => void cargar(), INTERVALO_SINCRONIZACION_MS)

    return () => {
      activo = false
      clearInterval(intervalo)
    }
  }, [])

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
          estado: carrera.estado,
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
      estado: estadoSincronizacion ? ESTADO_POR_COLOR[estadoSincronizacion.color] : 'no-disponible',
      ultimaVez: formatearUltimaSincronizacion(estadoSincronizacion?.ultimaSincronizacion ?? null),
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