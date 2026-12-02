//backend/src/routes/personaFusion.routes.ts
import { Router } from "express";
import * as personaFusionController from "../controllers/personaFusion.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validate, validateParams } from "../middlewares/validate.middleware";
import { dniParamSchema, fusionarSchema } from "../validations/personaFusion.validations";

const router = Router();

router.use(authenticate, authorize("Administrador"));

// DNIs con más de una Persona
router.get("/", personaFusionController.listar);

// Las dos Personas del par, qué tiene cada una y los conflictos pendientes
router.get("/:dni", validateParams(dniParamSchema), personaFusionController.obtener);

// Ejecuta la fusión. Si quedan conflictos sin resolver responde 409 y no escribe nada
router.post("/:dni/fusionar",
    validateParams(dniParamSchema), validate(fusionarSchema), personaFusionController.fusionar);

export default router;