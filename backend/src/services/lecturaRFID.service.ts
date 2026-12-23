//backend/src/services/lecturaRFID.service.ts
import { prisma } from "../config/prisma";
import { crearBuffer } from "../db/bufferEscritura";
import { insertar, insertarVarias, type Fila } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";

export type LecturaRFIDEntrada = {
    epc: string;
    chipId: string;
    fechaHoraLectura: Date;
    intensidad: number;
    lectorRFIDId: string;
};

// Id determinístico por chip y hora: la misma pasada recibida dos veces (REWIND, o dos notebooks escuchando la
// misma CloudBox) es siempre la misma fila
export function idLecturaRFID(epc: string, fecha: Date): string {
    return idDeterministico("LecturaRFID", epc, fecha.toISOString());
}

// Se guardan de a lotes, como las huérfanas. Antes de insertar se descartan las que ya están (por ejemplo, porque
// otra notebook la guardó y ya bajó por sincronización)
const buffer = crearBuffer<Fila>(async (lote) => {
    const ids = lote.map((fila) => String(fila.id));
    const existentes = new Set(
        (await prisma.lecturaRFID.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((l) => l.id),
    );
    const nuevas = lote.filter((fila, i) => !existentes.has(String(fila.id)) && ids.indexOf(String(fila.id)) === i);
    if (nuevas.length > 0) await escribir((ejecutor) => insertarVarias(ejecutor, "LecturaRFID", nuevas));
});

// Guarda una pasada de un chip asociado a un dorsal (en segundo plano, como máximo ~1 s después)
export function registrarLecturaRFID(datos: LecturaRFIDEntrada): void {
    buffer.agregar({
        id: idLecturaRFID(datos.epc, datos.fechaHoraLectura),
        chipId: datos.chipId,
        fechaHoraLectura: datos.fechaHoraLectura,
        intensidad: datos.intensidad,
        lectorRFIDId: datos.lectorRFIDId,
    });
}

export function vaciarLecturasRFID(): Promise<void> {
    return buffer.vaciar();
}

// Cada CloudBox es un LectorRFID, identificado por el código que se le pone en rfid.json.
// Devuelve su id y lo crea la primera vez (id determinístico: todas las notebooks usan la misma fila)
export function asegurarLectorRFID(codigo: number): Promise<string> {
    return enCola(async () => {
        const id = idDeterministico("LectorRFID", String(codigo));
        const existente = await prisma.lectorRFID.findUnique({ where: { id }, select: { id: true } });
        if (!existente) await escribir((ejecutor) => insertar(ejecutor, "LectorRFID", { id, codigo, fechaHora: new Date() }));
        return id;
    });
}