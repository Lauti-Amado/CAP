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
    const { idDeterministico } = await import("../../src/db/ids.js");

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

    // ---- Importación desde Excel: misma capa de escritura y trazabilidad que la carga manual ----
    const importar = (filas: object[]) => clasificacion.importarResultados(villera.id, { filas } as never, admin.id, ahora);

    // Corrige un resultado existente
    assert.deepEqual(await importar([{ filaNumero: 2, dni: "22222222", puesto: 1, tiempoLlegada: 1_250_000 }]), { importados: 1 });
    const resultadoBianca = await prisma.resultado.findUniqueOrThrow({ where: { clasificacionId: cBianca } });
    assert.equal(resultadoBianca.puestoGeneral, 1);
    assert.equal(resultadoBianca.tiempoLlegada, 1_250_000);
    assert.equal(await prisma.resultado.count({ where: { clasificacionId: cBianca } }), 1, "no duplica el resultado");
    assert.equal(await prisma.registroModificacion.count({
        where: { entidadId: resultadoBianca.id, accion: "Modificacion", campo: "puestoGeneral", valorAnterior: "2", valorNuevo: "1" },
    }), 1);

    // Crea el resultado de un corredor que todavía no tenía, con el id determinístico
    const pendiente = await prisma.clasificacion.findFirst({
        where: { estado: "Pendiente", inscripcion: { idCarrera: villera.id } },
        select: { id: true, inscripcion: { select: { idDistancia: true, corredor: { select: { persona: { select: { dni: true } } } } } } },
    });
    assert.ok(pendiente, "el seed deja corredores con kit y sin resultado");
    const deSuDistancia = { inscripcion: { idCarrera: villera.id, idDistancia: pendiente.inscripcion.idDistancia } };
    const total = await prisma.clasificacion.count({ where: deSuDistancia });
    const usados = new Set((await prisma.resultado.findMany({ where: { clasificacion: deSuDistancia }, select: { puestoGeneral: true } })).map((r) => r.puestoGeneral));
    const puestoLibre = Array.from({ length: total }, (_, i) => i + 1).find((p) => !usados.has(p));
    assert.ok(puestoLibre, "queda un puesto libre en su distancia");

    const dniPendiente = pendiente.inscripcion.corredor.persona.dni;
    assert.deepEqual(await importar([{ filaNumero: 2, dni: dniPendiente, puesto: puestoLibre, tiempoLlegada: 1_500_000 }]), { importados: 1 });
    const creado = await prisma.resultado.findUniqueOrThrow({ where: { clasificacionId: pendiente.id } });
    assert.equal(creado.id, idDeterministico("Resultado", pendiente.id));
    assert.equal((await prisma.clasificacion.findUniqueOrThrow({ where: { id: pendiente.id } })).estado, "Finalizo");
    assert.equal(await prisma.registroModificacion.count({ where: { entidadId: creado.id, accion: "Creacion" } }), 3);
    assert.equal(await prisma.registroModificacion.count({ where: { entidadId: pendiente.id, campo: "estado", valorNuevo: "Finalizo" } }), 1);

    // Una fila inválida (corredor descalificado) no deja escrita ninguna otra
    await assert.rejects(
        () => importar([
            { filaNumero: 2, dni: "22222222", puesto: 1, tiempoLlegada: 1_260_000 },
            { filaNumero: 3, dni: "33333333", tiempoLlegada: 1_700_000 },
        ]),
        /descalificado/,
    );
    assert.equal((await prisma.resultado.findUniqueOrThrow({ where: { clasificacionId: cBianca } })).tiempoLlegada, 1_250_000);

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