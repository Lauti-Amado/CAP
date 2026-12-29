//backend/tests/avisosEnVivo.test.ts
// Avisos en vivo de lo que llega por sync (sync/avisosEnVivo.ts) contra una base creada por PowerSync de verdad.
// La descarga escribe en las tablas internas (ps_data__<Tabla>) sin pasar por la cola de subida: se imita así.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-envivo-"));
process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
process.env.BASE_LOCAL = "powersync";

type Modulos = {
    baseLocal: typeof import("../src/db/baseLocal.js");
    sync: typeof import("../src/sync/powersync.js");
    avisos: typeof import("../src/sync/avisosEnVivo.js");
};
let m: Modulos;

before(async () => {
    m = {
        baseLocal: await import("../src/db/baseLocal.js"),
        sync: await import("../src/sync/powersync.js"),
        avisos: await import("../src/sync/avisosEnVivo.js"),
    };
    await m.baseLocal.inicializarBaseLocal();
});

after(async () => {
    await m.sync.detenerSincronizacion();
    rmSync(carpeta, { recursive: true, force: true });
});

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function escuchar(carreras: string[]) {
    const avisadas: string[] = [];
    const dejar = m.avisos.escucharCambiosEnVivo(m.sync.obtenerPowerSync(), () => carreras, (id) => avisadas.push(id));
    return { avisadas, dejar };
}

test("una fila que baja por sync avisa a las carreras con la pantalla abierta", async () => {
    const { avisadas, dejar } = escuchar(["c1", "c2"]);
    const datos = JSON.stringify({ tiempoLlegada: 3600, estado: "Finalizo", clasificacionId: "x" });
    await m.sync.obtenerPowerSync().execute(`INSERT INTO ps_data__Resultado (id, data) VALUES (?, ?)`, [randomUUID(), datos]);
    await esperar(400);
    dejar();
    assert.deepEqual(avisadas.sort(), ["c1", "c2"]);
});

test("una escritura local en una tabla de la clasificación también avisa (una sola vez por ráfaga)", async () => {
    const { avisadas, dejar } = escuchar(["c1"]);
    const base = m.sync.obtenerPowerSync();
    await base.execute(`INSERT INTO "EjecucionCarrera" (id, carreraId, fechaHoraInicio) VALUES (?, ?, ?)`, [randomUUID(), "c1", new Date().toISOString()]);
    await base.execute(`INSERT INTO "EjecucionCarrera" (id, carreraId, fechaHoraInicio) VALUES (?, ?, ?)`, [randomUUID(), "c1", new Date().toISOString()]);
    await esperar(400);
    dejar();
    assert.deepEqual(avisadas, ["c1"]);
});

test("un cambio en otra tabla no avisa, y sin pantallas abiertas no se avisa a nadie", async () => {
    const otra = escuchar(["c1"]);
    await m.sync.obtenerPowerSync().execute(`INSERT INTO "Categoria" (id, nombre, descripcion) VALUES (?, ?, ?)`, [randomUUID(), "Parque", "d"]);
    await esperar(400);
    otra.dejar();
    assert.deepEqual(otra.avisadas, []);

    const nadie = escuchar([]);
    await m.sync.obtenerPowerSync().execute(`INSERT INTO ps_data__Clasificacion (id, data) VALUES (?, ?)`, [randomUUID(), "{}"]);
    await esperar(400);
    nadie.dejar();
    assert.deepEqual(nadie.avisadas, []);
});

test("después de dejar de escuchar no llegan más avisos", async () => {
    const { avisadas, dejar } = escuchar(["c1"]);
    dejar();
    await m.sync.obtenerPowerSync().execute(`INSERT INTO ps_data__Clasificacion (id, data) VALUES (?, ?)`, [randomUUID(), "{}"]);
    await esperar(400);
    assert.deepEqual(avisadas, []);
});