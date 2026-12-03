//backend/tests/escritura.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { actualizar, actualizarDonde, actualizarVarias, completarFila, esViolacionDeUnicidad, eliminar, eliminarDonde, eliminarVarias, fechaComoTexto, insertar, insertarVarias, type Ejecutor } from "../src/db/escritura";
import { TABLAS } from "../src/db/tablas";

const RAIZ = path.resolve(__dirname, "..");

// Base en memoria con las migraciones reales de Prisma, sin llaves foráneas activas (no hace falta armar los padres)
function baseConMigraciones() {
    const bd = new Database(":memory:");
    const dir = path.join(RAIZ, "prisma", "migrations");
    for (const carpeta of readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort()) {
        bd.exec(readFileSync(path.join(dir, carpeta, "migration.sql"), "utf8"));
    }
    bd.pragma("foreign_keys = OFF"); // las migraciones lo reactivan al terminar
    const ejecutor: Ejecutor = {
        ejecutar: async (sql, params) => bd.prepare(sql).run(...(params as never[])).changes,
        consultar: async <T>(sql: string, params: unknown[]) => bd.prepare(sql).all(...(params as never[])) as T[],
    };
    return { bd, ejecutor };
}

const AHORA = new Date("2026-11-30T15:00:00.000Z");
const datosPlantilla = { nombre: "Clásica", colorPrimario: "#111111", colorSecundario: "#222222", colorFondo: "#ffffff", fuente: "Arial" };

test("las fechas se guardan con el mismo formato que Prisma", () => {
    assert.equal(fechaComoTexto(AHORA), "2026-11-30T15:00:00.000+00:00");
});

test("completarFila agrega id, fechas y defaults, y respeta lo que envía el service", () => {
    const fila = completarFila("PlantillaCertificado", { ...datosPlantilla, sombras: false }, { ahora: AHORA });
    assert.match(String(fila.id), /^[0-9a-f-]{36}$/);
    assert.equal(fila.fechaHoraCreacion, "2026-11-30T15:00:00.000+00:00");
    assert.equal(fila.fechaHoraModificacion, "2026-11-30T15:00:00.000+00:00");
    assert.equal(fila.activa, 0);
    assert.equal(fila.esquinasRedondeadas, 1);
    assert.equal(fila.sombras, 0); // lo enviado pisa el default
    assert.equal(fila.marcaDeAgua, 0);
});

test("completarFila usa el id recibido y ignora los undefined", () => {
    const fila = completarFila("LecturaHuerfana", { codigoEpc: "A", intensidad: undefined }, { id: "fijo" });
    assert.equal(fila.id, "fijo");
    assert.equal("intensidad" in fila, false);
});

test("insertar y leer: los tipos quedan como los espera Prisma", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const fila = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla, { ahora: AHORA });
    const leida = bd.prepare(`SELECT * FROM "PlantillaCertificado" WHERE id = ?`).get(fila.id) as Record<string, unknown>;
    assert.equal(leida.nombre, "Clásica");
    assert.equal(leida.activa, 0);
    assert.equal(leida.fechaHoraCreacion, "2026-11-30T15:00:00.000+00:00");
});

test("insertarVarias guarda todas las filas en orden y devuelve sus ids", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const lecturas = Array.from({ length: 5 }, (_, i) => ({
        codigoEpc: `EPC${i}`, fechaHoraLectura: AHORA, intensidad: i, lectorRFIDId: "lector-1",
    }));
    const guardadas = await insertarVarias(ejecutor, "LecturaHuerfana", lecturas);
    assert.equal(guardadas.length, 5);
    assert.equal(new Set(guardadas.map((f) => f.id)).size, 5);
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM "LecturaHuerfana"`).get() as { n: number }).n, 5);
});

test("insertarVarias parte los lotes grandes por el límite de parámetros", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const filas = Array.from({ length: 700 }, (_, i) => ({ codigoEpc: `E${i}`, fechaHoraLectura: AHORA, intensidad: 1, lectorRFIDId: "l" }));
    await insertarVarias(ejecutor, "LecturaHuerfana", filas);
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM "LecturaHuerfana"`).get() as { n: number }).n, 700);
});

