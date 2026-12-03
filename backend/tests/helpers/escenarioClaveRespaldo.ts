//backend/tests/helpers/escenarioClaveRespaldo.ts
// Mismo recorrido del service de claves de respaldo para los dos modos de la base local (prisma y powersync).
// Se importa después de fijar DATABASE_URL y BASE_LOCAL, porque el cliente de Prisma toma la URL al cargarse.
import assert from "node:assert/strict";

export async function recorrerClavesDeRespaldo(): Promise<void> {
    const servicio = await import("../../src/services/claveRespaldo.service.js");
    const { escribir } = await import("../../src/db/transaccion.js");
    const { insertar } = await import("../../src/db/escritura.js");
    const { ErrorReglaDeNegocio } = await import("../../src/errors/errorReglaDeNegocio.error.js");

    const cuenta = async (dni: string, email: string, roles: string[]) => {
        return escribir(async (e) => {
            const persona = await insertar(e, "Persona", { dni, nombre: "Test", apellido: dni, telefono: "1" });
            const usuario = await insertar(e, "Usuario", { email, passwordHash: "x", personaId: String(persona.id) });
            for (const rol of roles) {
                const fila = await insertar(e, "RolAdministrativo", { rol });
                await insertar(e, "UsuarioRol", { usuarioId: String(usuario.id), rolAdministrativoId: String(fila.id) });
            }
            return String(usuario.id);
        });
    };

    const clasificador = await cuenta("30000001", "clasif@cap.test", ["Clasificador"]);
    const otro = await cuenta("30000002", "otro@cap.test", ["Clasificador"]);
    const admin = await cuenta("30000003", "admin@cap.test", ["Administrador"]);

    // Repone las claves de las cuentas elegibles (no la del administrador)
    assert.equal(await servicio.garantizarClaves(8), 16);
    assert.equal(await servicio.garantizarClaves(8), 0);

    const claves = await servicio.listarPorCuenta(clasificador);
    assert.equal(claves.length, 8);
    assert.ok(claves.every((c) => c.estado === "Disponible" && typeof c.clave === "string"));

    // Consumir: una vez sí, la segunda no; dos pedidos simultáneos con la misma clave: solo uno gana
    const primera = claves[0]!.clave!;
    assert.equal(await servicio.consumir(primera, clasificador), true);
    assert.equal(await servicio.consumir(primera, clasificador), false);

    const segunda = claves[1]!.clave!;
    const simultaneos = await Promise.all([servicio.consumir(segunda, clasificador), servicio.consumir(segunda, clasificador)]);
    assert.deepEqual(simultaneos.filter(Boolean).length, 1);

    // Una clave de otra cuenta no sirve
    assert.equal(await servicio.consumir(claves[2]!.clave!, otro), false);

    const despues = await servicio.listarPorCuenta(clasificador);
    assert.equal(despues.filter((c) => c.estado === "Disponible").length, 6);
    const usadas = despues.filter((c) => c.estado === "Utilizada");
    assert.equal(usadas.length, 2);
    assert.ok(usadas.every((c) => c.usos === 1 && c.fechaHoraUso instanceof Date));

    // Reemplazar: invalida las disponibles y genera un juego nuevo; las usadas se conservan
    const nuevas = await servicio.reemplazar(clasificador);
    assert.equal(nuevas.filter((c) => c.estado === "Disponible").length, 8);
    assert.equal(nuevas.filter((c) => c.estado === "Utilizada").length, 2);
    assert.equal(await servicio.consumir(claves[3]!.clave!, clasificador), false);

    // Una cuenta que no puede usar claves no se reemplaza
    await assert.rejects(() => servicio.reemplazar(admin), ErrorReglaDeNegocio);
}