//backend/tests/helpers/cloudboxFalsa.ts
// CloudBox falsa en este equipo para los tests: anota los comandos y responde lo que se le configure.
import net from "node:net";

export type CloudboxFalsa = {
    puerto: number;
    comandos: string[];
    respuestas: Record<string, unknown>;
    // Manda un mensaje (por ejemplo, una pasada) a todas las conexiones abiertas
    enviar(mensaje: unknown): void;
    cerrar(): Promise<void>;
};

export async function crearCloudboxFalsa(respuestas: Record<string, unknown> = {}): Promise<CloudboxFalsa> {
    const comandos: string[] = [];
    const sockets: net.Socket[] = [];
    const falsa = { respuestas: { GETSYSTEMSTATUS: { readerStatus: "RFID Reader connected" }, ...respuestas } };
    const servidor = net.createServer((socket) => {
        sockets.push(socket);
        socket.setEncoding("utf8");
        socket.on("data", (texto: string) => {
            for (const linea of texto.split("\r\n").filter(Boolean)) {
                comandos.push(linea);
                const nombre = linea.split(";")[0]!;
                const respuesta = falsa.respuestas[nombre as keyof typeof falsa.respuestas];
                const resultado = typeof respuesta === "function" ? (respuesta as () => unknown)() : respuesta;
                socket.write(JSON.stringify({ command: nombre, result: resultado ?? "OK" }) + "\r\n");
            }
        });
        socket.on("error", () => undefined);
    });
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", () => r()));
    return {
        puerto: (servidor.address() as net.AddressInfo).port,
        comandos,
        respuestas: falsa.respuestas,
        enviar: (mensaje) => sockets.forEach((s) => s.write(JSON.stringify(mensaje) + "\r\n")),
        cerrar: () => new Promise<void>((r) => { sockets.forEach((s) => s.destroy()); servidor.close(() => r()); }),
    };
}

export async function hasta(condicion: () => boolean, maximoMs = 3000): Promise<void> {
    const limite = Date.now() + maximoMs;
    while (!condicion()) {
        if (Date.now() > limite) throw new Error("No se cumplió la condición a tiempo");
        await new Promise((r) => setTimeout(r, 20));
    }
}