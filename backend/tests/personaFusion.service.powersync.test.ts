//backend/tests/personaFusion.service.powersync.test.ts
// Fusión de Personas por DNI con BASE_LOCAL=powersync. Solo en este modo: con las tablas reales de Prisma el DNI es único
// y no puede haber duplicados (las vistas de PowerSync no hacen cumplir el unique).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("fusionar repunta el contacto de emergencia a la Persona canónica y elimina la duplicada", async () => {
    const { prisma } = await import("../src/config/prisma.js");
    const { escribir } = await import("../src/db/transaccion.js");
    const { insertar } = await import("../src/db/escritura.js");
    const fusion = await import("../src/services/personaFusion.service.js");

    const ids = await escribir(async (e) => {
        const vieja = await insertar(e, "Persona", { dni: "40000001", nombre: "Ana", apellido: "Vieja", telefono: "1" }, { ahora: new Date("2026-01-01T00:00:00Z") });
        const nueva = await insertar(e, "Persona", { dni: "40000001", nombre: "Ana", apellido: "Nueva", telefono: "2" }, { ahora: new Date("2026-06-01T00:00:00Z") });
        const corredora = await insertar(e, "Persona", { dni: "40000002", nombre: "Cora", apellido: "Corre", telefono: "3" });
        await insertar(e, "Corredor", { fechaNacimiento: new Date("2000-01-01"), sexo: "Femenino", personaId: String(corredora.id), contactoEmergenciaId: String(nueva.id) });
        const usuario = await insertar(e, "Persona", { dni: "40000003", nombre: "Adm", apellido: "In", telefono: "4" });
        const admin = await insertar(e, "Usuario", { email: "adm@cap.test", passwordHash: "x", personaId: String(usuario.id) });
        return { vieja: String(vieja.id), nueva: String(nueva.id), admin: String(admin.id) };
    });

    assert.deepEqual((await fusion.buscarDnisDuplicados()).map((d) => d.dni), ["40000001"]);

    const resultado = await fusion.fusionar("40000001", { resoluciones: {} }, ids.admin);
    assert.deepEqual(resultado, { fusionada: true });

    assert.equal(await prisma.persona.count({ where: { dni: "40000001" } }), 1);
    const contacto = await prisma.corredor.findFirstOrThrow({ select: { contactoEmergenciaId: true } });
    assert.equal(contacto.contactoEmergenciaId, ids.vieja, "gana la más antigua");
    assert.deepEqual(await fusion.buscarDnisDuplicados(), []);
});