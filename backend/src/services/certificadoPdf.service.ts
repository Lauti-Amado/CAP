//backend/src/services/certificadoPdf.service.ts
// Arma el PDF del certificado con el mismo diseño que la vista previa del frontend (components/certificados/CertificateCanvas.tsx).
// La hoja mide 840x594 (A4 apaisado) y todas las medidas de acá son las de esa vista previa.
import PDFDocument from "pdfkit";
import type { BloqueCertificado } from "../validations/plantillaCertificado.validations";

const HOJA_ANCHO = 840;
const HOJA_ALTO = 594;
const A4_APAISADO: [number, number] = [841.89, 595.28];
const TINTA = "#1f2937";
const TAMANOS = { chico: 14, mediano: 18, grande: 26 } as const;
const FIRMA_ESCALA = 0.5; // el trazo se dibujó en una caja de 300x120 y se muestra en 150x60

export type PlantillaPdf = {
    colorPrimario: string;
    colorSecundario: string;
    colorFondo: string;
    fuente: string;
    esquinasRedondeadas: boolean;
    marcaDeAgua: boolean;
    textoMarcaDeAgua: string;
    bloques: BloqueCertificado[];
};

export type DatosCertificado = {
    nombre: string;
    carrera: string;
    distancia: string;
    puesto: string;
    tiempo: string;
};

// La que usa el frontend cuando se crea una plantilla nueva (certificateData.ts)
export const PLANTILLA_POR_DEFECTO: PlantillaPdf = {
    colorPrimario: "#175f35",
    colorSecundario: "#20bf63",
    colorFondo: "#ffffff",
    fuente: "Arial, Helvetica, sans-serif",
    esquinasRedondeadas: true,
    marcaDeAgua: false,
    textoMarcaDeAgua: "CAP",
    bloques: [],
};

type Doc = PDFKit.PDFDocument;

//El PDF solo trae Helvetica y Times: cada fuente del editor se dibuja con la más parecida
function fuentePdf(familia: string, negrita = false, cursiva = false): string {
    const conSerif = /georgia|times|brush|script|cursive/i.test(familia);
    const italica = cursiva || /brush|script|cursive/i.test(familia);
    if (conSerif) return `Times-${negrita && italica ? "BoldItalic" : negrita ? "Bold" : italica ? "Italic" : "Roman"}`;
    return `Helvetica${negrita && italica ? "-BoldOblique" : negrita ? "-Bold" : italica ? "-Oblique" : ""}`;
}

function reemplazarCampos(texto: string, datos: DatosCertificado): string {
    return texto.replace(/\{\{(\w+)\}\}/g, (token, campo: string) => (campo in datos ? datos[campo as keyof DatosCertificado] : token));
}

function rectangulo(doc: Doc, margen: number, radio: number) {
    const lado = (ancho: number) => ancho - margen * 2;
    if (radio > 0) doc.roundedRect(margen, margen, lado(HOJA_ANCHO), lado(HOJA_ALTO), radio);
    else doc.rect(margen, margen, lado(HOJA_ANCHO), lado(HOJA_ALTO));
}

//Texto de una línea, centrado en la hoja. Si no entra en el ancho, achica la letra
function lineaCentrada(doc: Doc, texto: string, y: number, opciones: { fuente: string; tamano: number; color: string; espaciado?: number; opacidad?: number; ancho?: number }) {
    const ancho = opciones.ancho ?? 688;
    let tamano = opciones.tamano;
    const espaciado = (t: number) => (opciones.espaciado ?? 0) * t;
    doc.font(opciones.fuente);
    while (tamano > 10 && doc.fontSize(tamano).widthOfString(texto, { characterSpacing: espaciado(tamano) }) > ancho) tamano--;

    const medida = doc.widthOfString(texto, { characterSpacing: espaciado(tamano) }) - espaciado(tamano);
    doc.fillColor(opciones.color, opciones.opacidad ?? 1)
        .text(texto, (HOJA_ANCHO - medida) / 2, y, { lineBreak: false, characterSpacing: espaciado(tamano) });
    return tamano;
}