test("actualizar confirma la fila afectada y completa fechaHoraModificacion", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const { id } = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla, { ahora: AHORA });
    const despues = new Date("2026-12-01T10:00:00.000Z");

    assert.equal(await actualizar(ejecutor, "PlantillaCertificado", String(id), { activa: true, nombre: "Nueva" }, { ahora: despues }), true);
    const fila = bd.prepare(`SELECT * FROM "PlantillaCertificado" WHERE id = ?`).get(id) as Record<string, unknown>;
    assert.equal(fila.activa, 1);
    assert.equal(fila.nombre, "Nueva");
    assert.equal(fila.fechaHoraModificacion, "2026-12-01T10:00:00.000+00:00");
    assert.equal(fila.fechaHoraCreacion, "2026-11-30T15:00:00.000+00:00");

    assert.equal(await actualizar(ejecutor, "PlantillaCertificado", "no-existe", { activa: true }), false);
});

test("actualizarDonde devuelve solo las filas que cambió", async () => {
    const { ejecutor } = baseConMigraciones();
    const a = await insertar(ejecutor, "PlantillaCertificado", { ...datosPlantilla, activa: true });
    const b = await insertar(ejecutor, "PlantillaCertificado", { ...datosPlantilla, activa: true });
    await insertar(ejecutor, "PlantillaCertificado", datosPlantilla);

    const cambiadas = await actualizarDonde(ejecutor, "PlantillaCertificado", { activa: true }, { activa: false });
    assert.deepEqual(new Set(cambiadas), new Set([a.id, b.id]));
    assert.deepEqual(await actualizarDonde(ejecutor, "PlantillaCertificado", { activa: true }, { activa: false }), []);
});

test("eliminar informa si borró la fila", async () => {
    const { ejecutor } = baseConMigraciones();
    const { id } = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla);
    assert.equal(await eliminar(ejecutor, "PlantillaCertificado", String(id)), true);
    assert.equal(await eliminar(ejecutor, "PlantillaCertificado", String(id)), false);
    assert.deepEqual(await eliminarDonde(ejecutor, "PlantillaCertificado", { nombre: "x" }), []);
});

test("rechaza tablas y columnas que no están definidas", async () => {
    const { ejecutor } = baseConMigraciones();
    await assert.rejects(() => insertar(ejecutor, "Inexistente" as never, {}), /Tabla sin definir/);
    await assert.rejects(() => actualizarDonde(ejecutor, "PlantillaCertificado", { 'id" OR 1=1 --': "x" }, { activa: true }), /Nombre de columna inválido/);
    await assert.rejects(() => actualizarDonde(ejecutor, "PlantillaCertificado", {}, { activa: true }), /al menos una condición/);
});

// Evita que tablas.ts quede desactualizado cuando cambia un @default o @updatedAt
test("tablas.ts coincide con schema.prisma", () => {
    const schema = readFileSync(path.join(RAIZ, "prisma", "schema.prisma"), "utf8");
    for (const [tabla, definicion] of Object.entries(TABLAS)) {
        const cuerpo = new RegExp(`\\nmodel ${tabla} \\{([\\s\\S]*?)\\n\\}`).exec(schema)?.[1];
        assert.ok(cuerpo, `El modelo ${tabla} no existe en schema.prisma`);

        const ahora = new Set<string>();
        const actualizadas = new Set<string>();
        const valores: Record<string, string | number | boolean> = {};
        for (const linea of cuerpo.split("\n").map((l) => l.trim())) {
            if (!linea || linea.startsWith("//") || linea.startsWith("@@")) continue;
            const nombre = linea.split(/\s+/)[0]!;
            if (linea.includes("@updatedAt")) { actualizadas.add(nombre); ahora.add(nombre); }
            const porDefecto = /@default\((.*?)\)(?:\s|$)/.exec(linea)?.[1];
            if (porDefecto === undefined || porDefecto === "uuid()") continue;
            if (porDefecto === "now()") ahora.add(nombre);
            else if (porDefecto === "true" || porDefecto === "false") valores[nombre] = porDefecto === "true";
            else if (/^-?\d+(\.\d+)?$/.test(porDefecto)) valores[nombre] = Number(porDefecto);
            else valores[nombre] = porDefecto.replace(/^"|"$/g, "");
        }
        assert.deepEqual([...ahora].sort(), [...definicion.ahora].sort(), `${tabla}: columnas con fecha automática`);
        assert.deepEqual([...actualizadas].sort(), [...definicion.actualizadas].sort(), `${tabla}: columnas @updatedAt`);
        assert.deepEqual(valores, definicion.valores, `${tabla}: defaults de negocio`);
    }
});

