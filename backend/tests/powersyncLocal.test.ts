//backend/tests/powersyncLocal.test.ts
// Prueba contra una base creada por PowerSync de verdad (no un doble): vistas, escritura con RETURNING, rollback,
// lectura desde una conexión común (como Prisma) y respaldo de una base vieja de Prisma.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { COLUMNAS_POWERSYNC } from "../src/sync/columnasPowerSync.generated";

const carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-ps-"));
process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
process.env.BASE_LOCAL = "powersync";

type Modulos = {
    baseLocal: typeof import("../src/db/baseLocal.js");
    transaccion: typeof import("../src/db/transaccion.js");
    escritura: typeof import("../src/db/escritura.js");
    sync: typeof import("../src/sync/powersync.js");
};
let m: Modulos;

before(async () => {
    // Importar después de fijar el entorno: el singleton toma DATABASE_URL al crearse
    m = {
        baseLocal: await import("../src/db/baseLocal.js"),
        transaccion: await import("../src/db/transaccion.js"),
        escritura: await import("../src/db/escritura.js"),
        sync: await import("../src/sync/powersync.js"),
    };
    await m.baseLocal.inicializarBaseLocal();
});

after(async () => {
    await m.sync.detenerSincronizacion();
    rmSync(carpeta, { recursive: true, force: true });
});

const archivo = () => path.join(carpeta, "local.db");

test("PowerSync crea una vista por cada tabla del esquema", async () => {
    const lectura = new Database(archivo(), { readonly: true });
    const vistas = new Set((lectura.prepare(`SELECT name FROM sqlite_master WHERE type = 'view'`).all() as { name: string }[]).map((v) => v.name));
    lectura.close();
    for (const nombre of Object.keys(COLUMNAS_POWERSYNC)) assert.ok(vistas.has(nombre), `falta la vista ${nombre}`);
});

test("escribir() inserta, actualiza y elimina por el SDK y una conexión común lo ve", async () => {
    const { escribir } = m.transaccion;
    const { insertar, actualizar, eliminar } = m.escritura;

    const fila = await escribir((e) => insertar(e, "Categoria", { nombre: "Parque", descripcion: "d" }));
    assert.equal(fila.nombre, "Parque");

    const comun = new Database(archivo(), { readonly: true });
    assert.equal((comun.prepare(`SELECT nombre FROM "Categoria" WHERE id = ?`).get(fila.id) as any)?.nombre, "Parque");

    assert.equal(await escribir((e) => actualizar(e, "Categoria", String(fila.id), { nombre: "Plaza" })), true);
    assert.equal((comun.prepare(`SELECT nombre FROM "Categoria" WHERE id = ?`).get(fila.id) as any)?.nombre, "Plaza");

    assert.equal(await escribir((e) => eliminar(e, "Categoria", String(fila.id))), true);
    assert.equal(comun.prepare(`SELECT 1 FROM "Categoria" WHERE id = ?`).get(fila.id), undefined);
    comun.close();
});

test("si el trabajo lanza un error no se guarda nada", async () => {
    const { escribir } = m.transaccion;
    const { insertar } = m.escritura;
    await assert.rejects(
        escribir(async (e) => {
            await insertar(e, "Categoria", { nombre: "Fantasma", descripcion: "d" });
            throw new Error("falla a propósito");
        }),
        /falla a propósito/,
    );
    const comun = new Database(archivo(), { readonly: true });
    assert.equal(comun.prepare(`SELECT 1 FROM "Categoria" WHERE nombre = 'Fantasma'`).get(), undefined);
    comun.close();
});

test("dentro de la transacción consultar() ve lo escrito sin confirmar", async () => {
    const { escribir } = m.transaccion;
    const { insertar } = m.escritura;
    const visto = await escribir(async (e) => {
        const f = await insertar(e, "Categoria", { nombre: "Interno", descripcion: "d" });
        return e.consultar<{ id: string }>(`SELECT "id" FROM "Categoria" WHERE "id" = ?`, [f.id as string]);
    });
    assert.equal(visto.length, 1);
});

test("enCola() ejecuta las operaciones de a una y sigue tras un error", async () => {
    const { enCola } = m.transaccion;
    const orden: string[] = [];
    const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const a = enCola(async () => { orden.push("a1"); await espera(30); orden.push("a2"); });
    const b = enCola(async () => { orden.push("b1"); throw new Error("b falla"); });
    const c = enCola(async () => { orden.push("c1"); return 7; });
    await a;
    await assert.rejects(b, /b falla/);
    assert.equal(await c, 7);
    assert.deepEqual(orden, ["a1", "a2", "b1", "c1"]);
});

test("una base de Prisma se respalda y no se pisa", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "cap-ps-old-"));
    try {
        const vieja = path.join(dir, "dev.db");
        const bd = new Database(vieja);
        bd.exec(`CREATE TABLE "_prisma_migrations" (id TEXT); CREATE TABLE "Categoria" (id TEXT)`);
        bd.close();

        assert.equal(m.baseLocal.esBaseDePrisma(vieja), true);
        const respaldo = m.baseLocal.respaldarBaseDePrisma(vieja, new Date("2026-12-02T10:20:30Z"));
        assert.ok(respaldo && existsSync(respaldo));
        assert.equal(existsSync(vieja), false);
        assert.match(path.basename(respaldo!), /^dev\.db\.prisma-20261202102030\.bak$/);
        // Una base que no es de Prisma no se toca
        assert.equal(m.baseLocal.respaldarBaseDePrisma(vieja), null);
        assert.ok(readdirSync(dir).length === 1);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});