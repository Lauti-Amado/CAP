//backend/tests/helpers/escenarioInscripciones.ts
// Gestión de inscripciones presenciales (alta, modificación, anulación y apto médico) para los dos modos de la base local.
import assert from "node:assert/strict";

export async function recorrerInscripciones(): Promise<void> {
    const { sembrar } = await import("../../prisma/seed-powersync.js");
    const { prisma } = await import("../../src/config/prisma.js");
    const { escribir } = await import("../../src/db/transaccion.js");
    const { actualizar } = await import("../../src/db/escritura.js");
    const inscripciones = await import("../../src/services/inscripcionGestion.service.js");

    await sembrar();
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" } });
    const villera = await prisma.carrera.findFirstOrThrow({ where: { nombre: "Maratón Villera" } });
    const tres = await prisma.carrera.findFirstOrThrow({ where: { nombre: "Las Tres Ciudades" } });
    const remera = await prisma.productoVariante.findFirstOrThrow({ where: { nombreVariante: "Talle S", producto: { nombreProducto: "Remera Recicle Cross" } } });
    const stockDe = async () => (await prisma.productoVariante.findUniqueOrThrow({ where: { id: remera.id } })).stock;

    const persona = (dni: string, nombre: string) => ({ dni, nombre, apellido: "Prueba", telefono: "2211234567" });
    const corredor = (dni: string, nombre: string) => ({ ...persona(dni, nombre), sexo: "Masculino" as const, fechaNacimiento: new Date("1995-01-01") });
    const cincoK = { kilometraje: 5, tipoDistancia: "Competitiva" as const };

    // ---- Alta: crea persona, corredor, contacto, equipo, compra con comprobante y descuenta stock ----
    const stockInicial = await stockDe();
    const alta = await inscripciones.crear(villera.id, {
        corredor: corredor("35000001", "Uno"),
        contactoEmergencia: persona("35000002", "Contacto"),
        distancia: cincoK,
        equipo: { nombre: "Team X" },
        productos: [{ varianteId: remera.id, cantidad: 2 }],
    } as never, admin.id);
    assert.equal(alta.estado, "Pagada");
    assert.equal(await stockDe(), stockInicial - 2);
    const compra = await prisma.compra.findFirstOrThrow({ where: { detallesCompra: { some: { idDetalleProducto: remera.id } } }, include: { detallesCompra: true, comprobante: true } });
    assert.equal(compra.montoTotal, 15000 + 2 * remera.precio);
    assert.equal(compra.estado, "Pagada");
    assert.equal(compra.detallesCompra.length, 2);
    assert.ok(compra.comprobante);
    assert.equal(await prisma.persona.count({ where: { dni: { in: ["35000001", "35000002"] } } }), 2);
    assert.equal(await prisma.equipo.count({ where: { nombre: "Team X" } }), 1);

    // El mismo corredor no se inscribe dos veces
    await assert.rejects(() => inscripciones.crear(villera.id, { corredor: corredor("35000001", "Uno"), contactoEmergencia: persona("35000002", "Contacto"), distancia: cincoK, productos: [] } as never, admin.id), /ya está inscripto/);

    // Otro corredor con el mismo contacto y el mismo equipo: se reutilizan, no se duplican
    await inscripciones.crear(villera.id, { corredor: corredor("35000003", "Dos"), contactoEmergencia: persona("35000002", "Contacto"), distancia: cincoK, equipo: { nombre: "Team X" }, productos: [] } as never, admin.id);
    assert.equal(await prisma.persona.count({ where: { dni: "35000002" } }), 1);
    assert.equal(await prisma.equipo.count({ where: { nombre: "Team X" } }), 1);

    // ---- Stock: sin stock suficiente no se guarda nada; con una unidad y dos altas simultáneas, solo una entra ----
    await escribir((e) => actualizar(e, "ProductoVariante", remera.id, { stock: 1 }));
    const antes = await prisma.inscripcion.count();
    await assert.rejects(() => inscripciones.crear(villera.id, { corredor: corredor("35000004", "Tres"), contactoEmergencia: persona("35000005", "C3"), distancia: cincoK, productos: [{ varianteId: remera.id, cantidad: 2 }] } as never, admin.id), /No hay stock suficiente/);
    assert.equal(await prisma.inscripcion.count(), antes);
    assert.equal(await prisma.persona.count({ where: { dni: { in: ["35000004", "35000005"] } } }), 0, "lo que falló no dejó personas sueltas");

    const simultaneas = await Promise.allSettled([
        inscripciones.crear(villera.id, { corredor: corredor("35000006", "Cuatro"), contactoEmergencia: persona("35000007", "C4"), distancia: cincoK, productos: [{ varianteId: remera.id, cantidad: 1 }] } as never, admin.id),
        inscripciones.crear(villera.id, { corredor: corredor("35000008", "Cinco"), contactoEmergencia: persona("35000009", "C5"), distancia: cincoK, productos: [{ varianteId: remera.id, cantidad: 1 }] } as never, admin.id),
    ]);
    assert.equal(simultaneas.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await stockDe(), 0);

    // ---- Modificación: datos personales, contacto y trazabilidad ----
    const modificada = await inscripciones.modificar(alta.id, {
        corredor: { ...corredor("35000001", "Uno Modificado") },
        contactoEmergencia: persona("35000010", "Nuevo contacto"),
        distancia: { kilometraje: 5, tipoDistancia: "Participativa" },
        equipo: { nombre: "Team Y" },
    } as never, admin.id);
    assert.equal((await prisma.persona.findUniqueOrThrow({ where: { dni: "35000001" } })).nombre, "Uno Modificado");
    assert.equal(modificada.id, alta.id);
    assert.equal(await prisma.equipo.count({ where: { nombre: "Team Y" } }), 1);
    assert.ok((await prisma.registroModificacion.count({ where: { entidadId: alta.id } })) >= 1);
    const corredorModificado = await prisma.corredor.findFirstOrThrow({ where: { persona: { dni: "35000001" } }, include: { contactoEmergencia: true } });
    assert.equal(corredorModificado.contactoEmergencia.dni, "35000010");

    // ---- Anulación: repone el stock, anula la compra y la inscripción puede reactivarse ----
    await escribir((e) => actualizar(e, "ProductoVariante", remera.id, { stock: 10 }));
    await inscripciones.anular(alta.id, admin.id);
    assert.equal((await prisma.inscripcion.findUniqueOrThrow({ where: { id: alta.id } })).estado, "Anulada");
    assert.equal(await stockDe(), 12, "repone las 2 remeras de la compra");
    assert.equal((await prisma.compra.findUniqueOrThrow({ where: { id: compra.id } })).estado, "Anulada");
    await assert.rejects(() => inscripciones.anular(alta.id, admin.id), /ya está anulada/);

    const reactivada = await inscripciones.crear(villera.id, { corredor: corredor("35000001", "Uno"), contactoEmergencia: persona("35000010", "Nuevo contacto"), distancia: cincoK, productos: [] } as never, admin.id);
    assert.equal(reactivada.id, alta.id, "reutiliza la inscripción anulada");
    assert.equal(reactivada.estado, "Pagada");

    // ---- Apto médico: desde 10 km es obligatorio, sea competitiva o participativa ----
    const veintiuno = { kilometraje: 21, tipoDistancia: "Competitiva" as const };
    await assert.rejects(() => inscripciones.crear(tres.id, { corredor: corredor("35000020", "Veinte"), contactoEmergencia: persona("35000021", "C20"), distancia: veintiuno, productos: [] } as never, admin.id), /apto médico/);

    const conApto = await inscripciones.crear(tres.id, { corredor: corredor("35000020", "Veinte"), contactoEmergencia: persona("35000021", "C20"), distancia: veintiuno, aptoMedico: { fechaVencimiento: new Date("2027-12-31") }, productos: [] } as never, admin.id);
    assert.equal(await prisma.aptoMedico.count({ where: { corredor: { persona: { dni: "35000020" } } } }), 1);

    await inscripciones.cargarAptoMedico(conApto.id, { fechaVencimiento: new Date("2028-12-31") }, admin.id);
    assert.equal(await prisma.aptoMedico.count({ where: { corredor: { persona: { dni: "35000020" } } } }), 2);
    assert.ok((await prisma.registroModificacion.count({ where: { entidad: "AptoMedico" } })) >= 1);

    const diezParticipativa = { kilometraje: 10, tipoDistancia: "Participativa" as const };
    await assert.rejects(() => inscripciones.crear(tres.id, { corredor: corredor("35000022", "Veintidós"), contactoEmergencia: persona("35000023", "C22"), distancia: diezParticipativa, productos: [] } as never, admin.id), /apto médico/);

    // Con menos de 10 km es opcional: se inscribe sin apto y se le puede cargar uno igual
    await inscripciones.cargarAptoMedico(reactivada.id, { fechaVencimiento: new Date("2028-12-31") }, admin.id);
    assert.equal(await prisma.aptoMedico.count({ where: { corredor: { persona: { dni: "35000001" } } } }), 1);
}