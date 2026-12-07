//backend/tests/bufferEscritura.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearBuffer } from "../src/db/bufferEscritura";

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

test("guarda apenas se junta el tamaño del lote", async () => {
    const lotes: number[][] = [];
    const buffer = crearBuffer<number>(async (lote) => { lotes.push(lote); }, { tamanoLote: 3, esperaMs: 10_000 });
    [1, 2, 3, 4].forEach((n) => buffer.agregar(n));
    await buffer.vaciar();
    assert.deepEqual(lotes, [[1, 2, 3], [4]]);
});

test("guarda lo pendiente pasado el tiempo de espera", async () => {
    const lotes: number[][] = [];
    const buffer = crearBuffer<number>(async (lote) => { lotes.push(lote); }, { tamanoLote: 100, esperaMs: 10 });
    buffer.agregar(1);
    buffer.agregar(2);
    assert.equal(buffer.pendientes(), 2);
    await esperar(60);
    assert.deepEqual(lotes, [[1, 2]]);
    assert.equal(buffer.pendientes(), 0);
});

test("vaciar sin pendientes no guarda nada", async () => {
    let llamadas = 0;
    const buffer = crearBuffer<number>(async () => { llamadas++; });
    await buffer.vaciar();
    assert.equal(llamadas, 0);
});

test("los lotes se guardan de a uno y en orden", async () => {
    const orden: string[] = [];
    const buffer = crearBuffer<number>(async (lote) => {
        orden.push(`inicio ${lote[0]}`);
        await esperar(15);
        orden.push(`fin ${lote[0]}`);
    }, { tamanoLote: 1, esperaMs: 10_000 });
    buffer.agregar(1);
    buffer.agregar(2);
    await buffer.vaciar();
    assert.deepEqual(orden, ["inicio 1", "fin 1", "inicio 2", "fin 2"]);
});

test("si guardar falla, conserva los pendientes y reintenta", async () => {
    let intentos = 0;
    const guardados: number[][] = [];
    const errores: number[] = [];
    const buffer = crearBuffer<number>(async (lote) => {
        intentos++;
        if (intentos === 1) throw new Error("base ocupada");
        guardados.push(lote);
    }, { tamanoLote: 100, esperaMs: 10, alFallar: (_e, n) => errores.push(n) });

    buffer.agregar(1);
    buffer.agregar(2);
    await buffer.vaciar();
    assert.deepEqual(errores, [2]);
    assert.equal(buffer.pendientes(), 2);

    await esperar(60);
    assert.deepEqual(guardados, [[1, 2]]);
    assert.equal(buffer.pendientes(), 0);
});

test("no acumula más que el máximo cuando guardar sigue fallando", async () => {
    const buffer = crearBuffer<number>(async () => { throw new Error("sin base"); }, { tamanoLote: 100, esperaMs: 10_000, maximoPendientes: 3, alFallar: () => {} });
    [1, 2, 3, 4, 5].forEach((n) => buffer.agregar(n));
    await buffer.vaciar();
    assert.equal(buffer.pendientes(), 3);
});
