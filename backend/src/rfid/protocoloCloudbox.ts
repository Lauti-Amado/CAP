//backend/src/rfid/protocoloCloudbox.ts
// Protocolo TCP de la CloudBox de RUFUS (docs/rfid/cloudbox.md). Solo arma y lee mensajes: no abre conexiones.
// Lo que el manual no aclara se resuelve de la forma más tolerante posible y está anotado como supuesto en el documento:
// - Separación: los mensajes se cortan por objeto JSON completo, vengan o no seguidos de \r\n.
// - Hora: se aceptan "YYYY-MM-DDTHH:mm:ss.sssZ", "YYYY-MM-DD;HH:mm:ss.sss" y "YYYY-MM-DD HH:mm:ss"; sin zona se toma UTC.

export type PasadaCloudbox = {
    epc: string | null; // en mayúsculas y sin espacios, como Chip.numero
    fecha: Date;
    vecesLeido: number | null; // seenCount: lecturas del chip en el mismo ciclo
    antena: number | null;
    rssi: number | null;
    numero: number | null; // passingNumber
    tagStr: string | null;
};

export type MensajeCloudbox =
    | { tipo: "pasada"; pasada: PasadaCloudbox }
    | { tipo: "respuesta"; comando: string; resultado: unknown }
    | { tipo: "texto"; texto: string }
    | { tipo: "desconocido"; crudo: string };

// Los comandos son texto plano: nombre y argumentos separados por ";" y terminados en \r\n
export function armarComando(nombre: string, ...argumentos: (string | number)[]): string {
    return [nombre.toUpperCase(), ...argumentos.map(String)].join(";") + "\r\n";
}

// Formato de hora que piden SETSYSTEMTIME y REWIND ("YYYY-MM-DD HH:mm:ss"), en UTC (supuesto)
export function fechaParaCloudbox(fecha: Date): string {
    return fecha.toISOString().slice(0, 19).replace("T", " ");
}

export function leerFechaCloudbox(texto: unknown): Date | null {
    if (typeof texto !== "string") return null;
    let normalizada = texto.trim().replace(/^(\d{4}-\d{2}-\d{2})[;\sT]/, "$1T");
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(normalizada)) normalizada += "Z";
    const fecha = new Date(normalizada);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function numeroONull(valor: unknown): number | null {
    if (valor === null || valor === undefined || valor === "") return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
}

function textoONull(valor: unknown): string | null {
    return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;
}

export function normalizarEpc(epc: string): string {
    return epc.replace(/\s+/g, "").toUpperCase();
}

// Junta los pedazos que llegan por el socket y devuelve los mensajes completos
export class SeparadorDeMensajes {
    private resto = "";

    agregar(pedazo: string): string[] {
        const texto = this.resto + pedazo;
        const mensajes: string[] = [];
        let profundidad = 0;
        let enCadena = false;
        let escapado = false;
        let inicio = 0;

        for (let i = 0; i < texto.length; i++) {
            const c = texto[i];
            if (profundidad === 0) {
                if (c === "{") {
                    const linea = texto.slice(inicio, i).trim();
                    if (linea) mensajes.push(linea);
                    inicio = i;
                    profundidad = 1;
                } else if (c === "\n") {
                    const linea = texto.slice(inicio, i).trim();
                    if (linea) mensajes.push(linea);
                    inicio = i + 1;
                }
                continue;
            }
            if (enCadena) {
                if (escapado) escapado = false;
                else if (c === "\\") escapado = true;
                else if (c === '"') enCadena = false;
                continue;
            }
            if (c === '"') enCadena = true;
            else if (c === "{") profundidad++;
            else if (c === "}" && --profundidad === 0) {
                mensajes.push(texto.slice(inicio, i + 1));
                inicio = i + 1;
            }
        }

        this.resto = texto.slice(inicio);
        return mensajes;
    }
}

export function interpretarMensaje(crudo: string): MensajeCloudbox {
    if (!crudo.startsWith("{")) return { tipo: "texto", texto: crudo };

    let objeto: Record<string, unknown>;
    try {
        objeto = JSON.parse(crudo);
    } catch {
        return { tipo: "desconocido", crudo };
    }

    if (typeof objeto.command === "string") {
        return { tipo: "respuesta", comando: objeto.command.toUpperCase(), resultado: objeto.result };
    }

    if ("passingNumber" in objeto || "epc" in objeto) {
        const fecha = leerFechaCloudbox(objeto.timestamp);
        if (!fecha) return { tipo: "desconocido", crudo };
        const epc = textoONull(objeto.epc);
        return {
            tipo: "pasada",
            pasada: {
                epc: epc ? normalizarEpc(epc) : null,
                fecha,
                vecesLeido: numeroONull(objeto.seenCount),
                antena: numeroONull(objeto.antenna),
                rssi: numeroONull(objeto.rssi),
                numero: numeroONull(objeto.passingNumber),
                tagStr: textoONull(objeto.tagStr),
            },
        };
    }

    return { tipo: "desconocido", crudo };
}

// readerStatus de GETSYSTEMSTATUS. El manual solo muestra "RFID Reader not found."; el resto es supuesto
export type EstadoLector = "desconocido" | "presente" | "noEncontrado";

export function interpretarEstadoLector(estado: unknown): EstadoLector {
    if (typeof estado !== "string" || estado.trim() === "") return "desconocido";
    return /not\s*found|lost|not\s*ok|error|disconnected/i.test(estado) ? "noEncontrado" : "presente";
}