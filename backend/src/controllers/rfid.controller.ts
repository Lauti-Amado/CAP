//backend/src/controllers/rfid.controller.ts
import { Request, Response } from "express";
import { estadoRfid } from "../rfid/lectorRfid";

export function estado(_req: Request, res: Response) {
    return res.json(estadoRfid());
}