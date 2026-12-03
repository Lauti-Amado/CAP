//backend/src/routes/sincronizacion.routes.ts
import { Router } from "express";
import * as sincronizacionController from "../controllers/sincronizacion.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

// Semáforo de la barra: gris, verde, amarillo o rojo (cualquier usuario con sesión)
router.get("/estado", authenticate, sincronizacionController.estado);

export default router;