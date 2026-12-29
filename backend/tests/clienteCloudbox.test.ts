//backend/tests/clienteCloudbox.test.ts
// Cliente TCP de la CloudBox (rfid/clienteCloudbox.ts) contra una CloudBox falsa en este equipo.
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { crearClienteCloudbox } from "../src/rfid/clienteCloudbox";
import type { PasadaCloudbox } from "../src/rfid/protocoloCloudbox";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function hasta(condicion: () => boolean, maximoMs = 3000) {
    const limite = Date.now() + maximoMs;
    while (!condicion()) {
        if (Date.now() > limite) throw new Error("No se cumplió la condición a tiempo");
        await esperar(20);
    }
}

// CloudBox falsa: anota los comandos, responde GETSYSTEMSTATUS y deja mandar lo que haga falta
async function cloudboxFalsa() {
    const comandos: string[] = [];
    const sockets: net.Socket[] = [];
    const servidor = net.createServer((socket) => {
        sockets.push(socket);
        socket.setEncoding("utf8");
        socket.on("data", (texto: string) => {
            for (const linea of texto.split("\r\n").filter(Boolean)) {
                comandos.push(linea);
                const nombre = linea.split(";")[0]!;
                if (nombre === "GETSYSTEMSTATUS") socket.write(JSON.stringify({ command: nombre, result: { readerStatus: "RFID Reader connected" } }) + "\r\n");
                if (nombre === "SETBOUNCETIME" || nombre === "REWIND") socket.write(JSON.stringify({ command: nombre, result: "OK" }) + "\r\n");
            }
        });
        socket.on("error", () => undefined);
    });
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", () => r()));
    const puerto = (servidor.address() as net.AddressInfo).port;
    return {
        puerto,
        comandos,
        actual: () => sockets[sockets.length - 1]!,
        cortar: () => sockets[sockets.length - 1]!.destroy(),
        cerrar: () => new Promise<void>((r) => { sockets.forEach((s) => s.destroy()); servidor.close(() => r()); }),
    };
}

const pasada = (n: number, epc: string, hora: string, antena = 1) =>
    JSON.stringify({ epc, timestamp: hora, seenCount: 4, antenna: antena, rssi: -50, passingNumber: n, tagStr: null, latitude: null, longitude: null, chksum: null });

test("se conecta, configura el bounce time, consulta el lector y recibe pasadas sin repetidas", async () => {
    const falsa = await cloudboxFalsa();
    const recibidas: PasadaCloudbox[] = [];
    const cliente = crearClienteCloudbox({
        host: "127.0.0.1", puerto: falsa.puerto, bounceSegundos: 7, reintentoMs: 100,
        alRecibirPasada: (p) => recibidas.push(p),
    });
    cliente.iniciar();
    try {
        await hasta(() => cliente.estado().lector === "presente");
        assert.equal(cliente.estado().conexion, "conectada");
        assert.ok(falsa.comandos.includes("SETBOUNCETIME;7"));

        // Dos pasadas pegadas, una cortada en dos pedazos y una repetida
        falsa.actual().write(pasada(1, "e2a1", "2024-09-17;14:00:01.000Z") + pasada(2, "E2B2", "2024-09-17;14:00:02.000Z", 3) + "\r\n" + pasada(3, "E2C3", "2024-09-17;14:00:03.000Z").slice(0, 20));
        await esperar(50);
        falsa.actual().write(pasada(3, "E2C3", "2024-09-17;14:00:03.000Z").slice(20) + "\r\n" + pasada(1, "E2A1", "2024-09-17;14:00:01.000Z") + "\r\n");
        await hasta(() => recibidas.length >= 3);
        await esperar(50);

        assert.deepEqual(recibidas.map((p) => p.epc), ["E2A1", "E2B2", "E2C3"]);
        const estado = cliente.estado();
        assert.equal(estado.ultimaPasada?.toISOString(), "2024-09-17T14:00:03.000Z");
        assert.equal(estado.antenas["3"]?.epc, "E2B2");
        assert.equal(estado.antenas["1"]?.epc, "E2C3");
    } finally {
        await cliente.detener();
        await falsa.cerrar();
    }
});

test("si se corta la conexión, se reconecta y pide con REWIND lo que se perdió", async () => {
    const falsa = await cloudboxFalsa();
    const recibidas: PasadaCloudbox[] = [];
    const cliente = crearClienteCloudbox({ host: "127.0.0.1", puerto: falsa.puerto, reintentoMs: 100, alRecibirPasada: (p) => recibidas.push(p) });
    cliente.iniciar();
    try {
        await hasta(() => cliente.estado().conexion === "conectada");
        falsa.actual().write(pasada(1, "E2A1", "2024-09-17T14:00:10.000Z") + "\r\n");
        await hasta(() => recibidas.length === 1);

        falsa.cortar();
        await hasta(() => cliente.estado().conexion === "desconectada");
        await hasta(() => falsa.comandos.some((c) => c.startsWith("REWIND;")));
        // Desde 2 segundos antes de la última pasada recibida
        assert.ok(falsa.comandos.find((c) => c.startsWith("REWIND;"))!.startsWith("REWIND;2024-09-17 14:00:08;"));

        // La CloudBox reenvía desde un poco antes: la que ya estaba no se repite
        falsa.actual().write(pasada(1, "E2A1", "2024-09-17T14:00:10.000Z") + "\r\n" + pasada(2, "E2B2", "2024-09-17T14:00:15.000Z") + "\r\n");
        await hasta(() => recibidas.length === 2);
        await esperar(50);
        assert.deepEqual(recibidas.map((p) => p.epc), ["E2A1", "E2B2"]);
    } finally {
        await cliente.detener();
        await falsa.cerrar();
    }
});

test("sin CloudBox queda desconectado y los comandos fallan sin colgarse", async () => {
    const libre = net.createServer();
    await new Promise<void>((r) => libre.listen(0, "127.0.0.1", () => r()));
    const puerto = (libre.address() as net.AddressInfo).port;
    await new Promise<void>((r) => libre.close(() => r()));

    const cliente = crearClienteCloudbox({ host: "127.0.0.1", puerto, reintentoMs: 50, alRecibirPasada: () => undefined });
    cliente.iniciar();
    try {
        await esperar(200);
        assert.equal(cliente.estado().conexion, "desconectada");
        assert.ok(cliente.estado().ultimoError);
        await assert.rejects(() => cliente.enviar("START"), /no está conectada/);
    } finally {
        await cliente.detener();
    }
});

test("un comando sin respuesta vence", async () => {
    const falsa = await cloudboxFalsa();
    const cliente = crearClienteCloudbox({ host: "127.0.0.1", puerto: falsa.puerto, esperaRespuestaMs: 100, alRecibirPasada: () => undefined });
    cliente.iniciar();
    try {
        await hasta(() => cliente.estado().conexion === "conectada");
        await assert.rejects(() => cliente.enviar("START"), /no respondió START/);
    } finally {
        await cliente.detener();
        await falsa.cerrar();
    }
});