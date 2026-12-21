// backend/tests/seed.powersync.test.ts
// El seed unificado corre sobre una base creada por PowerSync (BASE_LOCAL=powersync), cubre todos
// los estados del dominio usando los services del proyecto y es 100% idempotente.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const carpeta = mkdtempSync(path.join(os.tmpdir(), "cap-seed-"));
process.env.DATABASE_URL = `file:${path.join(carpeta, "local.db")}`;
process.env.BASE_LOCAL = "powersync";
process.env.JWT_SECRET ??= "test";
process.env.CLAVES_RESPALDO_SECRET ??= "00".repeat(32);
process.env.BACKUP_DIR = path.join(carpeta, "backups");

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
        corredores: await prisma.corredor.count(),
        usuarios: await prisma.usuario.count(),
        roles: await prisma.usuarioRol.count(),
        afiliaciones: await prisma.afiliacion.count(),
        aptosMedicos: await prisma.aptoMedico.count(),
        carreras: await prisma.carrera.count(),
        ejecuciones: await prisma.ejecucionCarrera.count(),
        distanciasCarrera: await prisma.distanciaCarrera.count(),
        inscripciones: await prisma.inscripcion.count(),
        compras: await prisma.compra.count(),
        comprobantes: await prisma.comprobante.count(),
        entregasKit: await prisma.entregaKit.count(),
        dorsales: await prisma.dorsal.count(),
        chips: await prisma.chip.count(),
        lectoresRfid: await prisma.lectorRFID.count(),
        lecturasRfid: await prisma.lecturaRFID.count(),
        lecturasHuerfanas: await prisma.lecturaHuerfana.count(),
        clasificaciones: await prisma.clasificacion.count(),
        resultados: await prisma.resultado.count(),
        resultadosCategoria: await prisma.resultadoCategoria.count(),
        certificados: await prisma.certificadoCarrera.count(),
        plantillas: await prisma.plantillaCertificado.count(),
        variantes: await prisma.productoVariante.count(),
        categorias: await prisma.categoria.count(),
        criterios: await prisma.criterioCategoria.count(),
        registrosModificacion: await prisma.registroModificacion.count(),
    };
}

test("el seed completa todos los estados del dominio y Prisma lee lo que escribió el SDK", async () => {
    await sembrar();
    const c = await conteos();
    // Sin carrera En_curso: así se pueden correr todos los seeds juntos sin chocar con la regla de una sola En_curso
    assert.ok(c.carreras === 6, `se esperaban 6 carreras (una por estado, salvo En_curso), hay ${c.carreras}`);
    assert.ok(c.resultados >= 35, `se esperaban >= 35 resultados, hay ${c.resultados}`);
    assert.ok(c.resultadosCategoria > 0, "debe generar resultados por categoría en la carrera finalizada");
    assert.ok(c.lecturasRfid > 0, "debe registrar lecturas RFID de chips");
    assert.ok(c.lecturasHuerfanas === 2, "debe registrar lecturas RFID huérfanas");

    // Todos los estados de Carrera representados, salvo En_curso
    const estadosCarrera = new Set((await prisma.carrera.findMany({ select: { estado: true } })).map((x) => x.estado));
    assert.deepEqual(
        estadosCarrera,
        new Set(["Creada", "Publicada", "Activa", "Entrega_kits", "Finalizada", "Cancelada"])
    );

    // Todos los estados de Inscripcion representados
    const estadosInscripcion = new Set(
        (await prisma.inscripcion.findMany({ select: { estado: true } })).map((x) => x.estado)
    );
    assert.deepEqual(estadosInscripcion, new Set(["En_proceso", "Pagada", "Anulada", "Confirmada"]));

    // Todos los estados de Compra representados
    const estadosCompra = new Set((await prisma.compra.findMany({ select: { estado: true } })).map((x) => x.estado));
    assert.deepEqual(estadosCompra, new Set(["En_proceso", "Pagada", "Expirada", "Anulada", "Reembolsada"]));

    // Todos los estados de Clasificacion representados, salvo Pendiente (solo existía en la carrera En_curso)
    const estadosClasificacion = new Set(
        (await prisma.clasificacion.findMany({ select: { estado: true } })).map((x) => x.estado)
    );
    assert.deepEqual(
        estadosClasificacion,
        new Set(["Finalizo", "No_finalizo", "No_largo", "Descalificado"])
    );

    // Todos los estados de Resultado representados (los puestos manuales sin tiempo solo existían en la carrera En_curso)
    const resultados = await prisma.resultado.findMany({ select: { estado: true, tiempoLlegada: true } });
    assert.deepEqual(new Set(resultados.map((r) => r.estado)), new Set(["Oficial", "En_revision"]));
    assert.ok(resultados.some((r) => r.tiempoLlegada !== null), "debe haber resultados con tiempo");

    // Todos los estados de Usuario y credenciales clave preservadas
    const estadosUsuario = new Set((await prisma.usuario.findMany({ select: { estado: true } })).map((u) => u.estado));
    assert.deepEqual(estadosUsuario, new Set(["Activo", "Inactivo"]));

    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" }, include: { persona: true } });
    assert.equal(admin.estado, "Activo");
    assert.ok(admin.fechaHoraCreacion instanceof Date);
    assert.equal(admin.persona.dni, "21212121");

    const finalizada = await prisma.carrera.findUniqueOrThrow({
        where: { fechaHoraCarrera: new Date("2026-10-18T08:00:00.000Z") },
    });
    assert.equal(finalizada.estado, "Finalizada");
});

test("correr el seed de nuevo no duplica nada (idempotente)", async () => {
    const antes = await conteos();
    await sembrar();
    assert.deepEqual(await conteos(), antes);
});
