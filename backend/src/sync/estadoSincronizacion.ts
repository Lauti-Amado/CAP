//backend/src/sync/estadoSincronizacion.ts
// Semáforo de sincronización para la barra del frontend. Es puro: recibe los datos del SDK y decide el color.
export type DatosSincronizacion = {
    habilitada: boolean;
    haySesion: boolean;
    conectado: boolean;
    conectando: boolean;
    subiendo: boolean;
    bajando: boolean;
    pendientesDeSubida: number;
    error: string | null;
};

export type ColorSincronizacion = "gris" | "verde" | "amarillo" | "rojo";

export type EstadoSincronizacion = DatosSincronizacion & {
    color: ColorSincronizacion;
    ultimaSincronizacion: string | null;
    // DNI con más de una Persona (el detector solo avisa; la fusión la hace el Administrador)
    dniDuplicados: number;
    ultimaRevisionDuplicados: string | null;
};

// gris: no hay sincronización configurada o nadie inició sesión todavía
// verde: conectado, sin cambios pendientes ni transferencias en curso
// amarillo: conectando, transfiriendo o con cambios locales todavía sin subir
// rojo: sin conexión con el servicio o con un error (por ejemplo, la web rechazó una subida)
export function colorDeSincronizacion(datos: DatosSincronizacion): ColorSincronizacion {
    if (!datos.habilitada || !datos.haySesion) return "gris";
    if (datos.error) return "rojo";
    if (datos.conectando) return "amarillo";
    if (!datos.conectado) return "rojo";
    if (datos.subiendo || datos.bajando || datos.pendientesDeSubida > 0) return "amarillo";
    return "verde";
}