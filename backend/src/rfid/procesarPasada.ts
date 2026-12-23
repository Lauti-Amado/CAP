//backend/src/rfid/procesarPasada.ts
// Qué se hace con cada pasada que manda la CloudBox (docs/rfid/cloudbox.md):
// - sin EPC: se ignora (el manual dice que puede faltar);
// - con menos lecturas que el mínimo por pasada (RF8): se descarta como lectura falsa;
// - EPC de un chip asociado a un dorsal: se guarda como LecturaRFID;
// - EPC desconocido: se guarda como LecturaHuerfana, solo para auditoría.
// Todavía no crea Resultados: eso depende de las reglas de docs/rfid/parametros-de-lectura.md, que se prueban con el equipo.
import { prisma } from "../config/prisma";
import { registrarLecturaHuerfana } from "../services/lecturaHuerfana.service";
import { registrarLecturaRFID } from "../services/lecturaRFID.service";
import type { PasadaCloudbox } from "./protocoloCloudbox";

export type DestinoPasada = "sinEpc" | "descartada" | "lectura" | "huerfana";

export type ContextoPasada = {
    lectorRFIDId: string;
    lecturasMinimas: number;
};

// LecturaRFID.intensidad es entera y obligatoria; el RSSI puede venir decimal o faltar (supuesto: 0 si falta)
function intensidad(rssi: number | null): number {
    return rssi === null ? 0 : Math.round(rssi);
}

export async function procesarPasada(pasada: PasadaCloudbox, contexto: ContextoPasada): Promise<DestinoPasada> {
    if (!pasada.epc) return "sinEpc";
    if (pasada.vecesLeido !== null && pasada.vecesLeido < contexto.lecturasMinimas) return "descartada";

    const chip = await prisma.chip.findUnique({ where: { numero: pasada.epc }, select: { id: true } });
    const datos = { fechaHoraLectura: pasada.fecha, intensidad: intensidad(pasada.rssi), lectorRFIDId: contexto.lectorRFIDId };

    if (!chip) {
        registrarLecturaHuerfana({ codigoEpc: pasada.epc, ...datos });
        return "huerfana";
    }
    registrarLecturaRFID({ epc: pasada.epc, chipId: chip.id, ...datos });
    return "lectura";
}