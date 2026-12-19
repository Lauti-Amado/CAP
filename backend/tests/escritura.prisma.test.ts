//backend/tests/escritura.prisma.test.ts
// Verifica que lo que escribe el módulo de escritura (SQL crudo) lo lee Prisma con los tipos correctos y que respeta
// sus transacciones. Necesita el cliente generado: correr `npx prisma generate` antes.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { actualizar, actualizarDonde, eliminar, insertar, insertarVarias } from "../src/db/escritura";
import { ejecutorDe } from "../src/db/ejecutorPrisma";

const AHORA = new Date("2026-11-30T15:00:00.000Z");
const datos = { nombre: "Clásica", colorPrimario: "#111111", colorSecundario: "#222222", colorFondo: "#ffffff", fuente: "Arial" };

let carpeta: string;
let prisma: PrismaClient;

before(() => {
    carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-escritura-"));
    const archivo = path.join(carpeta, "prueba.db");

    const bd = new Database(archivo);
    const dir = path.resolve(__dirname, "..", "prisma", "migrations");
    for (const nombre of readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort()) {
        bd.exec(readFileSync(path.join(dir, nombre, "migration.sql"), "utf8"));
    }
    bd.close();

    prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${archivo}` }) });
});

after(async () => {
    await prisma.$disconnect();
    rmSync(carpeta, { recursive: true, force: true });
});

test("Prisma lee con los tipos correctos lo que escribió el módulo", async () => {
    const { id } = await insertar(ejecutorDe(prisma), "PlantillaCertificado", datos, { ahora: AHORA });
    const plantilla = await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id: String(id) } });
    assert.equal(plantilla.activa, false);
    assert.equal(plantilla.esquinasRedondeadas, true);
    assert.ok(plantilla.fechaHoraCreacion instanceof Date);
    assert.equal(plantilla.fechaHoraCreacion.getTime(), AHORA.getTime());
});

test("la plantilla guarda bloques y texto de marca de agua, con sus valores por defecto", async () => {
    const { id } = await insertar(ejecutorDe(prisma), "PlantillaCertificado", { ...datos, nombre: "Con defaults" });
    const porDefecto = await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id: String(id) } });
    assert.equal(porDefecto.textoMarcaDeAgua, "CAP");
    assert.equal(porDefecto.bloques, "[]");

    const bloques = JSON.stringify([{ id: "a", tipo: "texto", texto: "CAP", fuente: "Arial", tamano: "mediano", negrita: true, cursiva: false, color: "primario" }]);
    await actualizar(ejecutorDe(prisma), "PlantillaCertificado", String(id), { textoMarcaDeAgua: "CAVP", bloques });
    const editada = await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id: String(id) } });
    assert.equal(editada.textoMarcaDeAgua, "CAVP");
    assert.equal(editada.bloques, bloques);
});

test("los filtros de fecha de Prisma ven las filas escritas por el módulo", async () => {
    await insertar(ejecutorDe(prisma), "PlantillaCertificado", { ...datos, nombre: "Filtro" }, { ahora: new Date("2030-01-01T00:00:00.000Z") });
    const futuras = await prisma.plantillaCertificado.findMany({ where: { fechaHoraCreacion: { gt: new Date("2029-12-31T23:59:59.000Z") } } });
    assert.equal(futuras.length, 1);
    assert.equal(futuras[0]!.nombre, "Filtro");
});

test("actualizar, actualizarDonde y eliminar confirman con RETURNING", async () => {
    const ejecutor = ejecutorDe(prisma);
    const { id } = await insertar(ejecutor, "PlantillaCertificado", { ...datos, nombre: "Para cambiar" });
    assert.equal(await actualizar(ejecutor, "PlantillaCertificado", String(id), { activa: true }), true);
    assert.equal((await prisma.plantillaCertificado.findUniqueOrThrow({ where: { id: String(id) } })).activa, true);

    const cambiadas = await actualizarDonde(ejecutor, "PlantillaCertificado", { id: String(id), activa: true }, { activa: false });
    assert.deepEqual(cambiadas, [String(id)]);

    assert.equal(await eliminar(ejecutor, "PlantillaCertificado", String(id)), true);
    assert.equal(await prisma.plantillaCertificado.findUnique({ where: { id: String(id) } }), null);
});

test("dentro de $transaction, el módulo escribe en la misma transacción de Prisma", async () => {
    const antes = await prisma.plantillaCertificado.count();
    await assert.rejects(() =>
        prisma.$transaction(async (tx) => {
            await insertar(ejecutorDe(tx), "PlantillaCertificado", { ...datos, nombre: "Se revierte" });
            throw new Error("falla después de escribir");
        }),
    /falla después de escribir/);
    assert.equal(await prisma.plantillaCertificado.count(), antes);

    await prisma.$transaction(async (tx) => {
        await insertar(ejecutorDe(tx), "PlantillaCertificado", { ...datos, nombre: "Se confirma" });
    });
    assert.equal(await prisma.plantillaCertificado.count(), antes + 1);
});

test("insertarVarias escribe todas las lecturas huérfanas", async () => {
    // LecturaHuerfana tiene FK a LectorRFID: el lector se crea con Prisma
    const lector = await prisma.lectorRFID.create({ data: { codigo: 1, fechaHora: AHORA } });
    const filas = [1, 2, 3].map((n) => ({ codigoEpc: `EPC${n}`, fechaHoraLectura: AHORA, intensidad: n, lectorRFIDId: lector.id }));
    await insertarVarias(ejecutorDe(prisma), "LecturaHuerfana", filas);
    assert.equal(await prisma.lecturaHuerfana.count({ where: { codigoEpc: { startsWith: "EPC" } } }), 3);
});