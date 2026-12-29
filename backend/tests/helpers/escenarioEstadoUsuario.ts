//backend/tests/helpers/escenarioEstadoUsuario.ts
// Usuario Activo / Inactivo (usuarioGestion.cambiarEstado) para los dos modos de la base local.
// Un inactivo no inicia sesión (ni con contraseña ni con clave de respaldo) y no tiene claves disponibles.
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

export async function recorrerEstadoUsuario(): Promise<void> {
    const usuarios = await import("../../src/services/usuarioGestion.service.js");
    const sesion = await import("../../src/services/usuario.services.js");
    const claves = await import("../../src/services/claveRespaldo.service.js");
    const { escribir } = await import("../../src/db/transaccion.js");
    const { insertar } = await import("../../src/db/escritura.js");
    const { ErrorInactivarPropioUsuario } = await import("../../src/errors/inactivarPropioUsuario.error.js");
    const { ErrorUsuarioInactivo } = await import("../../src/errors/usuarioInactivo.error.js");
    const { ErrorNoEncontrado } = await import("../../src/errors/errorNoEncontrado.error.js");

    const passwordHash = await bcrypt.hash("Clave1234", 4);
    const { yo, clasificador, otroAdmin } = await escribir(async (e) => {
        const admin = String((await insertar(e, "RolAdministrativo", { rol: "Administrador" })).id);
        const clasif = String((await insertar(e, "RolAdministrativo", { rol: "Clasificador" })).id);
        const crear = async (dni: string, email: string, rolId: string) => {
            const persona = await insertar(e, "Persona", { dni, nombre: "N", apellido: dni, telefono: "1" });
            const usuario = String((await insertar(e, "Usuario", { email, passwordHash, personaId: String(persona.id) })).id);
            await insertar(e, "UsuarioRol", { usuarioId: usuario, rolAdministrativoId: rolId });
            return usuario;
        };
        return {
            yo: await crear("32000001", "yo@cap.test", admin),
            clasificador: await crear("32000002", "clasif@cap.test", clasif),
            otroAdmin: await crear("32000003", "admin2@cap.test", admin),
        };
    });

    const disponibles = async (id: string) =>
        (await claves.listarPorCuenta(id)).filter((c) => c.estado === "Disponible");

    await claves.garantizarClaves(8);
    const clavesViejas = await disponibles(clasificador);
    assert.equal(clavesViejas.length, 8);

    // ---- Desactivar ----
    assert.equal((await usuarios.cambiarEstado(clasificador, "Inactivo", yo)).estado, "Inactivo");
    assert.equal(await sesion.estaActivo(clasificador), false);
    assert.equal((await disponibles(clasificador)).length, 0);
    assert.ok(!(await claves.listarCuentas()).some((c) => c.id === clasificador));

    // No inicia sesión: ni con la contraseña correcta ni con una clave que tenía
    await assert.rejects(() => sesion.login({ email: "clasif@cap.test", password: "Clave1234" }), ErrorUsuarioInactivo);
    assert.equal(await sesion.login({ email: "clasif@cap.test", password: "otra" }), null);
    assert.equal(await sesion.loginContingencia({ email: "clasif@cap.test", clave: clavesViejas[0]!.clave! }), null);

    // La reposición automática antes de una carrera no le da claves
    assert.equal(await claves.garantizarClaves(2), 0);
    assert.equal((await disponibles(clasificador)).length, 0);

    // ---- Reglas ----
    await assert.rejects(() => usuarios.cambiarEstado(yo, "Inactivo", yo), ErrorInactivarPropioUsuario);
    await assert.rejects(() => usuarios.cambiarEstado("00000000-0000-0000-0000-000000000000", "Inactivo", yo), ErrorNoEncontrado);

    // ---- Reactivar ----
    assert.equal((await usuarios.cambiarEstado(clasificador, "Activo", yo)).estado, "Activo");
    const clavesNuevas = await disponibles(clasificador);
    assert.equal(clavesNuevas.length, 8);
    // Pedirlo de nuevo no genera otro juego
    await usuarios.cambiarEstado(clasificador, "Activo", yo);
    assert.equal((await disponibles(clasificador)).length, 8);

    assert.ok(await sesion.login({ email: "clasif@cap.test", password: "Clave1234" }));
    assert.equal(await sesion.loginContingencia({ email: "clasif@cap.test", clave: clavesViejas[1]!.clave! }), null);
    assert.ok(await sesion.loginContingencia({ email: "clasif@cap.test", clave: clavesNuevas[0]!.clave! }));

    // ---- Un administrador se puede desactivar y reactivar, pero nunca recibe claves ----
    await usuarios.cambiarEstado(otroAdmin, "Inactivo", yo);
    await assert.rejects(() => sesion.login({ email: "admin2@cap.test", password: "Clave1234" }), ErrorUsuarioInactivo);
    await usuarios.cambiarEstado(otroAdmin, "Activo", yo);
    assert.equal((await disponibles(otroAdmin)).length, 0);
    assert.ok(await sesion.login({ email: "admin2@cap.test", password: "Clave1234" }));

    // ---- Un inactivo que pasa a Clasificador no recibe claves hasta que lo reactivan ----
    await usuarios.cambiarEstado(otroAdmin, "Inactivo", yo);
    await usuarios.actualizarRoles(otroAdmin, ["Clasificador"], yo);
    assert.equal((await disponibles(otroAdmin)).length, 0);
    await usuarios.cambiarEstado(otroAdmin, "Activo", yo);
    assert.equal((await disponibles(otroAdmin)).length, 8);
}