//backend/tests/plantillaCertificado.validations.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerBloques, plantillaCertificadoSchema } from "../src/validations/plantillaCertificado.validations";

const base = { nombre: "Clásica", colorPrimario: "#111111", colorSecundario: "#222222", colorFondo: "#ffffff", fuente: "Arial", esquinasRedondeadas: true, sombras: true, marcaDeAgua: false };
const texto = { id: "t1", tipo: "texto" as const, texto: "Círculo de Atletas Veteranos Platense", fuente: "Georgia, serif", tamano: "mediano" as const, negrita: true, cursiva: false, color: "primario" as const };
const firma = { id: "f1", tipo: "firma" as const, trazo: "M 10 20 L 30 40 L 50.5 60", nombre: "Ana Pérez", cargo: "Presidenta" };

test("sin bloques ni texto de marca de agua usa los valores por defecto", () => {
    const r = plantillaCertificadoSchema.parse(base);
    assert.deepEqual(r.bloques, []);
    assert.equal(r.textoMarcaDeAgua, "CAP");
});

test("acepta firmas dibujadas y textos", () => {
    assert.equal(plantillaCertificadoSchema.parse({ ...base, bloques: [firma, texto] }).bloques.length, 2);
});

test("rechaza más de 4 bloques y trazos con caracteres que no son de un path", () => {
    assert.equal(plantillaCertificadoSchema.safeParse({ ...base, bloques: [texto, texto, texto, texto, texto] }).success, false);
    assert.equal(plantillaCertificadoSchema.safeParse({ ...base, bloques: [{ ...firma, trazo: "M 0 0 <script>" }] }).success, false);
});

test("leerBloques tolera JSON roto o con forma inválida", () => {
    assert.deepEqual(leerBloques("no es json"), []);
    assert.deepEqual(leerBloques('[{"tipo":"otro"}]'), []);
    assert.equal(leerBloques(JSON.stringify([texto])).length, 1);
});