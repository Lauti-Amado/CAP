//backend/tests/seedDuplicados.test.ts
// Verifica que el escenario de prisma/seed-duplicados.ts sea coherente con el esquema real (claves foráneas incluidas)
// y que la fusión lo resuelva de punta a punta: si el esquema cambia y el script queda viejo, este test avisa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { crearEscenarioDuplicados } from "../prisma/seed-duplicados";
import type { Ejecutor } from "../src/db/escritura";
import { planificarFusion, type InscripcionResumen, type PersonaResumen } from "../src/rules/fusionPersonas.rules";
import { ejecutarFusion } from "../src/utils/ejecutarFusion.util";

type Bd = Database.Database;

function baseSembrada(): Bd {
    const bd = new Database(":memory:");
    const dir = path.resolve(__dirname, "..", "prisma", "migrations");
    for (const nombre of readdirSync(dir).filter((n) => /^\d+_/.test(n)).sort()) {
        bd.exec(readFileSync(path.join(dir, nombre, "migration.sql"), "utf8"));
    }
    const f = "2026-10-01T00:00:00.000+00:00";
    bd.exec(`
        INSERT INTO Localidad (id, nombre, codigoPostal) VALUES ('loc', 'La Plata', '1900');
        INSERT INTO Lugar (id, nombre, localidadId) VALUES ('lug', 'Paseo del Bosque', 'loc');
        INSERT INTO Distancia (id, kilometraje, tipoDistancia) VALUES ('d10', 10, 'Competitiva');
        INSERT INTO Carrera (id, nombre, fechaHoraCarrera, fechaHoraEntregaKits, imagenUrl, descripcion, participantesMaximos, lugarId, estado, fechaHoraCreacion, fechaHoraModificacion)
            VALUES ('carA', 'Carrera A', '2027-03-19T08:00:00.000+00:00', '2027-03-18T08:00:00.000+00:00', 'x', 'x', 100, 'lug', 'Activa', '${f}', '${f}'),
                   ('carB', 'Carrera B', '2027-06-22T08:00:00.000+00:00', '2027-06-21T08:00:00.000+00:00', 'x', 'x', 100, 'lug', 'Activa', '${f}', '${f}');
        INSERT INTO DistanciaCarrera (id, precioDistancia, idCarrera, idDistancia) VALUES ('dcA', 5000, 'carA', 'd10'), ('dcB', 6000, 'carB', 'd10');
        INSERT INTO Persona (id, dni, nombre, apellido, telefono, fechaHoraCreacion, fechaHoraModificacion) VALUES ('admin', '21212121', 'Admin', 'Cap', '1', '${f}', '${f}');
        INSERT INTO Usuario (id, email, passwordHash, personaId, fechaHoraCreacion, fechaHoraModificacion) VALUES ('uAdmin', 'admin@cap.test', 'x', 'admin', '${f}', '${f}');
        INSERT INTO Producto (id, nombreProducto, imagenUrl, fechaHoraModificacion) VALUES ('prod', 'Remera', '', '2026-01-01T00:00:00.000Z');
        INSERT INTO ProductoVariante (id, nombreVariante, precio, stock, idProducto, fechaHoraModificacion) VALUES ('var', 'Talle M', 100, 50, 'prod', '2026-01-01T00:00:00.000Z');
    `);
    return bd;
}

const ejecutorSobre = (bd: Bd): Ejecutor => ({
    async ejecutar(sql, params) {
        return bd.prepare(sql).run(...(params as never[])).changes;
    },
    async consultar<T>(sql: string, params: unknown[]) {
        return bd.prepare(sql).all(...(params as never[])) as T[];
    },
});

// Lo mismo que arma cargarResumenPersona, pero leyendo con SQL
function resumen(bd: Bd, personaId: string): PersonaResumen {
    const usuario = bd.prepare(`SELECT id FROM Usuario WHERE personaId = ?`).get(personaId) as { id: string } | undefined;
    const corredor = bd.prepare(`SELECT id FROM Corredor WHERE personaId = ?`).get(personaId) as { id: string } | undefined;
    const inscripciones = corredor
        ? (bd.prepare(`SELECT i.id, i.idCarrera, i.estado, c.id AS compraId, c.estado AS compraEstado, c.metodoPago FROM Inscripcion i
                       JOIN DetalleCompra d ON d.id = i.idDetalleCompra JOIN Compra c ON c.id = d.idCompra WHERE i.idCorredor = ?`)
              .all(corredor.id) as { id: string; idCarrera: string; estado: string; compraId: string; compraEstado: string; metodoPago: string }[])
        : [];
    return {
        id: personaId,
        usuarioId: usuario?.id ?? null,
        corredor: corredor === undefined ? null : {
            id: corredor.id,
            afiliacionId: null,
            aptosMedicosIds: [],
            inscripciones: inscripciones.map((i): InscripcionResumen => ({
                id: i.id,
                idCarrera: i.idCarrera,
                estado: i.estado as InscripcionResumen["estado"],
                tieneEntregaKit: false,
                tieneClasificacion: false,
                tieneCertificado: false,
                compra: {
                    id: i.compraId,
                    estado: i.compraEstado as never,
                    metodoPago: i.metodoPago as never,
                    productos: (bd.prepare(`SELECT idDetalleProducto AS varianteId, cantidad FROM DetalleCompra WHERE idCompra = ? AND idDetalleProducto IS NOT NULL`)
                        .all(i.compraId) as { varianteId: string; cantidad: number }[]),
                },
            })),
        },
        contactoDeCorredoresIds: (bd.prepare(`SELECT id FROM Corredor WHERE contactoEmergenciaId = ?`).all(personaId) as { id: string }[]).map((c) => c.id),
    };
}

