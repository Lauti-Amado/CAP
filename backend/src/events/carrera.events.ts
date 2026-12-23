//backend/src/events/carrera.events.ts
// Avisos de cambio de estado de una carrera, para los módulos que tienen que reaccionar sin que carreraEstado los conozca
// (por ejemplo, iniciar y detener la sesión de la CloudBox).
import { EventEmitter } from "node:events";

const CARRERA_INICIADA = "carrera.iniciada";
const CARRERA_FINALIZADA = "carrera.finalizada";

export type CambioCarrera = { carreraId: string };

const emisor = new EventEmitter();

export function notificarCarreraIniciada(evento: CambioCarrera) {
    emisor.emit(CARRERA_INICIADA, evento);
}

export function notificarCarreraFinalizada(evento: CambioCarrera) {
    emisor.emit(CARRERA_FINALIZADA, evento);
}

export function alIniciarseCarrera(listener: (evento: CambioCarrera) => void) {
    emisor.on(CARRERA_INICIADA, listener);
}

export function alFinalizarseCarrera(listener: (evento: CambioCarrera) => void) {
    emisor.on(CARRERA_FINALIZADA, listener);
}