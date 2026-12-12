//backend/tests/helpers/escenarioCarrera.ts
// Una carrera de punta a punta para los dos modos de la base local: entrega de kits, inicio, clasificación,
// resultados, descalificación y cierre (oleadas 2 y 3: entregaKit, carreraEstado y clasificacion).
import assert from "node:assert/strict";

export async function recorrerCarrera(): Promise<void> {
    const { sembrar } = await import("../../prisma/seed-powersync.js");
    const { prisma } = await import("../../src/config/prisma.js");
    const entregas = await import("../../src/services/entregaKit.service.js");
    const estado = await import("../../src/services/carreraEstado.service.js");
    const clasificacion = await import("../../src/services/clasificacion.service.js");

    await sembrar();
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" } });
    const villera = await prisma.carrera.findFirstOrThrow({ where: { nombre: "Maratón Villera" } });
    const inscripcionDe = (dni: string) => prisma.inscripcion.findFirstOrThrow({
        where: { idCarrera: villera.id, corredor: { persona: { dni } } },
    });
    const bianca = await inscripcionDe("22222222");
    const lucas = await inscripcionDe("33333333");

    // El seed incluye una carrera en cada EstadoCarrera (incluida una En_curso) y entregas previas en Villera.
    // Cerramos la carrera En_curso sembrada para poder iniciar Maratón Villera respetando la regla de negocio.
    const yaEnCurso = await prisma.carrera.findFirst({ where: { estado: "En_curso" } });
    if (yaEnCurso) await estado.finalizar(yaEnCurso.id, new Date("2026-12-12T10:30:00.000Z"));

    const kitsPrevios = await prisma.entregaKit.count({ where: { inscripcion: { idCarrera: villera.id } } });
    await entregas.entregarKit(bianca.id, { numero: "701" }, admin.id);
    await entregas.entregarKit(lucas.id, { numero: "702" }, admin.id);
    const totalEsperado = kitsPrevios + 2;

    // ---- Inicio: la carrera pasa a En_curso y cada corredor con kit tiene su clasificación Pendiente ----
    const inicio = new Date("2027-06-22T08:00:00.000Z");
    const iniciada = await estado.iniciar(villera.id, inicio);
    assert.equal(iniciada.estado, "En_curso");
    assert.equal(await prisma.clasificacion.count({ where: { estado: "Pendiente", inscripcion: { idCarrera: villera.id } } }), totalEsperado);
    const ejecucion = await prisma.ejecucionCarrera.findUniqueOrThrow({ where: { carreraId: villera.id } });
    assert.equal(ejecucion.fechaHoraInicio.toISOString(), inicio.toISOString());
    assert.equal(ejecucion.fechaHoraFin, null);

    // Sincronizar de nuevo no duplica (idempotente), ni siquiera en simultáneo
    const repetidas = await Promise.all([clasificacion.sincronizarPendientes(villera.id), clasificacion.sincronizarPendientes(villera.id)]);
    assert.deepEqual(repetidas, [0, 0]);
    assert.equal(await prisma.clasificacion.count({ where: { inscripcion: { idCarrera: villera.id } } }), totalEsperado);

    const lista = await clasificacion.listarPorCarrera(villera.id, { pagina: 1, limite: 50 } as never);
    assert.equal(lista.datos.length, totalEsperado);

    // ---- Resultados ----
    const clasifDe = async (inscripcionId: string) => (await prisma.clasificacion.findUniqueOrThrow({ where: { inscripcionId } })).id;
    const cBianca = await clasifDe(bianca.id);
    const cLucas = await clasifDe(lucas.id);

    const ahora = new Date("2027-06-22T08:21:34.000Z");
    const registrada = await clasificacion.registrarResultado(cBianca, { puestoGeneral: 1 } as never, admin.id, ahora);
    assert.equal(registrada.estado, "Finalizo");
    assert.equal(registrada.resultado?.puestoGeneral, 1);
    assert.equal(registrada.resultado?.tiempoLlegada, 21 * 60_000 + 34_000, "el tiempo sale de la largada");

    // Corregirlo es una modificación; el puesto no se puede repetir
    const corregida = await clasificacion.registrarResultado(cBianca, { puestoGeneral: 2, tiempoLlegada: 1_300_000 } as never, admin.id, ahora);
    assert.equal(corregida.resultado?.puestoGeneral, 2);
    assert.equal(await prisma.resultado.count({ where: { clasificacionId: cBianca } }), 1, "una sola fila por clasificación");
    await assert.rejects(() => clasificacion.registrarResultado(cLucas, { puestoGeneral: 2, tiempoLlegada: 1_400_000 } as never, admin.id, ahora), /ya fue asignado/);

    // ---- Descalificación manual ----
    const descalificado = await clasificacion.cambiarEstado(cLucas, "Descalificado", admin.id);
    assert.equal(descalificado.estado, "Descalificado");
    await assert.rejects(() => clasificacion.registrarResultado(cLucas, { puestoGeneral: 1, tiempoLlegada: 1_400_000 } as never, admin.id, ahora), /descalificado/);

    // La trazabilidad quedó en la misma transacción que cada cambio
    assert.ok((await prisma.registroModificacion.count({ where: { entidadId: cLucas, campo: "estado" } })) >= 1);
    assert.ok((await prisma.registroModificacion.count({ where: { entidadId: cBianca } })) >= 1);

    // ---- Cierre ----
    const fin = new Date("2027-06-22T10:00:00.000Z");
    const finalizada = await estado.finalizar(villera.id, fin);
    assert.equal(finalizada.estado, "Finalizada");
    const ejecucionFinal = await prisma.ejecucionCarrera.findUniqueOrThrow({ where: { carreraId: villera.id } });
    assert.equal(ejecucionFinal.fechaHoraFin?.toISOString(), fin.toISOString());
    assert.equal(ejecucionFinal.fechaHoraInicio.toISOString(), inicio.toISOString());
    assert.equal(await prisma.ejecucionCarrera.count({ where: { carreraId: villera.id } }), 1, "una sola ejecución por carrera");
}