//Párrafo centrado con partes en negrita. Se arma a mano porque pdfkit desalinea el texto centrado cuando cambia la fuente
function parrafoCentrado(
    doc: Doc,
    partes: [string, boolean][],
    opciones: { y: number; ancho: number; tamano: number; altoLinea: number; normal: string; negrita: string },
) {
    const palabras = partes.flatMap(([texto, enNegrita]) =>
        // Los datos en negrita no se cortan ("10 km" queda junto)
        (enNegrita ? [texto] : texto.split(/(?<= )/)).filter(Boolean).map((palabra) => ({ palabra, fuente: enNegrita ? opciones.negrita : opciones.normal })),
    );
    const medir = (p: { palabra: string; fuente: string }) => doc.font(p.fuente).fontSize(opciones.tamano).widthOfString(p.palabra);

    const lineas: (typeof palabras)[] = [[]];
    let ocupado = 0;
    for (const p of palabras) {
        const ancho = medir(p);
        if (ocupado + ancho > opciones.ancho && lineas[lineas.length - 1].length > 0) {
            lineas.push([]);
            ocupado = 0;
        }
        lineas[lineas.length - 1].push(p);
        ocupado += ancho;
    }

    lineas.forEach((linea, i) => {
        const ultima = linea.length - 1;
        const sinEspacioFinal = linea.map((p, j) => (j === ultima ? { ...p, palabra: p.palabra.trimEnd() } : p));
        const total = sinEspacioFinal.reduce((suma, p) => suma + medir(p), 0);
        let x = (HOJA_ANCHO - total) / 2;
        for (const p of sinEspacioFinal) {
            doc.font(p.fuente).fontSize(opciones.tamano).fillColor(TINTA, 1)
                .text(p.palabra, x, opciones.y + i * opciones.altoLinea, { lineBreak: false });
            x += medir(p);
        }
    });
}

function dibujarFirma(doc: Doc, bloque: Extract<BloqueCertificado, { tipo: "firma" }>, x: number, ancho: number, abajo: number, plantilla: PlantillaPdf) {
    const alto = 60 + 4 + 20 + 17;
    const arriba = abajo - alto;

    if (bloque.trazo) {
        doc.save()
            .translate(x + (ancho - 150) / 2, arriba)
            .scale(FIRMA_ESCALA)
            .path(bloque.trazo)
            .lineWidth(3).lineCap("round").lineJoin("round")
            .stroke(TINTA)
            .restore();
    }

    doc.moveTo(x, arriba + 60).lineTo(x + ancho, arriba + 60).lineWidth(1.5).stroke(plantilla.colorPrimario);
    doc.font("Helvetica-Bold").fontSize(15).fillColor(TINTA, 1)
        .text(bloque.nombre, x, arriba + 66, { width: ancho, align: "center", lineBreak: false, ellipsis: true });
    doc.font("Helvetica").fontSize(13).fillColor(TINTA, 0.75)
        .text(bloque.cargo, x, arriba + 86, { width: ancho, align: "center", lineBreak: false, ellipsis: true });
}

function dibujarTexto(doc: Doc, bloque: Extract<BloqueCertificado, { tipo: "texto" }>, x: number, ancho: number, abajo: number, plantilla: PlantillaPdf, datos: DatosCertificado) {
    const color = bloque.color === "primario" ? plantilla.colorPrimario : bloque.color === "secundario" ? plantilla.colorSecundario : TINTA;
    const texto = reemplazarCampos(bloque.texto, datos);
    const opciones = { width: ancho, align: "center" as const, lineGap: TAMANOS[bloque.tamano] * 0.1 };

    doc.font(fuentePdf(bloque.fuente, bloque.negrita, bloque.cursiva)).fontSize(TAMANOS[bloque.tamano]);
    const alto = doc.heightOfString(texto, opciones);
    doc.fillColor(color, 1).text(texto, x, abajo - alto, opciones);
}

//Los bloques del pie se reparten a lo ancho y quedan apoyados sobre el borde de abajo, como en la vista previa
function dibujarPie(doc: Doc, plantilla: PlantillaPdf, datos: DatosCertificado) {
    const bloques = plantilla.bloques;
    if (bloques.length === 0) return;

    const izquierda = 32 + 44;
    const disponible = HOJA_ANCHO - izquierda * 2;
    const separacion = 18;
    const parejo = (disponible - separacion * (bloques.length - 1)) / bloques.length;
    const anchos = bloques.map((b) => Math.min(b.tipo === "firma" ? 220 : 260, parejo));
    const libre = disponible - anchos.reduce((total, a) => total + a, 0);
    const espacio = libre / (bloques.length + 1);
    const abajo = HOJA_ALTO - 32 - 26;

    let x = izquierda + espacio;
    bloques.forEach((bloque, i) => {
        if (bloque.tipo === "firma") dibujarFirma(doc, bloque, x, anchos[i], abajo, plantilla);
        else dibujarTexto(doc, bloque, x, anchos[i], abajo, plantilla, datos);
        x += anchos[i] + espacio;
    });
}

