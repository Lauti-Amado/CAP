//backend/tests/sincronizacion.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import type { AbstractPowerSyncDatabase } from "@powersync/node";
import { ConectorCap } from "../src/sync/conectorCap";
import { colorDeSincronizacion, type DatosSincronizacion } from "../src/sync/estadoSincronizacion";
import { emitirTokenSincronizacion, rolDeSincronizacion, type ConfigTokenSincronizacion } from "../src/sync/tokenSincronizacion";
import { iniciarSincronizacionDeArranque, SESION_DE_DISPOSITIVO } from "../src/sync/sesionSincronizacion";

const CONFIG: ConfigTokenSincronizacion = { secreto: "secreto-de-sync", audiencia: "https://sync.cap.test", kid: "k1", duracion: 600 };

// ---- Token ----
test("el rol de sincronización es el de mayor jerarquía y los demás no sincronizan", () => {
    assert.equal(rolDeSincronizacion(["Clasificador", "Administrador"]), "Administrador");
    assert.equal(rolDeSincronizacion(["Clasificador"]), "Clasificador");
    assert.equal(rolDeSincronizacion(["Tesorero"]), null);
    assert.equal(rolDeSincronizacion([]), null);
});

test("el token de arranque de un equipo nuevo tiene rol Dispositivo, no Administrador", () => {
    assert.equal(rolDeSincronizacion(SESION_DE_DISPOSITIVO.roles), "Dispositivo");
    const { token } = emitirTokenSincronizacion(SESION_DE_DISPOSITIVO.id, SESION_DE_DISPOSITIVO.roles, CONFIG);
    const payload = jwt.verify(token, CONFIG.secreto, { audience: CONFIG.audiencia }) as jwt.JwtPayload;
    assert.equal(payload.sub, "dispositivo");
    assert.equal(payload.rol, "Dispositivo");
});

test("la sincronización de arranque solo corre sin usuarios locales y con la sesión de dispositivo", async () => {
    const llamadas: unknown[] = [];
    const iniciar = async (s: unknown) => { llamadas.push(s); };
    assert.equal(await iniciarSincronizacionDeArranque(async () => false, iniciar), false);
    assert.equal(llamadas.length, 0);
    assert.equal(await iniciarSincronizacionDeArranque(async () => true, iniciar), true);
    assert.deepEqual(llamadas, [SESION_DE_DISPOSITIVO]);
});

test("el token lleva sub, rol, audiencia, kid y vencimiento, y se firma con el secreto de sync", () => {
    const { token, venceEn } = emitirTokenSincronizacion("u1", ["Clasificador", "Administrador"], CONFIG);
    const decodificado = jwt.verify(token, CONFIG.secreto, { audience: CONFIG.audiencia, complete: true });
    const payload = decodificado.payload as jwt.JwtPayload;

    assert.equal(decodificado.header.alg, "HS256");
    assert.equal(decodificado.header.kid, "k1");
    assert.equal(payload.sub, "u1");
    assert.equal(payload.rol, "Administrador");
    assert.equal(payload.exp! - payload.iat!, 600);
    assert.ok(venceEn.getTime() > Date.now());
    assert.throws(() => jwt.verify(token, "otro-secreto"));
});

test("no emite token para quien no tiene un rol que sincronice", () => {
    assert.throws(() => emitirTokenSincronizacion("u2", ["Tesorero"], CONFIG), /no tiene un rol que sincronice/);
});

// ---- Conector ----
const sesion = { id: "u1", roles: ["Administrador"] };
const emitirToken = () => ({ token: "TOKEN", venceEn: new Date(Date.now() + 1000) });

function baseFalsa(operaciones: object[]) {
    let completada = false;
    const base = {
        async getNextCrudTransaction() {
            return operaciones.length === 0 ? null : { crud: operaciones, complete: async () => { completada = true; } };
        },
    };
    return { base: base as unknown as AbstractPowerSyncDatabase, completada: () => completada };
}

const operacion = { op: "PUT", table: "Persona", id: "p1", opData: { dni: "1" } };

test("sin sesión no hay credenciales; con sesión devuelve endpoint y token", async () => {
    const opciones = { urlPowerSync: "https://sync.cap.test", urlSubida: "https://web.cap.test/subida", emitirToken };
    assert.equal(await new ConectorCap({ ...opciones, sesionActual: () => null }).fetchCredentials(), null);

    const credenciales = await new ConectorCap({ ...opciones, sesionActual: () => sesion }).fetchCredentials();
    assert.equal(credenciales?.endpoint, "https://sync.cap.test");
    assert.equal(credenciales?.token, "TOKEN");
});

test("uploadData manda la transacción a la web y la da por subida solo si responde 2xx", async () => {
    const llamadas: { url: string; init: RequestInit }[] = [];
    const peticion = (async (url: string, init: RequestInit) => {
        llamadas.push({ url, init });
        return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const conector = new ConectorCap({ urlPowerSync: "x", urlSubida: "https://web.cap.test/subida", sesionActual: () => sesion, emitirToken, peticion });

    const { base, completada } = baseFalsa([operacion]);
    await conector.uploadData(base);

    assert.equal(llamadas[0]!.url, "https://web.cap.test/subida");
    assert.equal((llamadas[0]!.init.headers as Record<string, string>).Authorization, "Bearer TOKEN");
    assert.deepEqual(JSON.parse(String(llamadas[0]!.init.body)), { operaciones: [{ op: "PUT", tabla: "Persona", id: "p1", datos: { dni: "1" } }] });
    assert.equal(completada(), true);
});

test("si la web rechaza la subida se lanza el error y la cola no se toca", async () => {
    const peticion = (async () => new Response("dni repetido", { status: 409 })) as unknown as typeof fetch;
    const conector = new ConectorCap({ urlPowerSync: "x", urlSubida: "y", sesionActual: () => sesion, emitirToken, peticion });

    const { base, completada } = baseFalsa([operacion]);
    await assert.rejects(conector.uploadData(base), /rechazó la subida \(409\): dni repetido/);
    assert.equal(completada(), false);
});

test("sin operaciones pendientes no llama a la web", async () => {
    let llamadas = 0;
    const peticion = (async () => { llamadas++; return new Response("ok"); }) as unknown as typeof fetch;
    const conector = new ConectorCap({ urlPowerSync: "x", urlSubida: "y", sesionActual: () => sesion, emitirToken, peticion });
    await conector.uploadData(baseFalsa([]).base);
    assert.equal(llamadas, 0);
});

// ---- Semáforo ----
const datos = (parcial: Partial<DatosSincronizacion>): DatosSincronizacion => ({
    habilitada: true, haySesion: true, conectado: true, conectando: false, subiendo: false, bajando: false,
    pendientesDeSubida: 0, error: null, ...parcial,
});

test("semáforo: gris, verde, amarillo y rojo", () => {
    assert.equal(colorDeSincronizacion(datos({ habilitada: false })), "gris");
    assert.equal(colorDeSincronizacion(datos({ haySesion: false })), "gris");
    assert.equal(colorDeSincronizacion(datos({})), "verde");
    assert.equal(colorDeSincronizacion(datos({ conectando: true, conectado: false })), "amarillo");
    assert.equal(colorDeSincronizacion(datos({ subiendo: true })), "amarillo");
    assert.equal(colorDeSincronizacion(datos({ pendientesDeSubida: 3 })), "amarillo");
    assert.equal(colorDeSincronizacion(datos({ conectado: false })), "rojo");
    assert.equal(colorDeSincronizacion(datos({ error: "La web rechazó la subida" })), "rojo");
});