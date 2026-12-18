//backend/src/validations/plantillaCertificado.validations.ts
import { z } from "zod";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Debe ser un color hexadecimal (#RRGGBB)");

export const MAX_BLOQUES_CERTIFICADO = 4;

// Firma dibujada a mano: el trazo se guarda como path SVG (solo comandos M/L y números) dentro de una caja de 300x120
const bloqueFirma = z.object({
    id: z.string().trim().min(1).max(40),
    tipo: z.literal("firma"),
    trazo: z.string().max(10000).regex(/^[ML0-9\s.,-]*$/, "Trazo inválido"),
    nombre: z.string().trim().max(60),
    cargo: z.string().trim().max(60),
});

const bloqueTexto = z.object({
    id: z.string().trim().min(1).max(40),
    tipo: z.literal("texto"),
    texto: z.string().trim().min(1).max(120),
    fuente: z.string().trim().min(1).max(100),
    tamano: z.enum(["chico", "mediano", "grande"]),
    negrita: z.boolean(),
    cursiva: z.boolean(),
    color: z.enum(["primario", "secundario", "oscuro"]),
});

export const bloqueCertificadoSchema = z.discriminatedUnion("tipo", [bloqueFirma, bloqueTexto]);
export type BloqueCertificado = z.infer<typeof bloqueCertificadoSchema>;

export const plantillaCertificadoSchema = z.object({
    nombre: z.string().trim().min(1).max(100),
    colorPrimario: color,
    colorSecundario: color,
    colorFondo: color,
    fuente: z.string().trim().min(1).max(100),
    esquinasRedondeadas: z.boolean(),
    sombras: z.boolean(),
    marcaDeAgua: z.boolean(),
    textoMarcaDeAgua: z.string().trim().min(1).max(30).default("CAP"),
    bloques: z.array(bloqueCertificadoSchema).max(MAX_BLOQUES_CERTIFICADO).default([]),
});

/** Lo que llega del cliente (textoMarcaDeAgua y bloques son opcionales) */
export type EntradaPlantillaCertificado = z.input<typeof plantillaCertificadoSchema>;
export type DatosPlantillaCertificado = z.infer<typeof plantillaCertificadoSchema>;

/** Lee la columna `bloques` (JSON). Un valor ilegible no debe romper el listado: se interpreta como sin bloques */
export function leerBloques(json: string): BloqueCertificado[] {
    try {
        const resultado = z.array(bloqueCertificadoSchema).safeParse(JSON.parse(json));
        return resultado.success ? resultado.data : [];
    } catch {
        return [];
    }
}