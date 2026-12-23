//backend/tests/configuracionRfid.test.ts
// rfid.json: validación, guardado y cambio de configuración desde la app (rfid/configRfid.ts y rfid/lectorRfid.ts).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { crearCloudboxFalsa, hasta, type CloudboxFalsa } from "./helpers/cloudboxFalsa";

const carpeta = entornoDePrueba("prisma");
const ruta = path.join(carpeta, "datos", "rfid.json");
let falsa: CloudboxFalsa;

before(async () => {
    await crearBase("prisma", carpeta);
    process.env.RFID_CONFIG = ruta;
    falsa = await crearCloudboxFalsa();
});

after(async () => {
    const { detenerLectorRfid } = await import("../src/rfid/lectorRfid.js");
    await detenerLectorRfid();
    await falsa.cerrar();
    await limpiarBase("prisma", carpeta);
});

test("el esquema completa los valores por defecto y rechaza los inválidos", async () => {
    const { configRfidSchema } = await import("../src/rfid/configRfid.js");
    const vacia = configRfidSchema.parse({});
    assert.deepEqual(vacia, { cloudbox: { host: null, puerto: 8080 }, codigoLector: 1, lecturasMinimas: 1, bounceSegundos: 5, minutosSinLecturas: 5 });
    assert.equal(configRfidSchema.parse({ cloudbox: { host: "  " } }).cloudbox.host, null);
    assert.equal(configRfidSchema.safeParse({ cloudbox: { host: "192.168.1.10; rm" } }).success, false);
    assert.equal(configRfidSchema.safeParse({ cloudbox: { host: "a", puerto: 70000 } }).success, false);
    assert.equal(configRfidSchema.safeParse({ lecturasMinimas: 0 }).success, false);
});

test("guardar la configuración la escribe en rfid.json y vuelve a conectar; sin host, apaga el lector", async () => {
    const { configRfidSchema, leerConfigRfid } = await import("../src/rfid/configRfid.js");
    const rfid = await import("../src/rfid/lectorRfid.js");

    const nueva = configRfidSchema.parse({ cloudbox: { host: "127.0.0.1", puerto: falsa.puerto }, bounceSegundos: 8 });
    const estado = await rfid.cambiarConfiguracionRfid(nueva);
    assert.equal(estado.configurado, true);
    assert.ok(existsSync(ruta));
    assert.deepEqual(leerConfigRfid(ruta), nueva);
    assert.deepEqual(JSON.parse(readFileSync(ruta, "utf8")), nueva);

    await hasta(() => rfid.estadoRfid().conexion === "conectada");
    await hasta(() => falsa.comandos.includes("SETBOUNCETIME;8"));
    assert.deepEqual(rfid.configuracionRfid(), nueva);

    const apagado = await rfid.cambiarConfiguracionRfid(configRfidSchema.parse({ cloudbox: { host: null } }));
    assert.equal(apagado.configurado, false);
    assert.equal(apagado.conexion, "desconectada");
    assert.equal(leerConfigRfid(ruta).cloudbox.host, null);
});