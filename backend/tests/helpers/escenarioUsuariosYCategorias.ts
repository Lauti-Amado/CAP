//backend/tests/helpers/escenarioUsuariosYCategorias.ts
// Recorrido de usuarioGestion y categoria para los dos modos de la base local.
import assert from "node:assert/strict";

export async function recorrerUsuariosYCategorias(): Promise<void> {
    const usuarios = await import("../../src/services/usuarioGestion.service.js");
    const categorias = await import("../../src/services/categoria.service.js");
    const { escribir } = await import("../../src/db/transaccion.js");
    const { insertar } = await import("../../src/db/escritura.js");
    const { ErrorReglaDeNegocio } = await import("../../src/errors/errorReglaDeNegocio.error.js");
    const { ErrorQuitarPropioAdministrador } = await import("../../src/errors/quitarPropioAdministrador.error.js");
    const { ErrorNoEncontrado } = await import("../../src/errors/errorNoEncontrado.error.js");
    const claves = await import("../../src/services/claveRespaldo.service.js")

    // ---- Roles de usuario ----
    const { yo, otro } = await escribir(async (e) => {
        await insertar(e, "RolAdministrativo", { rol: "Administrador" });
        await insertar(e, "RolAdministrativo", { rol: "Clasificador" });
        const crear = async (dni: string, email: string) => {
            const persona = await insertar(e, "Persona", { dni, nombre: "N", apellido: dni, telefono: "1" });
            return String((await insertar(e, "Usuario", { email, passwordHash: "x", personaId: String(persona.id) })).id);
        };
        return { yo: await crear("31000001", "yo@cap.test"), otro: await crear("31000002", "otro@cap.test") };
    });

    // Al pasar a Clasificador recibe sus 8 claves; al pasar a Administrador se anulan
    assert.deepEqual((await usuarios.actualizarRoles(otro, ["Clasificador"], yo)).roles, ["Clasificador"]);
    assert.equal(await claves.contarClavesDisponibles(otro), 8);
    assert.deepEqual((await usuarios.actualizarRoles(otro, ["Administrador", "Clasificador"], yo)).roles.sort(), ["Administrador", "Clasificador"]);
    assert.equal(await claves.contarClavesDisponibles(otro), 0);
    assert.deepEqual((await usuarios.actualizarRoles(otro, ["Administrador"], yo)).roles, ["Administrador"]);
    assert.equal(await claves.contarClavesDisponibles(otro), 0);
    // Repetir el mismo pedido no duplica la fila (id determinístico)
    assert.deepEqual((await usuarios.actualizarRoles(otro, ["Administrador"], yo)).roles, ["Administrador"]);
    await assert.rejects(() => usuarios.actualizarRoles(yo, ["Clasificador"], yo), ErrorQuitarPropioAdministrador);

    // ---- Categorías ----
    const creada = await categorias.crear({ nombre: "Master", descripcion: "Mayores", criterios: [{ nombre: "edad", valor: "40+" }, { nombre: "edad", valor: "50+" }] });
    assert.equal(creada.nombre, "Master");
    assert.equal(creada.criterios.length, 2);
    await assert.rejects(() => categorias.crear({ nombre: "Master", descripcion: "x", criterios: [] }), ErrorReglaDeNegocio);

    // Dos pedidos simultáneos con el mismo nombre: solo uno se crea
    const simultaneas = await Promise.allSettled([
        categorias.crear({ nombre: "Unica", descripcion: "a", criterios: [] }),
        categorias.crear({ nombre: "Unica", descripcion: "b", criterios: [] }),
    ]);
    assert.equal(simultaneas.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await categorias.listar()).filter((c) => c.nombre === "Unica").length, 1);

    const actualizada = await categorias.actualizar(creada.id, { nombre: "Master A", descripcion: "Mayores", criterios: [{ nombre: "edad", valor: "45+" }] });
    assert.equal(actualizada.nombre, "Master A");
    assert.deepEqual(actualizada.criterios.map((c) => c.valor), ["45+"]);

    await categorias.eliminar(creada.id);
    await assert.rejects(() => categorias.obtenerPorId(creada.id), ErrorNoEncontrado);
}