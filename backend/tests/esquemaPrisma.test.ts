//backend/tests/esquemaPrisma.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { columnasDesdeSchema, renderizarColumnas } from "../src/sync/esquemaPrisma";
import { COLUMNAS_POWERSYNC } from "../src/sync/columnasPowerSync.generated";

const RAIZ = path.resolve(__dirname, "..");
const schema = readFileSync(path.join(RAIZ, "prisma", "schema.prisma"), "utf8");

test("convierte tipos de Prisma a columnas de PowerSync y omite id y relaciones", () => {
    const tablas = columnasDesdeSchema(`
        enum Estado { A B }
        model Cosa {
            id        String   @id @default(uuid())
            nombre    String
            estado    Estado   @default(A)
            cantidad  Int?
            precio    Float
            activa    Boolean  @default(false)
            creada    DateTime @default(now())
            otraId    String
            otra      Otra     @relation(fields: [otraId], references: [id])
            // comentario: String
            @@unique([nombre, otraId])
        }
        model Otra {
            id     String @id
            cosas  Cosa[]
        }
    `.replace(/^ {8}/gm, ""));
    assert.deepEqual(tablas, {
        Cosa: { nombre: "text", estado: "text", cantidad: "integer", precio: "real", activa: "integer", creada: "text", otraId: "text" },
        Otra: {},
    });
});

test("rechaza tipos que SQLite no soporta y modelos sin id", () => {
    assert.throws(() => columnasDesdeSchema(`model X {\n id String @id\n datos Bytes\n}`), /tipo no soportado/);
    assert.throws(() => columnasDesdeSchema(`model X {\n id String @id\n tags String[]\n}`), /listas/);
    assert.throws(() => columnasDesdeSchema(`model X {\n nombre String\n}`), /no tiene columna id/);
});

test("columnasPowerSync.generated.ts está al día con schema.prisma", () => {
    const actual = readFileSync(path.join(RAIZ, "src", "sync", "columnasPowerSync.generated.ts"), "utf8");
    assert.equal(actual.replace(/\r\n/g, "\n"), renderizarColumnas(columnasDesdeSchema(schema)),
        "Corré `npm run sync:generar-esquema` y commiteá el resultado");
});

test("las columnas generadas coinciden con las que crean las migraciones de Prisma", () => {
    const bd = new Database(":memory:");
    const dir = path.join(RAIZ, "prisma", "migrations");
    for (const nombre of readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort()) {
        bd.exec(readFileSync(path.join(dir, nombre, "migration.sql"), "utf8"));
    }
    const tipo = (declarado: string) => (/INT|BOOL/i.test(declarado) ? "integer" : /REAL|FLOAT|DOUBLE/i.test(declarado) ? "real" : "text");

    for (const [tabla, columnas] of Object.entries(COLUMNAS_POWERSYNC)) {
        const reales = bd.prepare(`PRAGMA table_info("${tabla}")`).all() as { name: string; type: string }[];
        assert.ok(reales.length > 0, `La tabla ${tabla} no existe en las migraciones`);
        const esperadas = Object.fromEntries(reales.filter((c) => c.name !== "id").map((c) => [c.name, tipo(c.type)]));
        assert.deepEqual(columnas, esperadas, `Las columnas de ${tabla} no coinciden con la base real`);
    }
    const tablasReales = (bd.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite_%'`).all() as { name: string }[]).map((t) => t.name);
    assert.deepEqual(Object.keys(COLUMNAS_POWERSYNC).sort(), tablasReales.sort());
});