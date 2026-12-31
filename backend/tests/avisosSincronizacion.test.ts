//backend/tests/avisosSincronizacion.test.ts
// Avisos en vivo de la sincronización para todo el frontend (sync/avisosSincronizacion.ts y
// services/sincronizacionEnVivo.service.ts) contra una base creada por PowerSync de verdad.
// La descarga escribe en las tablas internas (ps_data__<Tabla>) sin pasar por la cola de subida: se imita así.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Response } from "express";

const carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-avisos-sync-"));
process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
process.env.BASE_LOCAL = "powersync";

type Modulos = {
    baseLocal: typeof import("../src/db/baseLocal.js");
    sync: typeof import("../src/sync/powersync.js");
    avisos: typeof import("../src/sync/avisosSincronizacion.js");
    enVivo: typeof import("../src/services/sincronizacionEnVivo.service.js");
};
let m: Modulos;

before(async () => {
    m = {
        baseLocal: await import("../src/db/baseLocal.js"),
        sync: await import("../src/sync/powersync.js"),
        avisos: await import("../src/sync/avisosSincronizacion.js"),
        enVivo: await import("../src/services/sincronizacionEnVivo.service.js"),
    };
    await m.baseLocal.inicializarBaseLocal();
});

after(async () => {
    await m.sync.detenerSincronizacion();
    rmSync(carpeta, { recursive: true, force: true });
});

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function escuchar() {
    const cambios: string[][] = [];
    let estados = 0;
    const dejar = m.avisos.escucharSincronizacion(m.sync.obtenerPowerSync(), () => { estados++; }, (tablas) => cambios.push(tablas));
    return { cambios, estados: () => estados, dejar };
}

test("los nombres internos de PowerSync se traducen a las tablas del schema", () => {
    assert.deepEqual(
        m.avisos.nombresDeTablas(["ps_data__Carrera", "ps_data_local__Inscripcion", "ps_data__Carrera", "ps_oplog", "Resultado"]).sort(),
        ["Carrera", "Inscripcion", "Resultado"],
    );
});

test("lo que baja por sync avisa qué tablas cambiaron, en un solo aviso por ráfaga", async () => {
    const { cambios, estados, dejar } = escuchar();
    const base = m.sync.obtenerPowerSync();
    await base.execute(`INSERT INTO ps_data__Carrera (id, data) VALUES (?, ?)`, [randomUUID(), "{}"]);
    await base.execute(`INSERT INTO ps_data__Inscripcion (id, data) VALUES (?, ?)`, [randomUUID(), "{}"]);
    await esperar(500);
    dejar();
    assert.equal(cambios.length, 1);
    assert.deepEqual(cambios[0].sort(), ["Carrera", "Inscripcion"]);
    assert.ok(estados() >= 1, "con los cambios también se avisa el estado (cambios pendientes de subida)");
});

test("una escritura local también avisa", async () => {
    const { cambios, dejar } = escuchar();
    await m.sync.obtenerPowerSync().execute(`INSERT INTO "Categoria" (id, nombre, descripcion) VALUES (?, ?, ?)`, [randomUUID(), "Parque", "d"]);
    await esperar(500);
    dejar();
    assert.deepEqual(cambios, [["Categoria"]]);
});

test("después de dejar de escuchar no llegan más avisos", async () => {
    const { cambios, dejar } = escuchar();
    dejar();
    await m.sync.obtenerPowerSync().execute(`INSERT INTO ps_data__Clasificacion (id, data) VALUES (?, ?)`, [randomUUID(), "{}"]);
    await esperar(500);
    assert.deepEqual(cambios, []);
});

function clienteFalso() {
    const escrito: string[] = [];
    let terminado = false;
    const res = { write: (texto: string) => { escrito.push(texto); return true; }, end: () => { terminado = true; } };
    return { res: res as unknown as Response, escrito, terminado: () => terminado };
}

test("los avisos llegan a los clientes conectados como eventos SSE, y no después de darse de baja", () => {
    const uno = clienteFalso();
    const dos = clienteFalso();
    const bajaUno = m.enVivo.suscribirClienteSincronizacion(uno.res);
    const bajaDos = m.enVivo.suscribirClienteSincronizacion(dos.res);
    assert.equal(m.enVivo.hayClientesSincronizacion(), true);

    m.enVivo.avisarCambiosLocales(["Carrera"]);
    m.enVivo.avisarEstadoSincronizacion({ color: "verde" });
    assert.deepEqual(uno.escrito, [
        `event: cambios\ndata: {"tablas":["Carrera"]}\n\n`,
        `event: estado\ndata: {"color":"verde"}\n\n`,
    ]);

    bajaUno();
    m.enVivo.avisarCambiosLocales(["Inscripcion"]);
    assert.equal(uno.escrito.length, 2);
    assert.equal(dos.escrito.length, 3);

    m.enVivo.cerrarClientesSincronizacion();
    assert.equal(dos.terminado(), true);
    assert.equal(m.enVivo.hayClientesSincronizacion(), false);
    bajaDos();
});
