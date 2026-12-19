// frontend/src/hooks/useCarreraActual.ts
import { useLocation, useParams } from 'react-router-dom';
import { useCarrera } from '../context/CarreraContext';
import { useCarreraSeleccion, type SeccionClasificador } from '../context/SeleccionarCarreraContext';
import type { Carrera } from '../types/carrera';
import { slugCarrera } from '../utils/carrera';

const seccionesValidas: SeccionClasificador[] = [
  'entrega-kits',
  'clasificaciones',
  'resultados',
];

function detectarSeccionDesdePath(pathname: string): SeccionClasificador | null {
  return seccionesValidas.find((sec) => pathname.includes(sec)) ?? null;
}

export function useCarreraActual(seccion?: SeccionClasificador): Carrera | null {
  const { carreras, getCarreraById } = useCarrera();
  const { obtenerIdCarrera } = useCarreraSeleccion();
  const { id: paramId, nombreCarrera } = useParams();
  const { pathname } = useLocation();

  const seccionActiva = seccion ?? detectarSeccionDesdePath(pathname);
  const carreraId = (seccionActiva ? obtenerIdCarrera(seccionActiva) : null) ?? paramId ?? null;

  if (carreraId) {
    return getCarreraById(carreraId) ?? null;
  }

  if (nombreCarrera) {
    const slugBuscado = decodeURIComponent(nombreCarrera).toLowerCase();
    return (
      carreras.find((carrera) => {
        const anio = new Date(carrera.fechaHoraCarrera).getFullYear().toString();
        return (
          slugCarrera(`${carrera.nombre} ${anio}`).toLowerCase() === slugBuscado ||
          slugCarrera(carrera.nombre).toLowerCase() === slugBuscado
        );
      }) ?? null
    );
  }

  return null;
}
