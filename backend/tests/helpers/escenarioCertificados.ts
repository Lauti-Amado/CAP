//backend/tests/helpers/escenarioCertificados.ts
// Certificados (envío, cola sin conexión y reintento) y cambios manuales de estado (No_finalizo y No_largo)
// para los dos modos de la base local. El correo se simula reemplazando fetch: no se llama a Brevo.
import assert from "node:assert/strict";

type Respuesta = "conexion" | "caido" | "ok";

export async function recorrerCertificados(): Promise<void> {
    process.env.BREVO_API_KEY = "clave-de-prueba";
    process.env.BREVO_TEMPLATE_CERTIFICADO_ID = "7";

    const { sembrar } = await import("../../prisma/seed-powersync.js");
    const { prisma } = await import("../../src/config/prisma.js");
    const entregas = await import("../../src/services/entregaKit.service.js");
    const estado = await import("../../src/services/carreraEstado.service.js");
    const clasificacion = await import("../../src/services/clasificacion.service.js");
    const certificados = await import("../../src/services/certificados.service.js");

    await sembrar();
    const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: "admin@cap.test" } });
    const villera = await prisma.carrera.findFirstOrThrow({ where: { nombre: "Maratón Villera" } });
    const inscripcionDe = (dni: string) => prisma.inscripcion.findFirstOrThrow({
        where: { idCarrera: villera.id, corredor: { persona: { dni } } },
    });
    const bianca = await inscripcionDe("22222222"); // socia del seed en Maratón Villera
    const lucas = await inscripcionDe("33333333");

    const yaEnCurso = await prisma.carrera.findFirst({ where: { estado: "En_curso" } });
    if (yaEnCurso) await estado.finalizar(yaEnCurso.id, new Date("2026-12-12T10:30:00.000Z"));

    await entregas.entregarKit(bianca.id, { numero: "801" }, admin.id);
    await entregas.entregarKit(lucas.id, { numero: "802" }, admin.id);
    await estado.iniciar(villera.id, new Date("2027-06-22T08:00:00.000Z"));

    const clasifDe = async (inscripcionId: string) => (await prisma.clasificacion.findUniqueOrThrow({ where: { inscripcionId } })).id;
    const cBianca = await clasifDe(bianca.id);
    const cLucas = await clasifDe(lucas.id);

    // ---- Cambios manuales de estado ----
    const noFinalizo = await clasificacion.cambiarEstado(cLucas, "No_finalizo", admin.id);
    assert.equal(noFinalizo.estado, "No_finalizo");
    assert.equal((await clasificacion.cambiarEstado(cLucas, "No_largo", admin.id)).estado, "No_largo", "se puede pasar de un estado manual a otro");
    await assert.rejects(() => clasificacion.cambiarEstado(cLucas, "Finalizo", admin.id), /no se puede asignar manualmente/);
    const registros = await prisma.registroModificacion.count({ where: { entidadId: cLucas, campo: "estado" } });
    assert.equal(registros, 2, "cada cambio de estado deja su registro");

    await clasificacion.registrarResultado(cBianca, { puestoGeneral: 1, tiempoLlegada: 1_294_000 } as never, admin.id, new Date("2027-06-22T08:21:34.000Z"));
    await assert.rejects(() => clasificacion.cambiarEstado(cBianca, "No_finalizo", admin.id), /ya tiene un resultado/);
    assert.equal((await prisma.clasificacion.findUniqueOrThrow({ where: { id: cBianca } })).estado, "Finalizo");

    // ---- Antes de finalizar la carrera no se envía nada ----
    await assert.rejects(() => certificados.enviarCertificado(bianca.id), /una vez finalizada la carrera/);
    await estado.finalizar(villera.id, new Date("2027-06-22T10:00:00.000Z"));

    // ---- Candidatos: solo socios que finalizaron ----
    const candidatos = await certificados.listarCandidatos(villera.id);
    assert.deepEqual(candidatos.map((c) => c.inscripcionId), [bianca.id]);
    await assert.rejects(() => certificados.enviarCertificado(lucas.id), /solo se envían a socios/);

    // ---- Envío con el correo simulado ----
    const fetchOriginal = globalThis.fetch;
    const enviados: unknown[] = [];
    let modo: Respuesta = "conexion";
    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
        if (modo === "conexion") throw new Error("sin internet");
        if (modo === "caido") return new Response("caído", { status: 503 });
        enviados.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ messageId: "m-1" }), { status: 201 });
    }) as typeof fetch;

    try {
        // Sin conexión: queda en cola (enviado = false) y no se pierde
        const sinRed = await certificados.enviarCertificado(bianca.id);
        assert.equal(sinRed.estado, "Pendiente");
        assert.equal(await prisma.certificadoCarrera.count({ where: { inscripcionId: bianca.id, enviado: false } }), 1);
        assert.equal((await certificados.listarPendientes(villera.id)).length, 1);

        // Reintentar con el servicio caído no gasta el envío ni duplica la fila
        modo = "caido";
        assert.deepEqual(await certificados.reintentarPendientes(villera.id), { enviados: 0, pendientes: 1 });
        assert.equal(await prisma.certificadoCarrera.count({ where: { inscripcionId: bianca.id } }), 1, "una sola fila por inscripción");

        // Con conexión: se envía una vez y queda marcado
        modo = "ok";
        assert.deepEqual(await certificados.reintentarPendientes(villera.id), { enviados: 1, pendientes: 0 });
        assert.equal(enviados.length, 1);
        const cuerpo = enviados[0] as {
            to: { email: string }[];
            templateId: number;
            params: Record<string, unknown>;
            attachment: { name: string; content: string }[];
        };
        assert.equal(cuerpo.to[0].email, "corredor@cap.test");
        assert.equal(cuerpo.templateId, 7);
        assert.equal(cuerpo.params.puesto, 1);
        assert.equal(cuerpo.params.tiempo, "00:21:34");
        assert.equal(cuerpo.attachment.length, 1, "el certificado va adjunto");
        assert.match(cuerpo.attachment[0].name, /^Certificado_Maratón_Villera_.+\.pdf$/);
        assert.equal(Buffer.from(cuerpo.attachment[0].content, "base64").subarray(0, 5).toString(), "%PDF-");
        assert.equal(await prisma.certificadoCarrera.count({ where: { inscripcionId: bianca.id, enviado: true } }), 1);

        // Solo se envía una vez
        await assert.rejects(() => certificados.enviarCertificado(bianca.id), /ya fue enviado/);
        assert.equal(enviados.length, 1);
        assert.equal((await certificados.listarPendientes(villera.id)).length, 0);
    } finally {
        globalThis.fetch = fetchOriginal;
    }
}