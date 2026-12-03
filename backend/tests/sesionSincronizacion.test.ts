//backend/tests/sesionSincronizacion.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { iniciarSincronizacionSegura } from "../src/sync/sesionSincronizacion";

const usuario = { id: "u1", roles: ["Administrador"] as const };

test("pasa el id y los roles a la sincronización", async () => {
    let recibido: unknown = null;
    await iniciarSincronizacionSegura(usuario, async (u) => { recibido = u; });
    assert.deepEqual(recibido, { id: "u1", roles: ["Administrador"] });
});

test("si la sincronización falla, el login no se ve afectado", async () => {
    const original = console.error;
    console.error = () => {};
    try {
        await iniciarSincronizacionSegura(usuario, async () => { throw new Error("sin internet"); });
        await iniciarSincronizacionSegura(usuario, () => { throw new Error("falla síncrona"); });
    } finally {
        console.error = original;
    }
});

test("sin BASE_LOCAL=powersync la sincronización no se habilita", async () => {
    const previo = process.env.BASE_LOCAL;
    delete process.env.BASE_LOCAL;
    try {
        const { sincronizacionHabilitada } = await import("../src/sync/powersync.js");
        assert.equal(sincronizacionHabilitada(), false);
    } finally {
        if (previo !== undefined) process.env.BASE_LOCAL = previo;
    }
});