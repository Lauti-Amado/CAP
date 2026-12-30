//backend/tests/lectorRfidPrimeraPasada.test.ts
// Conectar a la CloudBox no escribe nada en la base local: la fila LectorRFID se crea con la primera pasada.
// Antes del primer inicio de sesión una escritura local no se puede subir y traba la descarga del personal
// (docs/sincronizacion/prueba-punta-a-punta.md).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { crearCloudboxFalsa, hasta, type CloudboxFalsa } from "./helpers/cloudboxFalsa";

const carpeta = entornoDePrueba("prisma");
let falsa: CloudboxFalsa;

async function hastaQue(condicion: () => Promise<boolean>, maximoMs = 3000): Promise<void> {
    const limite = Date.now() + maximoMs;
    while (!(await condicion())) {
        if (Date.now() > limite) throw new Error("No se cumplió la condición a tiempo");
        await new Promise((r) => setTimeout(r, 50));
    }
}

before(async () => {
    await crearBase("prisma", carpeta);
    falsa = await crearCloudboxFalsa();
});

after(async () => {
    const { detenerLectorRfid } = await import("../src/rfid/lectorRfid.js");
    await detenerLectorRfid();
    await falsa.cerrar();
    await limpiarBase("prisma", carpeta);
});

test("al conectar no se crea el lector; con la primera pasada sí, y la lectura queda guardada", async () => {
    const ruta = path.join(carpeta, "rfid.json");
    writeFileSync(ruta, JSON.stringify({ cloudbox: { host: "127.0.0.1", puerto: falsa.puerto }, codigoLector: 7 }));
    process.env.RFID_CONFIG = ruta;

    const rfid = await import("../src/rfid/lectorRfid.js");
    const { prisma } = await import("../src/config/prisma.js");
    const { fechaParaCloudbox } = await import("../src/rfid/protocoloCloudbox.js");

    await rfid.iniciarLectorRfid();
    await hasta(() => rfid.estadoRfid().conexion === "conectada");
    assert.equal(await prisma.lectorRFID.count(), 0);

    // EPC sin chip: se guarda como lectura huérfana del lector 7
    falsa.enviar({ epc: "E2 80 11 60 60 00 FF FF", timestamp: fechaParaCloudbox(new Date()), seenCount: 3, antenna: 1, rssi: -50, passingNumber: 1 });
    await hastaQue(async () => (await prisma.lecturaHuerfana.count()) === 1);
    const lectores = await prisma.lectorRFID.findMany();
    assert.deepEqual(lectores.map((l) => l.codigo), [7]);
    assert.equal((await prisma.lecturaHuerfana.findFirstOrThrow()).lectorRFIDId, lectores[0]!.id);
});