function dibujar(doc: Doc, plantilla: PlantillaPdf, datos: DatosCertificado) {
    const radio = plantilla.esquinasRedondeadas ? 16 : 0;
    const normal = fuentePdf(plantilla.fuente);
    const negrita = fuentePdf(plantilla.fuente, true);

    rectangulo(doc, 0, 0);
    doc.fill(plantilla.colorFondo);

    if (plantilla.marcaDeAgua) {
        const marca = plantilla.textoMarcaDeAgua.trim() || "CAP";
        const tamano = Math.max(46, Math.min(170, 980 / Math.max(marca.length, 1)));
        doc.save().rotate(-24, { origin: [HOJA_ANCHO / 2, HOJA_ALTO / 2] });
        lineaCentrada(doc, marca, HOJA_ALTO / 2 - tamano * 0.4, {
            fuente: negrita, tamano, color: plantilla.colorPrimario, espaciado: 0.06, opacidad: 0.08, ancho: 2000,
        });
        doc.restore();
    }

    rectangulo(doc, 22, radio ? radio - 4 : 0);
    doc.lineWidth(4).stroke(plantilla.colorSecundario);
    rectangulo(doc, 32.75, radio ? radio - 8 : 0);
    doc.lineWidth(1.5).strokeOpacity(0.55).stroke(plantilla.colorSecundario);
    doc.strokeOpacity(1);

    lineaCentrada(doc, "CERTIFICADO", 64, { fuente: negrita, tamano: 34, color: plantilla.colorPrimario, espaciado: 0.08 });
    lineaCentrada(doc, "DE PARTICIPACIÓN", 106, { fuente: normal, tamano: 15, color: plantilla.colorPrimario, espaciado: 0.32, opacidad: 0.85 });
    doc.roundedRect(HOJA_ANCHO / 2 - 35, 136, 70, 3, 1.5).fill(plantilla.colorSecundario);

    lineaCentrada(doc, "Se otorga el presente reconocimiento a", 157, { fuente: normal, tamano: 16, color: TINTA });
    lineaCentrada(doc, datos.nombre, 186, { fuente: negrita, tamano: 38, color: plantilla.colorPrimario });
    doc.rect(HOJA_ANCHO / 2 - 150, 233, 300, 1.5).fillOpacity(0.45).fill(plantilla.colorPrimario).fillOpacity(1);

    parrafoCentrado(doc, [
        ["Por haber completado la carrera ", false], [datos.carrera, true],
        [" en la distancia de ", false], [datos.distancia, true],
        [", con el puesto ", false], [datos.puesto, true],
        [" y un tiempo de ", false], [datos.tiempo, true],
        [".", false],
    ], { y: 256, ancho: 620, tamano: 17, altoLinea: 32, normal, negrita });

    dibujarPie(doc, plantilla, datos);
}

export function generarCertificadoPdf(plantilla: PlantillaPdf, datos: DatosCertificado): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: A4_APAISADO,
            margin: 0,
            info: { Title: `Certificado - ${datos.carrera}`, Author: "Círculo de Atletas Veteranos Platense" },
        });
        const partes: Buffer[] = [];
        doc.on("data", (parte: Buffer) => partes.push(parte));
        doc.on("end", () => resolve(Buffer.concat(partes)));
        doc.on("error", reject);

        doc.scale(A4_APAISADO[0] / HOJA_ANCHO);
        dibujar(doc, plantilla, datos);
        doc.end();
    });
}

//Nombre del adjunto, sin caracteres que Windows no acepta en un archivo
export function nombreArchivoCertificado(datos: DatosCertificado): string {
    const limpio = (texto: string) => texto.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, "_");
    return `Certificado_${limpio(datos.carrera)}_${limpio(datos.nombre)}.pdf`;
}