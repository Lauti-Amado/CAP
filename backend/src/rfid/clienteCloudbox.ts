//backend/src/rfid/clienteCloudbox.ts
// Cliente TCP de la CloudBox (docs/rfid/cloudbox.md). La CloudBox es el servidor; este backend se conecta a ella,
// por eso sigue escuchando solo en 127.0.0.1. Se reconecta solo, consulta el estado del lector cada tanto y, si se
// cortó la conexión, al volver pide con REWIND las pasadas que se perdieron.
import net from "node:net";
import {
    SeparadorDeMensajes, armarComando, fechaParaCloudbox, interpretarEstadoLector, interpretarMensaje, leerFechaCloudbox,
    type EstadoLector, type PasadaCloudbox,
} from "./protocoloCloudbox";

export type UltimaLecturaAntena = { epc: string | null; fecha: Date; rssi: number | null };

export type EstadoCloudbox = {
    conexion: "desconectada" | "conectada";
    lector: EstadoLector;
    ultimaPasada: Date | null;
    antenas: Record<string, UltimaLecturaAntena>;
    // Hora de la CloudBox menos hora de esta notebook, en milisegundos (null si no se pudo medir)
    diferenciaHoraMs: number | null;
    ultimoError: string | null;
};

export type OpcionesCliente = {
    host: string;
    puerto: number;
    alRecibirPasada: (pasada: PasadaCloudbox) => void;
    // Se manda al conectar (cada vez): bounce time de la CloudBox, en segundos
    bounceSegundos?: number;
    reintentoMs?: number;
    consultaEstadoMs?: number;
    esperaRespuestaMs?: number;
};

export type ClienteCloudbox = {
    iniciar(): void;
    detener(): Promise<void>;
    enviar(comando: string, ...argumentos: (string | number)[]): Promise<unknown>;
    estado(): EstadoCloudbox;
};

// Margen para pedir REWIND desde un poco antes de la última pasada recibida (las repetidas se descartan)
const MARGEN_REWIND_MS = 2000;
// Cuántas pasadas recordar para descartar repetidas (REWIND, o la misma pasada recibida dos veces)
const MEMORIA_PASADAS = 5000;

type Pendiente = { resolver: (r: unknown) => void; rechazar: (e: Error) => void; temporizador: NodeJS.Timeout };

