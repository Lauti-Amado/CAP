//frontend/src/hooks/useEstadoRfid.ts
import { useEffect, useState } from 'react'
import { obtenerEstadoRfid } from '../services/rfidService'
import type { EstadoRfid } from '../types/rfid'

const INTERVALO_MS = 10_000

// Estado del lector RFID (GET /api/rfid/estado), actualizado cada 10 segundos mientras el componente está montado.
// null mientras carga o si el backend no responde. setEstado sirve para mostrar en el momento el estado que devuelve
// guardar la configuración, sin esperar a la próxima consulta.
export function useEstadoRfid() {
  const [estado, setEstado] = useState<EstadoRfid | null>(null)

  useEffect(() => {
    let activo = true
    const actualizar = () =>
      obtenerEstadoRfid()
        .then((nuevo) => { if (activo) setEstado(nuevo) })
        .catch(() => { if (activo) setEstado(null) })

    void actualizar()
    const intervalo = setInterval(() => void actualizar(), INTERVALO_MS)
    return () => {
      activo = false
      clearInterval(intervalo)
    }
  }, [])

  return { estado, setEstado }
}