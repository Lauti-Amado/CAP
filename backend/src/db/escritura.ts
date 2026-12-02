//backend/src/db/escritura.ts
// Capa única de escritura de la base local (inventario: docs/sincronizacion/inventario-escrituras-locales.md).
//
// Los services dejan de usar tx.modelo.crear/actualizar/borrar y escriben por acá. Hoy el SQL se ejecuta sobre las
// tablas reales a través de Prisma (ejecutorPrisma.ts); al adoptar el SDK de PowerSync (decisión [03], opción A)
// solo se reemplaza el Ejecutor, sin tocar los services.
//
// Hace explícito lo que las vistas de PowerSync no hacen solas: completa id, fechas y defaults, convierte tipos,
// y confirma las filas afectadas con RETURNING (rowsAffected puede ser 0 sobre una vista).
import { randomUUID } from "node:crypto";
import { TABLAS, type NombreTabla } from "./tablas";

export type Valor = string | number | boolean | Date | null | undefined;
export type Fila = Record<string, Valor>;
export type FilaGuardada = Record<string, string | number | boolean | null>;

// Lo mínimo que necesita este módulo de una conexión (o de una transacción abierta)
export interface Ejecutor {
    ejecutar(sql: string, params: unknown[]): Promise<number>;
    consultar<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]>;
}

export type OpcionesEscritura = {
    // Se recibe como parámetro para no depender del reloj dentro de la lógica
    ahora?: Date;
    // Para ids determinísticos (estrategia D de restricciones-locales.md)
    id?: string;
};

const IDENTIFICADOR = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Mismo formato que escribe Prisma con el adapter de better-sqlite3 (iso8601 con +00:00),
// para que las comparaciones por texto de sus consultas sigan dando lo mismo.
export function fechaComoTexto(fecha: Date): string {
    return fecha.toISOString().replace("Z", "+00:00");
}

function aValorSql(valor: Exclude<Valor, undefined>): string | number | null {
    if (valor === null) return null;
    if (valor instanceof Date) return fechaComoTexto(valor);
    if (typeof valor === "boolean") return valor ? 1 : 0;
    return valor;
}

function columna(nombre: string): string {
    if (!IDENTIFICADOR.test(nombre)) throw new Error(`Nombre de columna inválido: ${nombre}`);
    return `"${nombre}"`;
}

function tabla(nombre: string): string {
    if (!Object.hasOwn(TABLAS, nombre)) throw new Error(`Tabla sin definir en db/tablas.ts: ${nombre}`);
    return `"${nombre}"`;
}

// Completa id, fechas y defaults de negocio. Devuelve la fila tal como quedará guardada.
export function completarFila(nombreTabla: NombreTabla, fila: Fila, opciones: OpcionesEscritura = {}): FilaGuardada {
    tabla(nombreTabla);
    const definicion = TABLAS[nombreTabla];
    const ahora = opciones.ahora ?? new Date();
    const completa: Fila = {};

    for (const [nombre, valor] of Object.entries(definicion.valores)) completa[nombre] = valor;
    for (const nombre of definicion.ahora) completa[nombre] = ahora;
    // Lo que envía el service pisa los defaults (undefined se ignora, igual que en Prisma)
    for (const [nombre, valor] of Object.entries(fila)) if (valor !== undefined) completa[nombre] = valor;
    completa.id = fila.id ?? opciones.id ?? randomUUID();

    const resultado: FilaGuardada = {};
    for (const [nombre, valor] of Object.entries(completa)) resultado[nombre] = aValorSql(valor as Exclude<Valor, undefined>);
    return resultado;
}

// Todas las filas de un mismo INSERT deben tener las mismas columnas
function sqlInsertar(nombreTabla: NombreTabla, filas: FilaGuardada[]): { sql: string; params: unknown[] } {
    const columnas = Object.keys(filas[0]!);
    const marcas = `(${columnas.map(() => "?").join(", ")})`;
    const sql = `INSERT INTO ${tabla(nombreTabla)} (${columnas.map(columna).join(", ")}) VALUES ${filas.map(() => marcas).join(", ")}`;
    const params = filas.flatMap((fila) => columnas.map((nombre) => fila[nombre]));
    return { sql, params };
}