const personasConDni = (bd: Bd, dni: string) =>
    (bd.prepare(`SELECT id FROM Persona WHERE dni = ? ORDER BY fechaHoraCreacion`).all(dni) as { id: string }[]).map((p) => p.id);

test("el escenario respeta las claves foráneas y deja dos DNI duplicados", () => {
    const bd = baseSembrada();
    const info = crearEscenarioDuplicados(bd);

    assert.deepEqual(bd.pragma("foreign_key_check"), []);
    assert.equal(personasConDni(bd, info.dnis.lucia).length, 2);
    assert.equal(personasConDni(bd, info.dnis.marcos).length, 2);
    assert.equal((bd.prepare(`SELECT stock FROM ProductoVariante WHERE id = 'var'`).get() as { stock: number }).stock, 48);
});

test("la fusión de Lucía exige elegir la inscripción repetida y, al elegir, anula la compra presencial y repone el stock", async () => {
    const bd = baseSembrada();
    const info = crearEscenarioDuplicados(bd);
    const [antigua, nueva] = personasConDni(bd, info.dnis.lucia) as [string, string];

    const sinResolver = planificarFusion(resumen(bd, antigua), resumen(bd, nueva));
    const conflicto = sinResolver.find((o) => o.tipo === "conflicto");
    assert.equal(conflicto?.tipo === "conflicto" && conflicto.motivo, "INSCRIPCION_REPETIDA_EN_CARRERA");
    assert.equal(conflicto?.tipo === "conflicto" && conflicto.detalle.idCarrera, "carA");

    // Se conserva la inscripción web (la de la Persona antigua): se descarta la presencial
    const plan = planificarFusion(resumen(bd, antigua), resumen(bd, nueva), { carA: "canonica" });
    await ejecutarFusion(ejecutorSobre(bd), plan, "uAdmin", new Date("2026-12-02T12:00:00.000Z"));

    assert.deepEqual(bd.pragma("foreign_key_check"), []);
    assert.equal(personasConDni(bd, info.dnis.lucia).length, 1);
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM Inscripcion WHERE idCarrera = 'carA'`).get() as { n: number }).n, 1);
    assert.equal((bd.prepare(`SELECT stock FROM ProductoVariante WHERE id = 'var'`).get() as { stock: number }).stock, 50);
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM Compra WHERE estado = 'Anulada'`).get() as { n: number }).n, 1);
    // La inscripción a la otra carrera pasó al corredor de la Persona que se conserva
    const corredor = (bd.prepare(`SELECT id FROM Corredor WHERE personaId = ?`).get(antigua) as { id: string }).id;
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM Inscripcion WHERE idCorredor = ?`).get(corredor) as { n: number }).n, 2);
    assert.equal((bd.prepare(`SELECT COUNT(*) AS n FROM RegistroModificacion WHERE entidad = 'Inscripcion' AND usuarioId = 'uAdmin'`).get() as { n: number }).n, 1);
});

test("la fusión de Marcos repunta el contacto de emergencia de Pedro y elimina el duplicado", async () => {
    const bd = baseSembrada();
    const info = crearEscenarioDuplicados(bd);
    const [antiguo, nuevo] = personasConDni(bd, info.dnis.marcos) as [string, string];

    const plan = planificarFusion(resumen(bd, antiguo), resumen(bd, nuevo));
    assert.equal(plan.some((o) => o.tipo === "conflicto"), false);
    await ejecutarFusion(ejecutorSobre(bd), plan, "uAdmin");

    assert.deepEqual(bd.pragma("foreign_key_check"), []);
    assert.deepEqual(personasConDni(bd, info.dnis.marcos), [antiguo]);
    assert.equal((bd.prepare(`SELECT contactoEmergenciaId AS c FROM Corredor WHERE personaId IN (SELECT id FROM Persona WHERE dni = '30555666')`).get() as { c: string }).c, antiguo);
});