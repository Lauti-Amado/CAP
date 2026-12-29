//backend/src/routes/rfid.routes.ts
import { Router } from "express";
import * as rfidController from "../controllers/rfid.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

//Estado de la conexión con la CloudBox y del lector RFID
router.get("/estado", authenticate, authorize("Administrador", "Clasificador"), rfidController.estado);

export default router;