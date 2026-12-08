//backend/src/controllers/sincronizacion.controller.ts
import type { Request, Response } from "express";
import { estadoSincronizacion } from "../sync/powersync";

export async function estado(_req: Request, res: Response) {
    return res.json(await estadoSincronizacion());
}