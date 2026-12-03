//backend/tests/seed.powersync.test.ts
// El seed corre sobre una base creada por PowerSync (BASE_LOCAL=powersync) y es idempotente: Prisma lee, el SDK escribe.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-seed-"));
process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
process.env.BASE_LOCAL = "powersync";
process.env.JWT_SECRET ??= "test";
process.env.CLAVES_RESPALDO_SECRET ??= "test";

let prisma: typeof import("../src/config/prisma.js").prisma;
let detener: () => Promise<void>;
let sembrar: () => Promise<void>;

before(async () => {
    const { inicializarBaseLocal } = await import("../src/db/baseLocal.js");
    ({ prisma } = await import("../src/config/prisma.js"));
    ({ detenerSincronizacion: detener } = await import("../src/sync/powersync.js"));
    ({ sembrar } = await import("../prisma/seed-powersync.js"));
    await inicializarBaseLocal();
});

after(async () => {
    await detener();
    await prisma.$disconnect();
    rmSync(carpeta, { recursive: true, force: true });
});

async function conteos() {
    return {
        personas: await prisma.persona.count(),
        usuarios: await prisma.usuario.count(),
        roles: await prisma.usuarioRol.count(),
        carreras: await prisma.carrera.count(),
        distanciasCarrera: await prisma.distanciaCarrera.count(),
        inscripciones: await prisma.inscripcion.count(),
        compras: await prisma.compra.count(),
        resultados: await prisma.resultado.count(),
        variantes: await prisma.productoVariante.count(),
        criterios: await prisma.criterioCategoria.count(),
    };
}

test("el seed completa la base y Prisma lee lo que escribió el SDK", async () => {
    await sembrar();
    const c = await conteos();
    assert.deepEqual(c, { personas: 9, usuarios: 4, roles: 6, carreras: 3, distanciasCarrera: 7, inscripciones: 5, compras: 5, resultados: 2, variantes: 15, criterios: 17 });

    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" }, include: { persona: true } });
    assert.equal(admin.estado, "Activo");
    assert.ok(admin.fechaHoraCreacion instanceof Date);
    assert.equal(admin.persona.dni, "21212121");

    const finalizada = await prisma.carrera.findUniqueOrThrow({ where: { fechaHoraCarrera: new Date("2026-10-18T08:00:00.000Z") } });
    assert.equal(finalizada.estado, "Finalizada");
});

test("correr el seed de nuevo no duplica nada", async () => {
    const antes = await conteos();
    await sembrar();
    assert.deepEqual(await conteos(), antes);
});