test("eliminarVarias borra solo los ids pedidos y los devuelve", async () => {
    const { ejecutor } = baseConMigraciones();
    const a = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla);
    const b = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla);
    const c = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla);
    const borrados = await eliminarVarias(ejecutor, "PlantillaCertificado", [String(a.id), String(b.id), "no-existe"]);
    assert.deepEqual(new Set(borrados), new Set([a.id, b.id]));
    assert.deepEqual(await eliminarVarias(ejecutor, "PlantillaCertificado", []), []);
    assert.deepEqual(await eliminarVarias(ejecutor, "PlantillaCertificado", [String(c.id)]), [c.id]);
});

test("consumir una clave: el segundo intento no cambia ninguna fila", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const clave = await insertar(ejecutor, "ClaveRespaldo", { usuarioId: "u1", claveCifrada: "cifrada", claveHash: "hash" });
    assert.equal(clave.estado, "Disponible");

    const consumir = () => actualizarDonde(ejecutor, "ClaveRespaldo", { id: String(clave.id), estado: "Disponible" }, { estado: "Utilizada", fechaHoraUso: AHORA });
    assert.equal((await consumir()).length, 1);
    assert.equal((await consumir()).length, 0);

    const fila = bd.prepare(`SELECT estado, fechaHoraUso FROM "ClaveRespaldo" WHERE id = ?`).get(clave.id) as Record<string, unknown>;
    assert.equal(fila.estado, "Utilizada");
    assert.equal(fila.fechaHoraUso, "2026-11-30T15:00:00.000+00:00");
});

test("reemplazar claves: invalida solo las disponibles de la cuenta", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    await insertarVarias(ejecutor, "ClaveRespaldo", [
        { usuarioId: "u1", claveCifrada: "a", claveHash: "h1" },
        { usuarioId: "u1", claveCifrada: "b", claveHash: "h2", estado: "Utilizada" },
        { usuarioId: "u2", claveCifrada: "c", claveHash: "h3" },
    ]);
    const cambiadas = await actualizarDonde(ejecutor, "ClaveRespaldo", { usuarioId: "u1", estado: "Disponible" }, { estado: "Invalidada" });
    assert.equal(cambiadas.length, 1);
    const estados = bd.prepare(`SELECT claveHash, estado FROM "ClaveRespaldo" ORDER BY claveHash`).all();
    assert.deepEqual(estados, [
        { claveHash: "h1", estado: "Invalidada" },
        { claveHash: "h2", estado: "Utilizada" },
        { claveHash: "h3", estado: "Disponible" },
    ]);
});

test("actualizarVarias cambia solo los ids pedidos y completa fechaHoraModificacion", async () => {
    const { bd, ejecutor } = baseConMigraciones();
    const a = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla, { ahora: AHORA });
    const b = await insertar(ejecutor, "PlantillaCertificado", datosPlantilla, { ahora: AHORA });
    const despues = new Date("2026-12-02T10:00:00.000Z");

    const cambiados = await actualizarVarias(ejecutor, "PlantillaCertificado", [String(a.id), "no-existe"], { activa: true }, { ahora: despues });
    assert.deepEqual(cambiados, [a.id]);
    assert.deepEqual(await actualizarVarias(ejecutor, "PlantillaCertificado", [], { activa: true }), []);

    const filas = bd.prepare(`SELECT id, activa, fechaHoraModificacion FROM "PlantillaCertificado" ORDER BY activa DESC`).all() as Record<string, unknown>[];
    assert.equal(filas[0]!.id, a.id);
    assert.equal(filas[0]!.fechaHoraModificacion, "2026-12-02T10:00:00.000+00:00");
    assert.equal(filas[1]!.id, b.id);
    assert.equal(filas[1]!.activa, 0);
});

test("esViolacionDeUnicidad reconoce el error de una fila duplicada", async () => {
    const { ejecutor } = baseConMigraciones();
    await insertar(ejecutor, "ClaveRespaldo", { usuarioId: "u1", claveCifrada: "a", claveHash: "repetido" });
    let error: unknown;
    try {
        await insertar(ejecutor, "ClaveRespaldo", { usuarioId: "u1", claveCifrada: "b", claveHash: "repetido" });
    } catch (e) {
        error = e;
    }
    assert.equal(esViolacionDeUnicidad(error), true);
    assert.equal(esViolacionDeUnicidad(new Error("otra cosa")), false);
});
