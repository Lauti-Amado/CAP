//backend/tests/detectorDuplicados.test.ts
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { crearDisparadorTrasSync, duplicadosDetectados, reiniciarDetector, revisarDuplicados, revisarDuplicadosAlArrancar } from "../src/sync/detectorDuplicados";

beforeEach(() => reiniciarDetector());

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("sin revisar todavía: 0 duplicados y sin fecha", () => {
    assert.deepEqual(duplicadosDetectados(), { dniDuplicados: 0, ultimaRevisionDuplicados: null });
});

test("revisar cuenta los DNI repetidos y guarda cuándo se revisó", async () => {
    const ahora = new Date("2027-01-02T10:00:00.000Z");
    const total = await revisarDuplicados(async () => [{ dni: "30111222", cantidad: 2 }, { dni: "28999000", cantidad: 3 }], () => ahora);
    assert.equal(total, 2);
    assert.deepEqual(duplicadosDetectados(), { dniDuplicados: 2, ultimaRevisionDuplicados: ahora.toISOString() });

    await revisarDuplicados(async () => [], () => ahora);
    assert.equal(duplicadosDetectados().dniDuplicados, 0, "al fusionarse, el aviso desaparece");
});

test("si la búsqueda falla no lanza error y conserva el último valor", async () => {
    await revisarDuplicados(async () => [{ dni: "1", cantidad: 2 }]);
    const original = console.error;
    console.error = () => {};
    try {
        assert.equal(await revisarDuplicados(async () => { throw new Error("base no lista"); }), 1);
    } finally {
        console.error = original;
    }
});

test("nunca corre dos revisiones a la vez, pero repite si llegó otro pedido mientras revisaba", async () => {
    let simultaneas = 0;
    let maxima = 0;
    let llamadas = 0;
    const buscar = async () => {
        simultaneas++;
        maxima = Math.max(maxima, simultaneas);
        llamadas++;
        await esperar(20);
        simultaneas--;
        return llamadas === 1 ? [] : [{ dni: "30111222", cantidad: 2 }];
    };
    const primera = revisarDuplicados(buscar);
    const segunda = revisarDuplicados(buscar);
    await Promise.all([primera, segunda]);
    assert.equal(maxima, 1);
    assert.equal(llamadas, 2, "la segunda revisión se hace al terminar la primera");
    assert.equal(duplicadosDetectados().dniDuplicados, 1, "queda el resultado de la última");
});

test("al arrancar con la base de Prisma no revisa nada", async () => {
    const previo = process.env.BASE_LOCAL;
    delete process.env.BASE_LOCAL;
    try {
        let llamadas = 0;
        assert.equal(await revisarDuplicadosAlArrancar(async () => { llamadas++; return []; }), 0);
        assert.equal(llamadas, 0);
    } finally {
        if (previo !== undefined) process.env.BASE_LOCAL = previo;
    }
});

test("al arrancar con la base de PowerSync revisa", async () => {
    const previo = process.env.BASE_LOCAL;
    process.env.BASE_LOCAL = "powersync";
    try {
        assert.equal(await revisarDuplicadosAlArrancar(async () => [{ dni: "30111222", cantidad: 2 }]), 1);
    } finally {
        if (previo === undefined) delete process.env.BASE_LOCAL; else process.env.BASE_LOCAL = previo;
    }
});

test("el disparador revisa cuando termina una sincronización, no antes ni dos veces por la misma", () => {
    let revisiones = 0;
    const disparar = crearDisparadorTrasSync(async () => { revisiones++; return 0; });
    const t1 = new Date("2027-01-02T10:00:00.000Z");
    const t2 = new Date("2027-01-02T10:05:00.000Z");

    assert.equal(disparar({}), false, "todavía no sincronizó");
    assert.equal(disparar({ lastSyncedAt: t1, dataFlowStatus: { downloading: true } }), false, "sigue bajando datos");
    assert.equal(disparar({ lastSyncedAt: t1, dataFlowStatus: { downloading: false } }), true);
    assert.equal(disparar({ lastSyncedAt: t1 }), false, "es la misma sincronización");
    assert.equal(disparar({ lastSyncedAt: t2 }), true, "terminó otra");
    assert.equal(revisiones, 2);
});

test("el estado de sincronización incluye la cantidad de DNI duplicados", async () => {
    const { estadoSincronizacion } = await import("../src/sync/powersync.js");
    await revisarDuplicados(async () => [{ dni: "30111222", cantidad: 2 }]);
    const estado = await estadoSincronizacion();
    assert.equal(estado.dniDuplicados, 1);
    assert.ok(estado.ultimaRevisionDuplicados);
});