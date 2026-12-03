//backend/src/controllers/personaFusion.controller.ts
import type { Request, Response } from "express";
import * as personaFusionService from "../services/personaFusion.service";
import { previsualizarQuerySchema } from "../validations/personaFusion.validations";

export async function listar(_req: Request, res: Response) {
    return res.json(await personaFusionService.buscarDnisDuplicados());
}

export async function obtener(req: Request, res: Response) {
    const { canonicaId, duplicadaId } = previsualizarQuerySchema.parse(req.query);
    return res.json(await personaFusionService.previsualizar(req.params.dni as string, canonicaId, duplicadaId));
}

export async function fusionar(req: Request, res: Response) {
    const resultado = await personaFusionService.fusionar(req.params.dni as string, req.body, req.usuario!.id);
    if (!resultado.fusionada) {
        return res.status(409).json({ error: "La fusión tiene conflictos sin resolver.", conflictos: resultado.conflictos });
    }
    return res.status(204).end();
}