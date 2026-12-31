//backend/src/services/sincronizacionEnVivo.service.ts
// Avisos en vivo de la sincronización para todo el frontend (Server-Sent Events, GET /api/sincronizacion/eventos):
// - "estado": el semáforo cambió (conexión, subida, bajada, error, DNI duplicados);
// - "cambios": cambiaron filas de la base local, porque bajaron de la web o porque las escribió este equipo.
// No envía filas: cada pantalla vuelve a pedir lo suyo a la API, que sigue siendo la única fuente de verdad.
import type { Response } from "express";

const clientes = new Set<Response>();

const LATIDO_MS = 25_000;

function escribir(res: Response, evento: string, datos: unknown): void {
    res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`);
}

// Registra la conexión de un cliente. Devuelve la función que la da de baja.
export function suscribirClienteSincronizacion(res: Response): () => void {
    clientes.add(res);
    // Un comentario SSE cada tanto evita que la conexión inactiva se corte
    const latido = setInterval(() => res.write(": latido\n\n"), LATIDO_MS);
    return () => {
        clearInterval(latido);
        clientes.delete(res);
    };
}

export function enviarEstadoA(res: Response, estado: unknown): void {
    escribir(res, "estado", estado);
}

export function avisarEstadoSincronizacion(estado: unknown): void {
    for (const res of clientes) escribir(res, "estado", estado);
}

// tablas: nombres de las tablas del schema que cambiaron (vacío si no se sabe: el frontend recarga todo)
export function avisarCambiosLocales(tablas: string[]): void {
    for (const res of clientes) escribir(res, "cambios", { tablas });
}

export function hayClientesSincronizacion(): boolean {
    return clientes.size > 0;
}

// Al apagar el backend: server.close() espera a que terminen las conexiones abiertas
export function cerrarClientesSincronizacion(): void {
    for (const res of clientes) res.end();
    clientes.clear();
}
