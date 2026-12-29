//backend/src/listeners/rfid.listener.ts
import { alFinalizarseCarrera, alIniciarseCarrera } from "../events/carrera.events";
import { detenerSesionCloudbox, iniciarSesionCloudbox } from "../rfid/lectorRfid";

// La sesión de cronometraje de la CloudBox acompaña a la carrera. Si no hay CloudBox configurada o falla, la carrera
// sigue igual: el error queda en el estado del lector y la clasificación sigue en manual.
export function registrarListenerRfid() {
    alIniciarseCarrera(() => void iniciarSesionCloudbox());
    alFinalizarseCarrera(() => void detenerSesionCloudbox());
}