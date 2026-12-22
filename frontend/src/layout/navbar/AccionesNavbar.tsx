//frontend/src/layout/navbar/AccionesNavbar.tsx
import { Bell, CircleHelp, UserRound, Cloud } from 'lucide-react';
import { Button } from 'react-bootstrap';
import type { EstadoSincronizacion } from '../../types/sincronizacion';
import { useAuth } from '../../context/AuthContext';
import { useEstadoSincronizacion } from '../../hooks/useEstadoSincronizacion';

const estadosSincronizacion: Record<
    EstadoSincronizacion,
    { color: string; texto: string }
> = {
    conectado: { color: 'success', texto: 'Sincronizado' },
    sincronizando: { color: 'warning', texto: 'Sincronizando...' },
    'sin-conexion': {
        color: 'danger',
        texto: 'Sin conexión: guardando localmente'
    },
    'no-disponible': {
        color: 'secondary',
        texto: 'Sincronización no disponible'
    },
};

export default function AccionesNavbar() {
    const { estado, ultimaVez } = useEstadoSincronizacion();
    const { color, texto } = estadosSincronizacion[estado];
    const descripcion = ultimaVez ? `${texto} (última sincronización: ${ultimaVez})` : texto;
    const { usuario } = useAuth();

    return (
        <div className="d-flex align-items-center gap-2 flex-shrink-0">
            <Button
                variant="link"
                className="link-secondary position-relative p-1 d-inline-flex"
                aria-label={descripcion}
                title={descripcion}
                type="button"
            >
                <Cloud size={20} className={`text-${color}`} />
                <span
                    className={`position-absolute top-0 end-0 p-1 rounded-circle pe-none bg-${color}`}
                />
            </Button>

            <Button
                variant="link"
                className="link-secondary p-1 d-inline-flex"
                aria-label="Notificaciones"
                type="button"
            >
                <Bell size={20} />
            </Button>

            <Button
                variant="link"
                className="link-secondary p-1 d-inline-flex"
                aria-label="Ayuda"
                type="button"
            >
                <CircleHelp size={20} />
            </Button>

            <div className="d-flex align-items-center gap-1">
                <Button
                    variant="link"
                    className="link-secondary p-1 d-inline-flex"
                    aria-label="Perfil"
                    type="button"
                >
                    <UserRound size={20} />
                </Button>
                <span>Hola, {usuario?.persona.nombre}!</span>
            </div>
        </div>
    );
}