//backend/prisma/seed-duplicados.ts
// Arma una COPIA de la base de desarrollo con Personas de DNI repetido, para probar la pantalla de fusión
// (Administración > Personas duplicadas). La base real no se toca: el @unique de Persona.dni impide crear duplicados
// y por eso la copia se hace sin ese índice (así queda la base cuando llegan duplicados por sincronización).
//
// Uso (desde backend, con la base ya sembrada):  npm run prisma:seed-duplicados
// Después, levantar el backend contra la copia:   DATABASE_URL=file:./dev-duplicados.db npm run dev
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import "dotenv/config";

type Bd = Database.Database;

// Mismo formato que escribe Prisma con el adapter de better-sqlite3
const fecha = (iso: string) => new Date(iso).toISOString().replace("Z", "+00:00");

export type ResumenEscenario = {
    varianteId: string;
    stockAntes: number;
    unidadesDeLaCompraPresencial: number;
    dnis: { lucia: string; marcos: string };
};

const DNI_LUCIA = "30111222";
const DNI_MARCOS = "30333444";

export function crearEscenarioDuplicados(bd: Bd): ResumenEscenario {
    const distancias = bd
        .prepare(`SELECT idCarrera, idDistancia, precioDistancia FROM DistanciaCarrera ORDER BY idCarrera, idDistancia`)
        .all() as { idCarrera: string; idDistancia: string; precioDistancia: number }[];
    const carreraA = distancias[0];
    const carreraB = distancias.find((d) => d.idCarrera !== carreraA?.idCarrera);
    if (!carreraA || !carreraB) throw new Error("Hacen falta al menos dos carreras con distancias: corré primero `npm run prisma:seed`.");

    const usuario = bd.prepare(`SELECT id FROM Usuario ORDER BY (email = 'admin@cap.test') DESC LIMIT 1`).get() as { id: string } | undefined;
    const variante = bd.prepare(`SELECT id, stock FROM ProductoVariante LIMIT 1`).get() as { id: string; stock: number } | undefined;
    if (!usuario || !variante) throw new Error("Faltan usuarios o productos: corré primero `npm run prisma:seed`.");

    bd.transaction(() => {
        // La base queda como una que recibió duplicados por sincronización: sin el índice único
        bd.exec(`DROP INDEX IF EXISTS "Persona_dni_key"`);

        const persona = (id: string, dni: string, nombre: string, apellido: string, creada: string) =>
            bd.prepare(`INSERT INTO Persona (id, dni, nombre, apellido, telefono, fechaHoraCreacion, fechaHoraModificacion) VALUES (?, ?, ?, ?, ?, ?, ?)`)
                .run(id, dni, nombre, apellido, "2210000000", fecha(creada), fecha(creada));
        const corredor = (id: string, personaId: string, contactoId: string, nacimiento: string, sexo: "Femenino" | "Masculino") =>
            bd.prepare(`INSERT INTO Corredor (id, fechaNacimiento, sexo, contactoEmergenciaId, personaId) VALUES (?, ?, ?, ?, ?)`)
                .run(id, fecha(nacimiento), sexo, contactoId, personaId);
        const compra = (id: string, monto: number, metodo: "Pago_virtual" | "Pago_presencial", creada: string) =>
            bd.prepare(`INSERT INTO Compra (id, montoTotal, estado, metodoPago, usuarioId, fechaHoraCreacion, fechaHoraModificacion) VALUES (?, ?, 'Pagada', ?, ?, ?, ?)`)
                .run(id, monto, metodo, usuario.id, fecha(creada), fecha(creada));
        const detalleInscripcion = (id: string, compraId: string, monto: number, creada: string) =>
            bd.prepare(`INSERT INTO DetalleCompra (id, tipo, descripcion, monto, cantidad, idCompra, fechaHoraCreacion, fechaHoraModificacion) VALUES (?, 'Inscripcion', 'Inscripción', ?, 1, ?, ?, ?)`)
                .run(id, monto, compraId, fecha(creada), fecha(creada));
        const inscripcion = (id: string, detalleId: string, corredorId: string, carrera: { idCarrera: string; idDistancia: string }, creada: string) =>
            bd.prepare(`INSERT INTO Inscripcion (id, estado, idDetalleCompra, idCorredor, idCarrera, idDistancia, fechaHoraCreacion, fechaHoraModificacion) VALUES (?, 'Pagada', ?, ?, ?, ?, ?, ?)`)
                .run(id, detalleId, corredorId, carrera.idCarrera, carrera.idDistancia, fecha(creada), fecha(creada));

        // ---- Caso 1: Lucía Gómez, inscripta dos veces en la misma carrera (una web y una presencial con remera) ----
        const contacto = randomUUID();
        persona(contacto, "30999001", "Contacto", "De Lucía", "2026-11-01T10:00:00Z");

        const luciaAntigua = randomUUID();
        const luciaNueva = randomUUID();
        persona(luciaAntigua, DNI_LUCIA, "Lucía", "Gómez", "2026-11-01T10:00:00Z");
        persona(luciaNueva, DNI_LUCIA, "Lucía", "Gómez", "2026-11-20T15:00:00Z");

        const corredorAntiguo = randomUUID();
        const corredorNuevo = randomUUID();
        corredor(corredorAntiguo, luciaAntigua, contacto, "1990-05-10T00:00:00Z", "Femenino");
        corredor(corredorNuevo, luciaNueva, contacto, "1990-05-10T00:00:00Z", "Femenino");

        // Inscripción web (la del corredor antiguo)
        const compraWeb = randomUUID();
        const detalleWeb = randomUUID();
        compra(compraWeb, carreraA.precioDistancia, "Pago_virtual", "2026-11-01T10:05:00Z");
        detalleInscripcion(detalleWeb, compraWeb, carreraA.precioDistancia, "2026-11-01T10:05:00Z");
        inscripcion(randomUUID(), detalleWeb, corredorAntiguo, carreraA, "2026-11-01T10:05:00Z");

        // Inscripción presencial a la misma carrera, con 2 remeras: al descartarla se anula la compra y vuelve el stock
        const compraPresencial = randomUUID();
        const detallePresencial = randomUUID();
        compra(compraPresencial, carreraA.precioDistancia + 2 * 100, "Pago_presencial", "2026-11-20T15:05:00Z");
        detalleInscripcion(detallePresencial, compraPresencial, carreraA.precioDistancia, "2026-11-20T15:05:00Z");
        bd.prepare(`INSERT INTO DetalleCompra (id, tipo, descripcion, monto, cantidad, idCompra, idDetalleProducto, fechaHoraCreacion, fechaHoraModificacion) VALUES (?, 'Producto', 'Remera', 100, 2, ?, ?, ?, ?)`)
            .run(randomUUID(), compraPresencial, variante.id, fecha("2026-11-20T15:05:00Z"), fecha("2026-11-20T15:05:00Z"));
        inscripcion(randomUUID(), detallePresencial, corredorNuevo, carreraA, "2026-11-20T15:05:00Z");
        bd.prepare(`UPDATE ProductoVariante SET stock = stock - 2 WHERE id = ?`).run(variante.id);

        // Inscripción del corredor nuevo a otra carrera: no se repite, solo se repunta
        const compraB = randomUUID();
        const detalleB = randomUUID();
        compra(compraB, carreraB.precioDistancia, "Pago_presencial", "2026-11-20T15:10:00Z");
        detalleInscripcion(detalleB, compraB, carreraB.precioDistancia, "2026-11-20T15:10:00Z");
        inscripcion(randomUUID(), detalleB, corredorNuevo, carreraB, "2026-11-20T15:10:00Z");

        // ---- Caso 2: Marcos Díaz, duplicado que solo es contacto de emergencia de otro corredor ----
        const marcosAntiguo = randomUUID();
        const marcosNuevo = randomUUID();
        persona(marcosAntiguo, DNI_MARCOS, "Marcos", "Díaz", "2026-11-02T09:00:00Z");
        persona(marcosNuevo, DNI_MARCOS, "Marcos", "Díaz", "2026-11-21T09:00:00Z");

        const pedro = randomUUID();
        persona(pedro, "30555666", "Pedro", "Ruiz", "2026-11-21T09:30:00Z");
        corredor(randomUUID(), pedro, marcosNuevo, "1985-03-02T00:00:00Z", "Masculino");
    })();

    // El stock de la variante ya incluye el descuento de las 2 remeras de la compra presencial
    const stockDespues = (bd.prepare(`SELECT stock FROM ProductoVariante WHERE id = ?`).get(variante.id) as { stock: number }).stock;
    return {
        varianteId: variante.id,
        stockAntes: stockDespues,
        unidadesDeLaCompraPresencial: 2,
        dnis: { lucia: DNI_LUCIA, marcos: DNI_MARCOS },
    };
}

