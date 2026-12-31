//backend/src/rfid/lectorRfid.ts
// Une la CloudBox con la aplicación: lee rfid.json, se conecta, guarda cada pasada y expone el estado para la pantalla.
import { asegurarLectorRFID, vaciarLecturasRFID } from "../services/lecturaRFID.service";
import { crearClienteCloudbox, type ClienteCloudbox, type EstadoCloudbox } from "./clienteCloudbox";
import { guardarConfigRfid, leerConfigRfid, type ConfigRfid } from "./configRfid";
import { procesarPasada } from "./procesarPasada";

// Sesión de cronometraje de la CloudBox, que acompaña a la carrera (START al iniciarla, STOP al finalizarla)
export type SesionCloudbox = {
    estado: "sinIniciar" | "iniciada" | "detenida" | "error";
    // Respuesta de la CloudBox o motivo del error (por ejemplo READERNOTOK)
    detalle: string | null;
    fecha: string | null;
};

export type EstadoRfid = Omit<EstadoCloudbox, "ultimaPasada"> & {
    configurado: boolean;
    host: string | null;
    puerto: number;
    ultimaPasada: string | null;
    // Hace más de minutosSinLecturas que no llega ninguna pasada (o nunca llegó). Solo importa con la carrera en curso
    sinLecturasRecientes: boolean;
    minutosSinLecturas: number;
    // Antenas que leyeron en los últimos minutosSinLecturas
    antenasRecientes: string[];
    sesion: SesionCloudbox;
};

let cliente: ClienteCloudbox | null = null;
let config: ConfigRfid = leerConfigRfid();

// La fila LectorRFID se crea con la primera pasada y no al conectar. Antes del primer inicio de sesión ninguna
// escritura local se puede subir (token Dispositivo), y una pendiente traba la descarga del personal
// (docs/sincronizacion/prueba-punta-a-punta.md, "Problemas encontrados").
let lectorAsegurado: Promise<string> | null = null;
function lectorDeLaPasada(codigo: number): Promise<string> {
    lectorAsegurado ??= asegurarLectorRFID(codigo).catch((error) => {
        lectorAsegurado = null;
        throw error;
    });
    return lectorAsegurado;
}
let sesion: SesionCloudbox = { estado: "sinIniciar", detalle: null, fecha: null };

const RESPUESTAS_INICIADA = ["OK", "START_MODE"];

async function enviarSesion(comando: "START" | "STOP", estadoSiSale: SesionCloudbox["estado"]): Promise<void> {
    if (!cliente) return;
    const fecha = new Date().toISOString();
    try {
        const respuesta = String(await cliente.enviar(comando));
        const salio = comando === "START" ? RESPUESTAS_INICIADA.includes(respuesta) : respuesta === "OK";
        sesion = { estado: salio ? estadoSiSale : "error", detalle: respuesta, fecha };
    } catch (error) {
        sesion = { estado: "error", detalle: error instanceof Error ? error.message : String(error), fecha };
    }
    if (sesion.estado === "error") console.warn(`CloudBox: ${comando} no salió (${sesion.detalle})`);
}

// Nunca frenan la carrera: si no hay CloudBox configurada no hacen nada, y si falla queda en el estado
export function iniciarSesionCloudbox(): Promise<void> {
    return enviarSesion("START", "iniciada");
}

export function detenerSesionCloudbox(): Promise<void> {
    return enviarSesion("STOP", "detenida");
}

export async function iniciarLectorRfid(): Promise<void> {
    config = leerConfigRfid();
    const host = config.cloudbox.host;
    if (!host || cliente) return;

    const { codigoLector, lecturasMinimas } = config;
    cliente = crearClienteCloudbox({
        host,
        puerto: config.cloudbox.puerto,
        bounceSegundos: config.bounceSegundos,
        alRecibirPasada: (pasada) => {
            lectorDeLaPasada(codigoLector)
                .then((lectorRFIDId) => procesarPasada(pasada, { lectorRFIDId, lecturasMinimas }))
                .catch((error) => console.error("No se pudo guardar una pasada de la CloudBox", error));
        },
    });
    cliente.iniciar();
    console.log(`Lector RFID: conectando a la CloudBox en ${host}:${config.cloudbox.puerto}`);
}

export async function detenerLectorRfid(): Promise<void> {
    const actual = cliente;
    cliente = null;
    lectorAsegurado = null; //La configuración nueva puede tener otro código de lector
    if (actual) await actual.detener();
    await vaciarLecturasRFID();
}

export function configuracionRfid(): ConfigRfid {
    return config;
}

// Guarda la configuración nueva (pantalla Configuración RFID) y vuelve a conectar con ella, sin reiniciar la app
export async function cambiarConfiguracionRfid(nueva: ConfigRfid): Promise<EstadoRfid> {
    guardarConfigRfid(nueva);
    await detenerLectorRfid();
    sesion = { estado: "sinIniciar", detalle: null, fecha: null };
    await iniciarLectorRfid();
    return estadoRfid();
}

export function estadoRfid(): EstadoRfid {
    const estado: EstadoCloudbox = cliente?.estado()
        ?? { conexion: "desconectada", lector: "desconocido", ultimaPasada: null, antenas: {}, diferenciaHoraMs: null, ultimoError: null };
    const limite = Date.now() - config.minutosSinLecturas * 60_000;
    return {
        ...estado,
        configurado: cliente !== null,
        host: config.cloudbox.host,
        puerto: config.cloudbox.puerto,
        ultimaPasada: estado.ultimaPasada?.toISOString() ?? null,
        sinLecturasRecientes: !estado.ultimaPasada || estado.ultimaPasada.getTime() < limite,
        minutosSinLecturas: config.minutosSinLecturas,
        antenasRecientes: Object.entries(estado.antenas)
            .filter(([, lectura]) => lectura.fecha.getTime() >= limite)
            .map(([antena]) => antena),
        sesion,
    };
}