//backend/tests/ids.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { idDeterministico, uuidV5 } from "../src/db/ids";

test("uuidV5 coincide con el vector de la RFC 4122 (www.example.com en el espacio DNS)", () => {
    assert.equal(uuidV5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8"), "2ed6657d-e927-568b-95e1-2665a8aea6a2");
});

test("la misma clave natural da siempre el mismo id", () => {
    assert.equal(idDeterministico("UsuarioRol", "u1", "r1"), idDeterministico("UsuarioRol", "u1", "r1"));
});

test("claves o tablas distintas dan ids distintos", () => {
    const base = idDeterministico("UsuarioRol", "u1", "r1");
    assert.notEqual(base, idDeterministico("UsuarioRol", "u1", "r2"));
    assert.notEqual(base, idDeterministico("UsuarioRol", "u2", "r1"));
    assert.notEqual(base, idDeterministico("Clasificacion", "u1", "r1"));
});

test("el id es un UUID versión 5 válido", () => {
    assert.match(idDeterministico("Dorsal", "101"), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("rechaza una clave natural vacía", () => {
    assert.throws(() => idDeterministico("Dorsal"), /no puede estar vacía/);
    assert.throws(() => idDeterministico("Dorsal", ""), /no puede estar vacía/);
});
