//backend/src/routes/carreraEstado.routes.ts
import { Router } from "express";
import * as carreraEstadoController from "../controllers/carreraEstado.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validateParams } from "../middlewares/validate.middleware";
import { idParamSchema } from "../validations/id.validations";

const router = Router();

// Solo el administrador da inicio y fin a la carrera
const soloAdmin = [authenticate, authorize("Administrador")];

router.post("/carreras/:id/iniciar",
    ...soloAdmin, validateParams(idParamSchema), carreraEstadoController.iniciar);

router.post("/carreras/:id/finalizar",
    ...soloAdmin, validateParams(idParamSchema), carreraEstadoController.finalizar);

export default router;