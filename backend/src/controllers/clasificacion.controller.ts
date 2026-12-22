//backend/src/controllers/clasificacion.controller.ts
import type { Request, Response } from "express";
import * as clasificacionService from "../services/clasificacion.service";
import { suscribirCliente } from "../services/clasificacionEnVivo.service";
import { clasificacionCarreraQuerySchema, tiempoRealQuerySchema } from "../validations/clasificacion.validations";

export async function getByCarrera(req: Request, res: Response) {
    const filtros = clasificacionCarreraQuerySchema.parse(req.query);
    const pagina = await clasificacionService.listarPorCarrera(req.params.id as string, filtros);
    return res.json(pagina);
}

export async function getTiempoReal(req: Request, res: Response) {
    const { limite } = tiempoRealQuerySchema.parse(req.query);
    const tiempoReal = await clasificacionService.obtenerTiempoReal(req.params.id as string, limite);
    return res.json(tiempoReal);
}

// Server-Sent Events: avisa cuando cambia la clasificación de la carrera
export function getEventos(req: Request, res: Response) {
    res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
    });
    res.write("retry: 3000\n\n"); // si se corta, el navegador reintenta a los 3 segundos

    const darDeBaja = suscribirCliente(req.params.id as string, res);
    req.on("close", darDeBaja);
}

export async function getById(req: Request, res: Response) {
    const clasificacion = await clasificacionService.obtenerPorId(req.params.id as string);
    return res.json(clasificacion);
}

export async function patchEstado(req: Request, res: Response) {
    const clasificacion = await clasificacionService.cambiarEstado(req.params.id as string, req.body.estado, req.usuario!.id);
    return res.json(clasificacion);
}

export async function putResultado(req: Request, res: Response) {
    const clasificacion = await clasificacionService.registrarResultado(req.params.id as string, req.body, req.usuario!.id);
    return res.json(clasificacion);
}

export async function postImportar(req: Request, res: Response) {
    const resultado = await clasificacionService.importarResultados(req.params.id as string, req.body, req.usuario!.id);
    return res.json(resultado);
}