export async function insertar(ejecutor: Ejecutor, nombreTabla: NombreTabla, fila: Fila, opciones: OpcionesEscritura = {}): Promise<FilaGuardada> {
    const completa = completarFila(nombreTabla, fila, opciones);
    const { sql, params } = sqlInsertar(nombreTabla, [completa]);
    await ejecutor.ejecutar(sql, params);
    return completa;
}

// Varias filas en un solo INSERT. Devuelve las filas guardadas (con sus ids), en el mismo orden.
export async function insertarVarias(ejecutor: Ejecutor, nombreTabla: NombreTabla, filas: Fila[], opciones: Omit<OpcionesEscritura, "id"> = {}): Promise<FilaGuardada[]> {
    if (filas.length === 0) return [];
    const completas = filas.map((fila) => completarFila(nombreTabla, fila, opciones));

    // Se normalizan las columnas: una fila sin una columna opcional recibe NULL
    const columnas = [...new Set(completas.flatMap((fila) => Object.keys(fila)))];
    const normalizadas = completas.map((fila) => Object.fromEntries(columnas.map((nombre) => [nombre, fila[nombre] ?? null])) as FilaGuardada);

    // SQLite limita la cantidad de parámetros por sentencia
    const porLote = Math.max(1, Math.floor(900 / columnas.length));
    for (let desde = 0; desde < normalizadas.length; desde += porLote) {
        const { sql, params } = sqlInsertar(nombreTabla, normalizadas.slice(desde, desde + porLote));
        await ejecutor.ejecutar(sql, params);
    }
    return normalizadas;
}

function sqlDonde(donde: Fila): { sql: string; params: unknown[] } {
    const condiciones: string[] = [];
    const params: unknown[] = [];
    for (const [nombre, valor] of Object.entries(donde)) {
        if (valor === undefined) throw new Error(`Condición sin valor: ${nombre}`);
        if (valor === null) condiciones.push(`${columna(nombre)} IS NULL`);
        else {
            condiciones.push(`${columna(nombre)} = ?`);
            params.push(aValorSql(valor));
        }
    }
    if (condiciones.length === 0) throw new Error("Una escritura masiva requiere al menos una condición.");
    return { sql: condiciones.join(" AND "), params };
}

// Actualiza las filas que cumplen todas las condiciones (igualdad). Devuelve los ids de las filas que cambió:
// confirma el efecto con RETURNING, que es lo único confiable sobre las vistas de PowerSync.
export async function actualizarDonde(ejecutor: Ejecutor, nombreTabla: NombreTabla, donde: Fila, cambios: Fila, opciones: Omit<OpcionesEscritura, "id"> = {}): Promise<string[]> {
    tabla(nombreTabla);
    const ahora = opciones.ahora ?? new Date();
    const asignaciones: Fila = {};
    for (const nombre of TABLAS[nombreTabla].actualizadas) asignaciones[nombre] = ahora;
    for (const [nombre, valor] of Object.entries(cambios)) if (valor !== undefined) asignaciones[nombre] = valor;
    if (Object.keys(asignaciones).length === 0) throw new Error("No hay cambios para guardar.");

    const set = Object.keys(asignaciones).map((nombre) => `${columna(nombre)} = ?`).join(", ");
    const condicion = sqlDonde(donde);
    const params = [...Object.values(asignaciones).map((valor) => aValorSql(valor as Exclude<Valor, undefined>)), ...condicion.params];

    const filas = await ejecutor.consultar<{ id: string }>(`UPDATE ${tabla(nombreTabla)} SET ${set} WHERE ${condicion.sql} RETURNING "id"`, params);
    return filas.map((fila) => fila.id);
}