export function crearClienteCloudbox(opciones: OpcionesCliente): ClienteCloudbox {
    const reintentoMs = opciones.reintentoMs ?? 10_000;
    const consultaEstadoMs = opciones.consultaEstadoMs ?? 30_000;
    const esperaRespuestaMs = opciones.esperaRespuestaMs ?? 5_000;

    const estado: EstadoCloudbox = { conexion: "desconectada", lector: "desconocido", ultimaPasada: null, antenas: {}, diferenciaHoraMs: null, ultimoError: null };
    const pendientes = new Map<string, Pendiente[]>();
    const vistas = new Set<string>();

    let socket: net.Socket | null = null;
    let activo = false;
    let conexiones = 0;
    let reintento: NodeJS.Timeout | undefined;
    let consulta: NodeJS.Timeout | undefined;

    function rechazarPendientes(motivo: string) {
        for (const lista of pendientes.values()) {
            for (const p of lista) {
                clearTimeout(p.temporizador);
                p.rechazar(new Error(motivo));
            }
        }
        pendientes.clear();
    }

    function recibirPasada(pasada: PasadaCloudbox) {
        const clave = `${pasada.epc ?? pasada.tagStr ?? "?"}|${pasada.fecha.toISOString()}`;
        if (vistas.has(clave)) return;
        vistas.add(clave);
        if (vistas.size > MEMORIA_PASADAS) vistas.delete(vistas.values().next().value!);

        if (!estado.ultimaPasada || pasada.fecha > estado.ultimaPasada) estado.ultimaPasada = pasada.fecha;
        if (pasada.antena !== null) {
            estado.antenas[String(pasada.antena)] = { epc: pasada.epc, fecha: pasada.fecha, rssi: pasada.rssi };
        }
        try {
            opciones.alRecibirPasada(pasada);
        } catch (error) {
            console.error("No se pudo procesar una pasada de la CloudBox", error);
        }
    }

    function recibir(crudo: string) {
        const mensaje = interpretarMensaje(crudo);
        if (mensaje.tipo === "pasada") return recibirPasada(mensaje.pasada);
        if (mensaje.tipo === "respuesta") {
            const p = pendientes.get(mensaje.comando)?.shift();
            if (p) {
                clearTimeout(p.temporizador);
                p.resolver(mensaje.resultado);
            }
            return;
        }
        console.warn("Mensaje de la CloudBox sin interpretar:", crudo.slice(0, 200));
    }

    async function consultarEstado() {
        try {
            const resultado = await enviar("GETSYSTEMSTATUS");
            const lector = (resultado as { readerStatus?: unknown } | null)?.readerStatus;
            estado.lector = interpretarEstadoLector(lector);
        } catch (error) {
            estado.ultimoError = error instanceof Error ? error.message : String(error);
        }
        await medirHora();
    }

    // El tiempo bruto se calcula con la hora de inicio de esta notebook y las pasadas traen la hora de la CloudBox:
    // se mide la diferencia para poder avisar. Se toma la hora local en la mitad del viaje del pedido
    async function medirHora() {
        try {
            const antes = Date.now();
            const resultado = await enviar("GETSYSTEMTIME");
            const despues = Date.now();
            const hora = leerFechaCloudbox((resultado as { timestamp?: unknown } | null)?.timestamp);
            estado.diferenciaHoraMs = hora ? Math.round(hora.getTime() - (antes + despues) / 2) : null;
        } catch {
            estado.diferenciaHoraMs = null;
        }
    }

    async function alConectar(esReconexion: boolean) {
        estado.conexion = "conectada";
        estado.ultimoError = null;
        if (opciones.bounceSegundos) void enviar("SETBOUNCETIME", opciones.bounceSegundos).catch(() => undefined);
        // Lo que pasó mientras estaba desconectado vuelve a llegar como pasadas comunes (las repetidas se descartan).
        // Va antes de consultar el estado, para no esperar esas respuestas
        if (esReconexion && estado.ultimaPasada) {
            const desde = new Date(estado.ultimaPasada.getTime() - MARGEN_REWIND_MS);
            const hasta = new Date(Date.now() + 60_000);
            void enviar("REWIND", fechaParaCloudbox(desde), fechaParaCloudbox(hasta)).catch(() => undefined);
        }
        await consultarEstado();
    }

    function programarReintento() {
        if (!activo || reintento) return;
        reintento = setTimeout(() => {
            reintento = undefined;
            conectar();
        }, reintentoMs);
        reintento.unref();
    }

    function conectar() {
        if (!activo) return;
        const separador = new SeparadorDeMensajes();
        const nuevo = net.createConnection({ host: opciones.host, port: opciones.puerto });
        socket = nuevo;
        nuevo.setEncoding("utf8");
        nuevo.setKeepAlive(true, 10_000);

        nuevo.on("connect", () => {
            conexiones++;
            void alConectar(conexiones > 1);
        });
        nuevo.on("data", (pedazo: string) => {
            for (const crudo of separador.agregar(pedazo)) recibir(crudo);
        });
        nuevo.on("error", (error) => {
            estado.ultimoError = error.message;
        });
        nuevo.on("close", () => {
            if (socket === nuevo) socket = null;
            estado.conexion = "desconectada";
            estado.lector = "desconocido";
            estado.diferenciaHoraMs = null;
            rechazarPendientes("Se cortó la conexión con la CloudBox");
            programarReintento();
        });
    }

    function enviar(comando: string, ...argumentos: (string | number)[]): Promise<unknown> {
        const nombre = comando.toUpperCase();
        if (!socket || estado.conexion !== "conectada") return Promise.reject(new Error("La CloudBox no está conectada"));
        const abierto = socket;
        return new Promise((resolver, rechazar) => {
            const temporizador = setTimeout(() => {
                const lista = pendientes.get(nombre) ?? [];
                const i = lista.findIndex((p) => p.temporizador === temporizador);
                if (i >= 0) lista.splice(i, 1);
                rechazar(new Error(`La CloudBox no respondió ${nombre}`));
            }, esperaRespuestaMs);
            const lista = pendientes.get(nombre) ?? [];
            lista.push({ resolver, rechazar, temporizador });
            pendientes.set(nombre, lista);
            abierto.write(armarComando(nombre, ...argumentos));
        });
    }

    return {
        iniciar() {
            if (activo) return;
            activo = true;
            conectar();
            consulta = setInterval(() => {
                if (estado.conexion === "conectada") void consultarEstado();
            }, consultaEstadoMs);
            consulta.unref();
        },
        async detener() {
            activo = false;
            clearTimeout(reintento);
            reintento = undefined;
            clearInterval(consulta);
            rechazarPendientes("Se detuvo el cliente de la CloudBox");
            const abierto = socket;
            socket = null;
            if (abierto && !abierto.destroyed) {
                await new Promise<void>((resolver) => {
                    abierto.once("close", () => resolver());
                    abierto.destroy();
                });
            }
            estado.conexion = "desconectada";
        },
        enviar,
        estado: () => ({ ...estado, antenas: { ...estado.antenas } }),
    };
}