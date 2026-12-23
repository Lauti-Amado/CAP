//backend/tests/protocoloCloudbox.test.ts
// Lectura y armado de mensajes de la CloudBox (rfid/protocoloCloudbox.ts), sin red ni base.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    SeparadorDeMensajes, armarComando, fechaParaCloudbox, interpretarEstadoLector, interpretarMensaje, leerFechaCloudbox,
} from "../src/rfid/protocoloCloudbox";

test("los comandos van con sus argumentos separados por ; y terminados en \\r\\n", () => {
    assert.equal(armarComando("getsystemstatus"), "GETSYSTEMSTATUS\r\n");
    assert.equal(armarComando("REWIND", "2024-09-17 14:00:00", "2024-09-17 15:00:00"), "REWIND;2024-09-17 14:00:00;2024-09-17 15:00:00\r\n");
    assert.equal(armarComando("SETBOUNCETIME", 5), "SETBOUNCETIME;5\r\n");
});

test("la hora se lee en los formatos del manual y, sin zona, se toma como UTC", () => {
    const esperado = "2024-09-17T14:34:23.123Z";
    assert.equal(leerFechaCloudbox("2024-09-17T14:34:23.123Z")?.toISOString(), esperado);
    assert.equal(leerFechaCloudbox("2024-09-17;14:34:23.123Z")?.toISOString(), esperado);
    assert.equal(leerFechaCloudbox("2024-09-17;14:34:23.123")?.toISOString(), esperado);
    assert.equal(leerFechaCloudbox("2024-09-17 14:34:23")?.toISOString(), "2024-09-17T14:34:23.000Z");
    assert.equal(leerFechaCloudbox("cualquier cosa"), null);
    assert.equal(leerFechaCloudbox(null), null);
    assert.equal(fechaParaCloudbox(new Date(esperado)), "2024-09-17 14:34:23");
});

test("el separador corta por objeto JSON completo, con o sin \\r\\n, aunque llegue en pedazos", () => {
    const separador = new SeparadorDeMensajes();
    assert.deepEqual(separador.agregar('{"a":1}\r\n{"b":2}{"c":'), ['{"a":1}', '{"b":2}']);
    assert.deepEqual(separador.agregar('"llave } en texto"}\r\n'), ['{"c":"llave } en texto"}']);
    assert.deepEqual(separador.agregar('OK\r\n{"d":{"e":[1]}}'), ["OK", '{"d":{"e":[1]}}']);
    assert.deepEqual(separador.agregar(""), []);
});

test("una pasada se interpreta con sus campos y el EPC queda como Chip.numero", () => {
    const mensaje = interpretarMensaje(JSON.stringify({
        epc: "e280 1160 6000 0205", timestamp: "2024-09-17;14:34:23.123Z", seenCount: 3, antenna: 2,
        rssi: -55.6, passingNumber: 42, tagStr: null, latitude: null, longitude: null, chksum: "x",
    }));
    assert.equal(mensaje.tipo, "pasada");
    if (mensaje.tipo !== "pasada") return;
    assert.deepEqual(mensaje.pasada, {
        epc: "E280116060000205", fecha: new Date("2024-09-17T14:34:23.123Z"),
        vecesLeido: 3, antena: 2, rssi: -55.6, numero: 42, tagStr: null,
    });
});

test("los campos que faltan quedan en null, y una pasada sin hora válida no se acepta", () => {
    const sinDatos = interpretarMensaje(JSON.stringify({
        epc: null, timestamp: "2024-09-17T14:34:23.123Z", seenCount: null, antenna: null, rssi: null, passingNumber: 1, tagStr: "123",
    }));
    assert.equal(sinDatos.tipo, "pasada");
    if (sinDatos.tipo === "pasada") {
        assert.equal(sinDatos.pasada.epc, null);
        assert.equal(sinDatos.pasada.vecesLeido, null);
        assert.equal(sinDatos.pasada.tagStr, "123");
    }
    assert.equal(interpretarMensaje(JSON.stringify({ epc: "E2", timestamp: "mal", passingNumber: 2 })).tipo, "desconocido");
});

test("respuestas, texto plano y mensajes que no se entienden", () => {
    assert.deepEqual(interpretarMensaje('{"command":"start","result":"OK"}'), { tipo: "respuesta", comando: "START", resultado: "OK" });
    assert.deepEqual(interpretarMensaje("OK"), { tipo: "texto", texto: "OK" });
    assert.equal(interpretarMensaje("{roto").tipo, "desconocido");
    assert.equal(interpretarMensaje('{"otra":"cosa"}').tipo, "desconocido");
});

test("estado del lector a partir de readerStatus", () => {
    assert.equal(interpretarEstadoLector("RFID Reader not found."), "noEncontrado");
    assert.equal(interpretarEstadoLector("Connection lost"), "noEncontrado");
    assert.equal(interpretarEstadoLector("RFID Reader connected"), "presente");
    assert.equal(interpretarEstadoLector(null), "desconocido");
});