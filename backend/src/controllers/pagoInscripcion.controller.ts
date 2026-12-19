//backend/src/controllers/pagoInscripcion.controller.ts
import type { Request, Response } from "express";
import * as pagoInscripcionService from "../services/pagoInscripcion.service";

export async function confirmar(req: Request, res: Response) {
    await pagoInscripcionService.confirmarPagoPresencial(req.params.id as string, req.usuario!.id);
    return res.status(204).end();
}
