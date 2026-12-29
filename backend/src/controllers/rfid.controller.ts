//backend/src/controllers/rfid.controller.ts
import { Request, Response } from "express";
import { cambiarConfiguracionRfid, configuracionRfid, estadoRfid } from "../rfid/lectorRfid";

export function estado(_req: Request, res: Response) {
    return res.json(estadoRfid());
}

export function obtenerConfiguracion(_req: Request, res: Response) {
    return res.json(configuracionRfid());
}

export async function guardarConfiguracion(req: Request, res: Response) {
    return res.json(await cambiarConfiguracionRfid(req.body));
}