//backend/src/routes/pagoInscripcion.routes.ts
import { Router } from "express";
import * as pagoInscripcionController from "../controllers/pagoInscripcion.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validateParams } from "../middlewares/validate.middleware";
import { idParamSchema } from "../validations/id.validations";

const router = Router();

const protegido = [authenticate, authorize("Administrador", "Clasificador")];

router.post("/inscripciones/:id/pago",
    ...protegido, validateParams(idParamSchema), pagoInscripcionController.confirmar);

export default router;
