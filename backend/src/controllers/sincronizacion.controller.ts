//backend/src/controllers/sincronizacion.controller.ts
import type { Request, Response } from "express";
import { estadoSincronizacion } from "../sync/powersync";
import { enviarEstadoA, suscribirClienteSincronizacion } from "../services/sincronizacionEnVivo.service";

export async function estado(_req: Request, res: Response) {
    return res.json(await estadoSincronizacion());
}

// Server-Sent Events: el estado de la sincronización y los cambios de la base local, al instante
export async function eventos(req: Request, res: Response) {
    res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
    });
    res.write("retry: 3000\n\n"); // si se corta, el navegador reintenta a los 3 segundos

    const darDeBaja = suscribirClienteSincronizacion(res);
    req.on("close", darDeBaja);
    // Apenas se conecta, el estado actual (después llegan solo los cambios)
    try {
        enviarEstadoA(res, await estadoSincronizacion());
    } catch (error) {
        console.error("No se pudo enviar el estado inicial de la sincronización", error);
    }
}
