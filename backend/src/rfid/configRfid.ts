//backend/src/rfid/configRfid.ts
// Configuración RFID de esta notebook (docs/rfid/parametros-de-lectura.md). Va en rfid.json, en la carpeta de datos
// (Electron pasa la ruta en RFID_CONFIG); en desarrollo, backend/rfid.json. No se sincroniza con la web.
// Sin archivo, o sin host de la CloudBox, el lector RFID queda apagado y la clasificación es manual.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const configRfidSchema = z.object({
    cloudbox: z.object({
        host: z.string().trim().min(1).nullable().default(null),
        puerto: z.number().int().min(1).max(65535).default(8080),
    }).default({ host: null, puerto: 8080 }),
    // Identifica a esta CloudBox como LectorRFID (si hay más de una, cada una con su código)
    codigoLector: z.number().int().min(1).default(1),
    // RF8: una pasada con menos lecturas (seenCount) se descarta como lectura falsa. Valor provisorio
    lecturasMinimas: z.number().int().min(1).default(1),
    // Bounce time de la CloudBox: lecturas del mismo chip dentro de este lapso son la misma pasada. Valor provisorio
    bounceSegundos: z.number().int().min(1).max(600).default(5),
    // Sin pasadas durante este lapso (con la carrera en curso) se avisa que pudo caer la lectura. Valor provisorio
    minutosSinLecturas: z.number().int().min(1).default(5),
});

export type ConfigRfid = z.infer<typeof configRfidSchema>;

export function rutaConfigRfid(): string {
    return process.env.RFID_CONFIG || path.resolve("rfid.json");
}

export function leerConfigRfid(ruta: string = rutaConfigRfid()): ConfigRfid {
    if (!existsSync(ruta)) return configRfidSchema.parse({});
    try {
        return configRfidSchema.parse(JSON.parse(readFileSync(ruta, "utf8")));
    } catch (error) {
        console.error(`rfid.json no es válido (${ruta}); el lector RFID queda apagado`, error);
        return configRfidSchema.parse({});
    }
}