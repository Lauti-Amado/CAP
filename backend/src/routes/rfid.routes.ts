//backend/src/routes/rfid.routes.ts
import { Router } from "express";
import * as rfidController from "../controllers/rfid.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { configRfidSchema } from "../rfid/configRfid";

const router = Router();

//Estado de la conexión con la CloudBox y del lector RFID
router.get("/estado", authenticate, authorize("Administrador", "Clasificador"), rfidController.estado);

//Configuración RFID de esta notebook (rfid.json): consultarla y cambiarla, que vuelve a conectar con la CloudBox
router.get("/configuracion", authenticate, authorize("Administrador"), rfidController.obtenerConfiguracion);
router.put("/configuracion",
    authenticate,
    authorize("Administrador"),
    validate(configRfidSchema),
    rfidController.guardarConfiguracion
);

export default router;