//backend/tests/helpers/escenarioOleada2.ts
// Recorrido de plantillas de certificado, resultados por categoría, dorsales y entrega de kits para los dos modos de la
// base local. Parte de los datos del seed de PowerSync (carrera en entrega de kits y una finalizada con resultados).
import assert from "node:assert/strict";

export async function recorrerOleada2(): Promise<void> {
    const { sembrar } = await import("../../prisma/seed-powersync.js");
    const { prisma } = await import("../../src/config/prisma.js");
    const plantillas = await import("../../src/services/plantillaCertificado.service.js");
    const resultados = await import("../../src/services/resultadoCategoria.service.js");
    const dorsales = await import("../../src/services/dorsal.service.js");
    const entregas = await import("../../src/services/entregaKit.service.js");
    const { ErrorReglaDeNegocio } = await import("../../src/errors/errorReglaDeNegocio.error.js");

    await sembrar();
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" } });

    // Plantillas de certificado
    const estilo = { colorPrimario: "#111111", colorSecundario: "#222222", colorFondo: "#ffffff", fuente: "Arial" };
    // El seed no crea plantillas: la primera que se crea queda activa
    const inicial = await plantillas.crear({ ...estilo, nombre: "Inicial" } as never);
    assert.equal(inicial.activa, true);
    const segunda = await plantillas.crear({ ...estilo, nombre: "Segunda" } as never);
    assert.equal(segunda.activa, false); // ya había una activa
    const activada = await plantillas.activar(segunda.id);
    assert.equal(activada.activa, true);
    assert.equal((await plantillas.listar()).filter((p) => p.activa).length, 1);
    await assert.rejects(() => plantillas.eliminar(segunda.id), ErrorReglaDeNegocio); // en uso
    await plantillas.eliminar(inicial.id);
    await assert.rejects(() => plantillas.eliminar(segunda.id), ErrorReglaDeNegocio); // en uso y última

    // Resultados por categoría (carrera finalizada del seed)
    const finalizada = await prisma.carrera.findFirstOrThrow({ where: { estado: "Finalizada" } });
    const primera = await resultados.generarTodas(finalizada.id);
    assert.ok(primera.categorias.length >= 3);
    const total = await prisma.resultadoCategoria.count();
    assert.ok(total > 0);
    await resultados.generarTodas(finalizada.id);
    assert.equal(await prisma.resultadoCategoria.count(), total, "generar de nuevo no duplica");

    // Dorsales
    const inventario = await dorsales.cargarInventario([
        { numero: "900", chipNumero: "A9" },
        { numero: "900", chipNumero: "AA" }, // el mismo dorsal otra vez: cambia su chip
        { numero: "901" },
    ]);
    assert.deepEqual(inventario, { creados: 2, existentes: 1 });
    const d900 = (await dorsales.listar("900"))[0]!;
    assert.equal(d900.chip?.numero, "AA");
    const d901 = (await dorsales.listar("901"))[0]!;
    assert.equal((await dorsales.vincularChip(d901.id, "A9")).chip?.numero, "A9"); // A9 quedó libre
    await assert.rejects(() => dorsales.vincularChip(d901.id, "AA"), ErrorReglaDeNegocio); // lo tiene el 900
    await assert.rejects(() => dorsales.crear({ numero: "900" }), ErrorReglaDeNegocio);
    assert.equal((await dorsales.desvincularChip(d901.id)).chip, null);

    // Entrega de kits (Maratón Villera, en etapa de entrega)
    const villera = await prisma.carrera.findFirstOrThrow({ where: { nombre: "Maratón Villera" } });
    const inscripcionDe = (dni: string) => prisma.inscripcion.findFirstOrThrow({
        where: { idCarrera: villera.id, corredor: { persona: { dni } } },
    });
    const lucas = await inscripcionDe("33333333");
    const bianca = await inscripcionDe("22222222");
    const martina = await inscripcionDe("55555555");

    const entrega = await entregas.entregarKit(lucas.id, { numero: "501", chipNumero: "B1" }, admin.id);
    assert.equal(entrega.dorsal.numero, "501");
    assert.equal(entrega.dorsal.chip?.numero, "B1");
    assert.equal((await prisma.inscripcion.findUniqueOrThrow({ where: { id: lucas.id } })).estado, "Confirmada");
    assert.ok((await prisma.registroModificacion.count({ where: { entidadId: entrega.id } })) >= 1);

    await assert.rejects(() => entregas.entregarKit(bianca.id, { numero: "501" }, admin.id), /ya fue entregado/);
    await assert.rejects(() => entregas.entregarKit(bianca.id, { numero: "502", chipNumero: "B1" }, admin.id), /ya está asociado a otro dorsal/);
    await assert.rejects(() => entregas.entregarKit(martina.id, { numero: "503" }, admin.id), /no está paga/);
    await assert.rejects(() => entregas.entregarKit(lucas.id, { numero: "504" }, admin.id), /ya tiene un kit entregado/);
    // Lo que falló no dejó dorsales ni chips a medias
    assert.equal(await prisma.dorsal.count({ where: { numero: { in: ["502", "503", "504"] } } }), 0);

    await entregas.deshacerEntrega(lucas.id, admin.id);
    assert.equal(await prisma.entregaKit.count({ where: { inscripcionId: lucas.id } }), 0);
    assert.equal((await prisma.inscripcion.findUniqueOrThrow({ where: { id: lucas.id } })).estado, "Pagada");
    assert.ok(await prisma.dorsal.findFirst({ where: { numero: "501" } }), "el dorsal se conserva");

    // Dos entregas simultáneas del mismo dorsal (ambas habilitadas): solo una se guarda
    const simultaneas = await Promise.allSettled([
        entregas.entregarKit(bianca.id, { numero: "600" }, admin.id),
        entregas.entregarKit(lucas.id, { numero: "600" }, admin.id),
    ]);
    assert.equal(simultaneas.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await prisma.entregaKit.count({ where: { dorsal: { numero: "600" } } }), 1);
    assert.equal(await prisma.dorsal.count({ where: { numero: "600" } }), 1);
}