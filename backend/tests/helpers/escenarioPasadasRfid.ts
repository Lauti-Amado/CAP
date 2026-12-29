//backend/tests/helpers/escenarioPasadasRfid.ts
// Qué se guarda de cada pasada de la CloudBox (rfid/procesarPasada.ts), para los dos modos de la base local.
import assert from "node:assert/strict";

export async function recorrerPasadasRfid(): Promise<void> {
    const { procesarPasada } = await import("../../src/rfid/procesarPasada.js");
    const lecturas = await import("../../src/services/lecturaRFID.service.js");
    const { vaciarLecturasHuerfanas } = await import("../../src/services/lecturaHuerfana.service.js");
    const { escribir } = await import("../../src/db/transaccion.js");
    const { insertar } = await import("../../src/db/escritura.js");
    const { prisma } = await import("../../src/config/prisma.js");

    const EPC = "E280116060000205";
    const chipId = await escribir(async (e) => {
        const dorsal = await insertar(e, "Dorsal", { numero: "101" });
        return String((await insertar(e, "Chip", { numero: EPC, dorsalId: String(dorsal.id) })).id);
    });

    // El lector se crea una sola vez, con el mismo id en todas las notebooks
    const lectorRFIDId = await lecturas.asegurarLectorRFID(1);
    assert.equal(await lecturas.asegurarLectorRFID(1), lectorRFIDId);
    assert.equal(await prisma.lectorRFID.count(), 1);

    const contexto = { lectorRFIDId, lecturasMinimas: 3 };
    const pasada = (epc: string | null, segundo: number, vecesLeido: number | null = 5) => ({
        epc, fecha: new Date(`2026-03-01T10:00:${String(segundo).padStart(2, "0")}.000Z`), vecesLeido, antena: 1, rssi: -55.6, numero: segundo, tagStr: null,
    });

    assert.equal(await procesarPasada(pasada(EPC, 1), contexto), "lectura");
    assert.equal(await procesarPasada(pasada(EPC, 1), contexto), "lectura"); // la misma pasada otra vez (REWIND u otra notebook)
    assert.equal(await procesarPasada(pasada(EPC, 2, null), contexto), "lectura"); // sin seenCount no se filtra
    assert.equal(await procesarPasada(pasada(EPC, 3, 2), contexto), "descartada"); // menos lecturas que el mínimo
    assert.equal(await procesarPasada(pasada("E2000000000000000000DEAD", 4), contexto), "huerfana");
    assert.equal(await procesarPasada(pasada(null, 5), contexto), "sinEpc");

    await lecturas.vaciarLecturasRFID();
    await vaciarLecturasHuerfanas();

    const guardadas = await prisma.lecturaRFID.findMany({ orderBy: { fechaHoraLectura: "asc" } });
    assert.equal(guardadas.length, 2);
    assert.deepEqual(guardadas.map((l) => l.chipId), [chipId, chipId]);
    assert.equal(guardadas[0]!.intensidad, -56);
    assert.equal(guardadas[0]!.id, lecturas.idLecturaRFID(EPC, new Date("2026-03-01T10:00:01.000Z")));

    // Si la misma pasada vuelve a llegar más tarde, ya guardada, tampoco se duplica
    await procesarPasada(pasada(EPC, 1), contexto);
    await lecturas.vaciarLecturasRFID();
    assert.equal(await prisma.lecturaRFID.count(), 2);

    const huerfanas = await prisma.lecturaHuerfana.findMany();
    assert.equal(huerfanas.length, 1);
    assert.equal(huerfanas[0]!.codigoEpc, "E2000000000000000000DEAD");
    assert.equal(huerfanas[0]!.lectorRFIDId, lectorRFIDId);
}