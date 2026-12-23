//backend/tests/sesionCloudbox.test.ts
// La sesión de cronometraje de la CloudBox acompaña a la carrera (rfid/lectorRfid.ts y listeners/rfid.listener.ts),
// y la diferencia de hora con la notebook queda en el estado. Nunca frena la carrera.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { crearCloudboxFalsa, hasta, type CloudboxFalsa } from "./helpers/cloudboxFalsa";

const carpeta = entornoDePrueba("prisma");
let falsa: CloudboxFalsa;

before(async () => {
    await crearBase("prisma", carpeta);
    // La CloudBox va 5 segundos adelantada
    falsa = await crearCloudboxFalsa({
        GETSYSTEMTIME: () => ({ timestamp: new Date(Date.now() + 5000).toISOString().replace("T", ";") }),
    });
});

after(async () => {
    const { detenerLectorRfid } = await import("../src/rfid/lectorRfid.js");
    await detenerLectorRfid();
    await falsa.cerrar();
    await limpiarBase("prisma", carpeta);
});

test("sin rfid.json no se conecta y la sesión no hace nada", async () => {
    process.env.RFID_CONFIG = path.join(carpeta, "no-existe.json");
    const rfid = await import("../src/rfid/lectorRfid.js");
    await rfid.iniciarLectorRfid();
    await rfid.iniciarSesionCloudbox();
    const estado = rfid.estadoRfid();
    assert.equal(estado.configurado, false);
    assert.equal(estado.sesion.estado, "sinIniciar");
});

test("al iniciar y finalizar la carrera se manda START y STOP, y se mide la hora", async () => {
    const ruta = path.join(carpeta, "rfid.json");
    writeFileSync(ruta, JSON.stringify({ cloudbox: { host: "127.0.0.1", puerto: falsa.puerto } }));
    process.env.RFID_CONFIG = ruta;

    const rfid = await import("../src/rfid/lectorRfid.js");
    const { registrarListenerRfid } = await import("../src/listeners/rfid.listener.js");
    const { notificarCarreraFinalizada, notificarCarreraIniciada } = await import("../src/events/carrera.events.js");
    registrarListenerRfid();

    await rfid.iniciarLectorRfid();
    await hasta(() => rfid.estadoRfid().conexion === "conectada" && rfid.estadoRfid().diferenciaHoraMs !== null);
    const diferencia = rfid.estadoRfid().diferenciaHoraMs!;
    assert.ok(Math.abs(diferencia - 5000) < 500, `diferencia medida: ${diferencia}`);

    notificarCarreraIniciada({ carreraId: "c1" });
    await hasta(() => rfid.estadoRfid().sesion.estado === "iniciada");
    assert.ok(falsa.comandos.includes("START"));

    notificarCarreraFinalizada({ carreraId: "c1" });
    await hasta(() => rfid.estadoRfid().sesion.estado === "detenida");
    assert.ok(falsa.comandos.includes("STOP"));

    // Si el lector no está, START responde un error: queda en el estado y no se lanza nada
    falsa.respuestas.START = "READERNOTOK";
    await rfid.iniciarSesionCloudbox();
    assert.deepEqual([rfid.estadoRfid().sesion.estado, rfid.estadoRfid().sesion.detalle], ["error", "READERNOTOK"]);
});