function rutaDeLaBase(): string {
    const url = process.env.DATABASE_URL || "file:./dev.db";
    if (!url.startsWith("file:")) throw new Error(`DATABASE_URL no es un archivo SQLite: ${url}`);
    return path.resolve(process.cwd(), url.slice("file:".length));
}

function main() {
    const origen = rutaDeLaBase();
    if (!existsSync(origen)) throw new Error(`No existe la base ${origen}: corré primero las migraciones y \`npm run prisma:seed\`.`);

    const destino = path.join(path.dirname(origen), "dev-duplicados.db");
    for (const sufijo of ["", "-wal", "-shm"]) rmSync(destino + sufijo, { force: true });

    // Se cierra el WAL de la base real antes de copiarla, para que la copia tenga todo lo escrito
    const real = new Database(origen);
    real.pragma("wal_checkpoint(TRUNCATE)");
    real.close();
    copyFileSync(origen, destino);

    const copia = new Database(destino);
    const resumen = crearEscenarioDuplicados(copia);
    copia.close();

    console.log(`Base de prueba creada: ${destino}`);
    console.log(`  DNI ${resumen.dnis.lucia}: dos inscripciones en la misma carrera (una presencial con 2 remeras) y otra en una carrera distinta.`);
    console.log(`  DNI ${resumen.dnis.marcos}: duplicado que solo es contacto de emergencia de Pedro Ruiz.`);
    console.log(`  Stock de la variante ${resumen.varianteId} antes de fusionar: ${resumen.stockAntes} (tiene que subir ${resumen.unidadesDeLaCompraPresencial} si se descarta la presencial).`);
    console.log("");
    console.log("Levantá el backend contra la copia:");
    console.log("  bash/Git Bash:  DATABASE_URL=file:./dev-duplicados.db npm run dev");
    console.log('  PowerShell:     $env:DATABASE_URL="file:./dev-duplicados.db"; npm run dev');
}

if (require.main === module) main();