// Devuelve false si no existía una fila con ese id
export async function actualizar(ejecutor: Ejecutor, nombreTabla: NombreTabla, id: string, cambios: Fila, opciones: Omit<OpcionesEscritura, "id"> = {}): Promise<boolean> {
    const afectadas = await actualizarDonde(ejecutor, nombreTabla, { id }, cambios, opciones);
    return afectadas.length === 1;
}

// Devuelve los ids borrados. Las cascadas no existen sobre las vistas: borrar antes las filas hijas (restricciones-locales.md).
export async function eliminarDonde(ejecutor: Ejecutor, nombreTabla: NombreTabla, donde: Fila): Promise<string[]> {
    const condicion = sqlDonde(donde);
    const filas = await ejecutor.consultar<{ id: string }>(`DELETE FROM ${tabla(nombreTabla)} WHERE ${condicion.sql} RETURNING "id"`, condicion.params);
    return filas.map((fila) => fila.id);
}

export async function eliminar(ejecutor: Ejecutor, nombreTabla: NombreTabla, id: string): Promise<boolean> {
    return (await eliminarDonde(ejecutor, nombreTabla, { id })).length === 1;
}

// Borra por una lista de ids (en lotes, por el límite de parámetros). Devuelve los ids que realmente se borraron.
export async function eliminarVarias(ejecutor: Ejecutor, nombreTabla: NombreTabla, ids: string[]): Promise<string[]> {
    const borrados: string[] = [];
    for (let desde = 0; desde < ids.length; desde += 900) {
        const lote = ids.slice(desde, desde + 900);
        const filas = await ejecutor.consultar<{ id: string }>(
            `DELETE FROM ${tabla(nombreTabla)} WHERE "id" IN (${lote.map(() => "?").join(", ")}) RETURNING "id"`,
            lote,
        );
        borrados.push(...filas.map((fila) => fila.id));
    }
    return borrados;
}

// Actualiza por una lista de ids (en lotes). Devuelve los ids que realmente cambió.
export async function actualizarVarias(ejecutor: Ejecutor, nombreTabla: NombreTabla, ids: string[], cambios: Fila, opciones: Omit<OpcionesEscritura, "id"> = {}): Promise<string[]> {
    tabla(nombreTabla);
    const ahora = opciones.ahora ?? new Date();
    const asignaciones: Fila = {};
    for (const nombre of TABLAS[nombreTabla].actualizadas) asignaciones[nombre] = ahora;
    for (const [nombre, valor] of Object.entries(cambios)) if (valor !== undefined) asignaciones[nombre] = valor;
    if (Object.keys(asignaciones).length === 0) throw new Error("No hay cambios para guardar.");

    const set = Object.keys(asignaciones).map((nombre) => `${columna(nombre)} = ?`).join(", ");
    const valores = Object.values(asignaciones).map((valor) => aValorSql(valor as Exclude<Valor, undefined>));

    const cambiados: string[] = [];
    for (let desde = 0; desde < ids.length; desde += 800) {
        const lote = ids.slice(desde, desde + 800);
        const filas = await ejecutor.consultar<{ id: string }>(
            `UPDATE ${tabla(nombreTabla)} SET ${set} WHERE "id" IN (${lote.map(() => "?").join(", ")}) RETURNING "id"`,
            [...valores, ...lote],
        );
        cambiados.push(...filas.map((fila) => fila.id));
    }
    return cambiados;
}

// Una escritura que choca con una restricción de unicidad (por ejemplo, otra request creó la misma fila en simultáneo).
// Reconoce el error de SQLite sea cual sea la capa que lo envuelva (Prisma raw, better-sqlite3 o el SDK de PowerSync).
export function esViolacionDeUnicidad(error: unknown): boolean {
    const texto = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    return /UNIQUE constraint failed|SQLITE_CONSTRAINT_(UNIQUE|PRIMARYKEY)/i.test(texto);
}
