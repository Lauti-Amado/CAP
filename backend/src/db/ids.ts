//backend/src/db/ids.ts
// Ids determinísticos (estrategia D de docs/sincronizacion/restricciones-locales.md): la misma clave natural da siempre
// el mismo id. Así, dos equipos que crean "lo mismo" sin conexión generan la misma fila y no dos distintas.
import { createHash } from "node:crypto";

// Espacio de nombres propio de CAP (UUID fijo; no cambiarlo: cambiaría todos los ids derivados)
const ESPACIO_CAP = "5c7b6a0e-3f6d-4d0e-9f0b-2f1e8f3a9c11";

// UUID versión 5 (RFC 4122): SHA-1 del espacio de nombres más el nombre
export function uuidV5(nombre: string, espacio: string = ESPACIO_CAP): string {
    const bytesEspacio = Buffer.from(espacio.replace(/-/g, ""), "hex");
    const hash = createHash("sha1").update(bytesEspacio).update(nombre, "utf8").digest();
    const bytes = hash.subarray(0, 16);
    bytes[6] = (bytes[6]! & 0x0f) | 0x50;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = bytes.toString("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// Id de una fila a partir de su tabla y su clave natural: idDeterministico("UsuarioRol", usuarioId, rolId)
export function idDeterministico(tabla: string, ...clave: string[]): string {
    if (clave.length === 0 || clave.some((parte) => parte === "")) throw new Error("La clave natural no puede estar vacía.");
    return uuidV5([tabla, ...clave].join("|"));
}
