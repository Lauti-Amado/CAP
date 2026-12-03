//backend/src/services/lecturaHuerfana.service.ts
import { prisma } from "../config/prisma";
import { crearBuffer } from "../db/bufferEscritura";
import { insertarVarias, type Fila } from "../db/escritura";
import { escribir } from "../db/transaccion";

export type LecturaHuerfanaEntrada = {
    codigoEpc: string;
    fechaHoraLectura: Date;
    intensidad: number;
    lectorRFIDId: string;
};

// Cada lectura es una fila, pero se guardan de a lotes: el lector puede emitir muchas por segundo
// y cada escritura suelta sería una transacción más en la cola de subida.
const buffer = crearBuffer<Fila>((lote) => escribir((ejecutor) => insertarVarias(ejecutor, "LecturaHuerfana", lote)).then(() => undefined));

// Registra una lectura cuyo EPC no pertenece a ningún chip asociado a un dorsal.
// No se usa para clasificar: queda registrada solo para monitoreo y auditoría.
// Se guarda en segundo plano (como máximo ~1 s después); al apagar la app se llama a vaciarLecturasHuerfanas().
export function registrarLecturaHuerfana(datos: LecturaHuerfanaEntrada): void {
    buffer.agregar({
        // Mismo formato que Chip.numero, para poder compararlos
        codigoEpc: datos.codigoEpc.trim().toUpperCase(),
        fechaHoraLectura: datos.fechaHoraLectura,
        intensidad: datos.intensidad,
        lectorRFIDId: datos.lectorRFIDId,
    });
}

export function vaciarLecturasHuerfanas(): Promise<void> {
    return buffer.vaciar();
}