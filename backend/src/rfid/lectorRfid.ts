//backend/src/rfid/lectorRfid.ts
// Une la CloudBox con la aplicación: lee rfid.json, se conecta, guarda cada pasada y expone el estado para la pantalla.
import { asegurarLectorRFID, vaciarLecturasRFID } from "../services/lecturaRFID.service";
import { crearClienteCloudbox, type ClienteCloudbox, type EstadoCloudbox } from "./clienteCloudbox";
import { leerConfigRfid, type ConfigRfid } from "./configRfid";
import { procesarPasada } from "./procesarPasada";

export type EstadoRfid = Omit<EstadoCloudbox, "ultimaPasada"> & {
    configurado: boolean;
    host: string | null;
    puerto: number;
    ultimaPasada: string | null;
    // Hace más de minutosSinLecturas que no llega ninguna pasada (o nunca llegó). Solo importa con la carrera en curso
    sinLecturasRecientes: boolean;
};

let cliente: ClienteCloudbox | null = null;
let config: ConfigRfid = leerConfigRfid();

export async function iniciarLectorRfid(): Promise<void> {
    config = leerConfigRfid();
    const host = config.cloudbox.host;
    if (!host || cliente) return;

    const lectorRFIDId = await asegurarLectorRFID(config.codigoLector);
    cliente = crearClienteCloudbox({
        host,
        puerto: config.cloudbox.puerto,
        bounceSegundos: config.bounceSegundos,
        alRecibirPasada: (pasada) => {
            procesarPasada(pasada, { lectorRFIDId, lecturasMinimas: config.lecturasMinimas })
                .catch((error) => console.error("No se pudo guardar una pasada de la CloudBox", error));
        },
    });
    cliente.iniciar();
    console.log(`Lector RFID: conectando a la CloudBox en ${host}:${config.cloudbox.puerto}`);
}

export async function detenerLectorRfid(): Promise<void> {
    const actual = cliente;
    cliente = null;
    if (actual) await actual.detener();
    await vaciarLecturasRFID();
}

export function estadoRfid(): EstadoRfid {
    const estado: EstadoCloudbox = cliente?.estado()
        ?? { conexion: "desconectada", lector: "desconocido", ultimaPasada: null, antenas: {}, ultimoError: null };
    const limite = Date.now() - config.minutosSinLecturas * 60_000;
    return {
        ...estado,
        configurado: cliente !== null,
        host: config.cloudbox.host,
        puerto: config.cloudbox.puerto,
        ultimaPasada: estado.ultimaPasada?.toISOString() ?? null,
        sinLecturasRecientes: !estado.ultimaPasada || estado.ultimaPasada.getTime() < limite,
    };
}

// Para iniciar y detener la sesión de cronometraje junto con la carrera (pendiente de conectar, docs/rfid/cloudbox.md)
export function clienteCloudbox(): ClienteCloudbox | null {
    return cliente;
}