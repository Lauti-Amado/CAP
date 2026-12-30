//backend/tests/fusionSentencias.rules.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { planificarFusion, type CompraResumen, type OperacionFusion, type PersonaResumen } from "../src/rules/fusionPersonas.rules";
import { aSentencias } from "../src/rules/fusionSentencias.rules";
import type { Ejecutor } from "../src/db/escritura";
import { ejecutarSentencias } from "../src/utils/ejecutarSentencias.util";
import { ejecutarFusion } from "../src/utils/ejecutarFusion.util";

const AHORA = new Date("2026-11-26T12:00:00.000Z");
const AHORA_TEXTO = "2026-11-26T12:00:00.000+00:00"; // mismo formato que db/escritura.ts

test("repuntar una tabla sin fechaHoraModificacion", () => {
    const [sentencia] = aSentencias(
        [{ tipo: "repuntar", tabla: "Corredor", campo: "contactoEmergenciaId", id: "X", hacia: "C" }],
        AHORA
    );
    assert.equal(sentencia.sql, `UPDATE "Corredor" SET "contactoEmergenciaId" = ? WHERE "id" = ? RETURNING "id"`);
    assert.deepEqual(sentencia.params, ["C", "X"]);
});

test("repuntar Usuario e Inscripcion completa fechaHoraModificacion", () => {
    const sentencias = aSentencias(
        [
            { tipo: "repuntar", tabla: "Usuario", campo: "personaId", id: "uD", hacia: "C" },
            { tipo: "repuntar", tabla: "Inscripcion", campo: "idCorredor", id: "i2", hacia: "kC" },
        ],
        AHORA
    );
    assert.equal(sentencias[0].sql, `UPDATE "Usuario" SET "personaId" = ?, "fechaHoraModificacion" = ? WHERE "id" = ? RETURNING "id"`);
    assert.deepEqual(sentencias[0].params, ["C", AHORA_TEXTO, "uD"]);
    assert.deepEqual(sentencias[1].params, ["kC", AHORA_TEXTO, "i2"]);
});

test("AptoMedico y Afiliacion no llevan fechaHoraModificacion", () => {
    const sentencias = aSentencias(
        [
            { tipo: "repuntar", tabla: "AptoMedico", campo: "corredorId", id: "a1", hacia: "kC" },
            { tipo: "repuntar", tabla: "Afiliacion", campo: "afiliadoId", id: "af1", hacia: "kC" },
        ],
        AHORA
    );
    assert.deepEqual(sentencias.map((s) => s.params), [["kC", "a1"], ["kC", "af1"]]);
});

test("eliminar genera DELETE con RETURNING y mantiene el orden del plan", () => {
    const sentencias = aSentencias(
        [
            { tipo: "eliminar", tabla: "Corredor", id: "kD" },
            { tipo: "eliminar", tabla: "Persona", id: "D" },
        ],
        AHORA
    );
    assert.deepEqual(sentencias.map((s) => s.sql), [
        `DELETE FROM "Corredor" WHERE "id" = ? RETURNING "id"`,
        `DELETE FROM "Persona" WHERE "id" = ? RETURNING "id"`,
    ]);
});

test("un plan con conflictos no se puede convertir en sentencias", () => {
    const plan: OperacionFusion[] = [
        { tipo: "conflicto", motivo: "AMBAS_TIENEN_USUARIO", detalle: {} },
        { tipo: "eliminar", tabla: "Persona", id: "D" },
    ];
    assert.throws(() => aSentencias(plan, AHORA), /tiene conflictos/);
});

test("rechaza tablas, campos o eliminaciones fuera de la lista", () => {
    const rechaza = (operacion: unknown) => assert.throws(() => aSentencias([operacion as OperacionFusion], AHORA));
    rechaza({ tipo: "repuntar", tabla: "Compra", campo: "usuarioId", id: "x", hacia: "y" });
    rechaza({ tipo: "repuntar", tabla: "Corredor", campo: "id", id: "x", hacia: "y" });
    rechaza({ tipo: "repuntar", tabla: "Corredor", campo: 'personaId" = 1; --', id: "x", hacia: "y" });
    rechaza({ tipo: "eliminar", tabla: "Usuario", id: "x" });
    rechaza({ tipo: "repuntar", tabla: "constructor", campo: "personaId", id: "x", hacia: "y" });
});

test("rechaza ids vacíos", () => {
    assert.throws(() => aSentencias([{ tipo: "repuntar", tabla: "Corredor", campo: "personaId", id: "", hacia: "C" }], AHORA), /sin id/);
    assert.throws(() => aSentencias([{ tipo: "eliminar", tabla: "Persona", id: "" }], AHORA), /sin id/);
});

// ---- Contra un SQLite real, con las columnas que toca la fusión ----
function baseDeDatos(): DatabaseSync {
    const db = new DatabaseSync(":memory:");
    db.exec(`
        CREATE TABLE Persona (id TEXT PRIMARY KEY, dni TEXT);
        CREATE TABLE Corredor (id TEXT PRIMARY KEY, personaId TEXT, contactoEmergenciaId TEXT);
        CREATE TABLE Usuario (id TEXT PRIMARY KEY, personaId TEXT, fechaHoraModificacion TEXT);
        CREATE TABLE AptoMedico (id TEXT PRIMARY KEY, corredorId TEXT);
        CREATE TABLE Afiliacion (id TEXT PRIMARY KEY, afiliadoId TEXT);
        CREATE TABLE Inscripcion (id TEXT PRIMARY KEY, idCorredor TEXT, idCarrera TEXT, fechaHoraModificacion TEXT);
        INSERT INTO Persona VALUES ('C', '111'), ('D', '111'), ('K', '222'), ('Y', '333');
        INSERT INTO Corredor VALUES ('kC', 'C', 'K'), ('kD', 'D', 'K'), ('kY', 'Y', 'D');
        INSERT INTO Usuario VALUES ('uD', 'D', 'antes');
        INSERT INTO AptoMedico VALUES ('a1', 'kD');
        INSERT INTO Afiliacion VALUES ('af1', 'kD');
        INSERT INTO Inscripcion VALUES ('i1', 'kC', 'carrera1', 'antes'), ('i2', 'kD', 'carrera2', 'antes');
    `);
    return db;
}

// node:sqlite devuelve filas con prototipo nulo: se copian a objetos comunes para poder compararlas
const consultar = (db: DatabaseSync, sql: string) => db.prepare(sql).all().map((fila) => ({ ...fila }));

const ejecutorSobre = (db: DatabaseSync): Ejecutor => ({
    async ejecutar(sql, params) {
        return Number(db.prepare(sql).run(...(params as never[])).changes);
    },
    async consultar<T>(sql: string, params: unknown[]) {
        return db.prepare(sql).all(...(params as never[])).map((fila) => ({ ...fila })) as T[];
    },
});

const canonica: PersonaResumen = {
    id: "C",
    usuarioId: null,
    corredor: { id: "kC", afiliacionId: null, aptosMedicosIds: [], inscripciones: [{ id: "i1", idCarrera: "carrera1", estado: "Pagada", tieneEntregaKit: false, tieneClasificacion: false, tieneCertificado: false, compra: null }] },
    contactoDeCorredoresIds: [],
};
const duplicada: PersonaResumen = {
    id: "D",
    usuarioId: "uD",
    corredor: { id: "kD", afiliacionId: "af1", aptosMedicosIds: ["a1"], inscripciones: [{ id: "i2", idCarrera: "carrera2", estado: "Pagada", tieneEntregaKit: false, tieneClasificacion: false, tieneCertificado: false, compra: null }] },
    contactoDeCorredoresIds: ["kD", "kY"],
};

test("fusión completa contra SQLite: deja todo apuntando a la canónica y elimina a la duplicada", async () => {
    const db = baseDeDatos();
    const sentencias = aSentencias(planificarFusion(canonica, duplicada), AHORA);
    await ejecutarSentencias(ejecutorSobre(db), sentencias);

    const todo = (sql: string) => consultar(db, sql);
    assert.deepEqual(todo(`SELECT id FROM Persona ORDER BY id`), [{ id: "C" }, { id: "K" }, { id: "Y" }]);
    assert.deepEqual(todo(`SELECT id FROM Corredor ORDER BY id`), [{ id: "kC" }, { id: "kY" }]);
    assert.deepEqual(todo(`SELECT personaId FROM Usuario WHERE id = 'uD'`), [{ personaId: "C" }]);
    assert.deepEqual(todo(`SELECT fechaHoraModificacion AS f FROM Usuario WHERE id = 'uD'`), [{ f: AHORA_TEXTO }]);
    assert.deepEqual(todo(`SELECT corredorId FROM AptoMedico`), [{ corredorId: "kC" }]);
    assert.deepEqual(todo(`SELECT afiliadoId FROM Afiliacion`), [{ afiliadoId: "kC" }]);
    assert.deepEqual(todo(`SELECT idCorredor, fechaHoraModificacion AS f FROM Inscripcion WHERE id = 'i2'`), [{ idCorredor: "kC", f: AHORA_TEXTO }]);
    assert.deepEqual(todo(`SELECT fechaHoraModificacion AS f FROM Inscripcion WHERE id = 'i1'`), [{ f: "antes" }]);
    assert.deepEqual(todo(`SELECT contactoEmergenciaId AS c FROM Corredor WHERE id = 'kY'`), [{ c: "C" }]);
});

test("si una sentencia no afecta una fila, se lanza el error y la transacción se puede revertir", async () => {
    const db = baseDeDatos();
    const plan = planificarFusion(canonica, { ...duplicada, corredor: { ...duplicada.corredor!, aptosMedicosIds: ["noExiste"] } });
    const sentencias = aSentencias(plan, AHORA);

    db.exec("BEGIN");
    await assert.rejects(ejecutarSentencias(ejecutorSobre(db), sentencias), /afectó 0: Repuntar AptoMedico/);
    db.exec("ROLLBACK");

    assert.deepEqual(consultar(db, `SELECT COUNT(*) AS n FROM Persona`), [{ n: 4 }]);
    assert.deepEqual(consultar(db, `SELECT personaId FROM Usuario WHERE id = 'uD'`), [{ personaId: "D" }]);
});

test("ejecutarSentencias corre en orden y se detiene en la primera falla", async () => {
    const corridas: string[] = [];
    const ejecutor: Ejecutor = {
        async ejecutar() {
            return 0;
        },
        async consultar<T>(sql: string) {
            corridas.push(sql);
            return (corridas.length === 2 ? [] : [{ id: "x" }]) as T[];
        },
    };
    const sentencias = aSentencias(
        [
            { tipo: "repuntar", tabla: "AptoMedico", campo: "corredorId", id: "a1", hacia: "kC" },
            { tipo: "repuntar", tabla: "AptoMedico", campo: "corredorId", id: "a2", hacia: "kC" },
            { tipo: "eliminar", tabla: "Persona", id: "D" },
        ],
        AHORA
    );
    await assert.rejects(ejecutarSentencias(ejecutor, sentencias), /afectó 0/);
    assert.equal(corridas.length, 2);
});

// ---- Inscripción descartada: elimina, anula la compra presencial, repone stock y deja trazabilidad ----
const compraPresencial: CompraResumen = { id: "cp1", estado: "Pagada", metodoPago: "Pago_presencial", productos: [{ varianteId: "v1", cantidad: 2 }, { varianteId: "v1", cantidad: 1 }] };

function baseConCompras(): DatabaseSync {
    const db = baseDeDatos();
    db.exec(`
        CREATE TABLE ProductoVariante (id TEXT PRIMARY KEY, stock INTEGER, fechaHoraModificacion TEXT);
        CREATE TABLE Compra (id TEXT PRIMARY KEY, estado TEXT, fechaHoraModificacion TEXT);
        CREATE TABLE RegistroModificacion (id TEXT PRIMARY KEY, entidad TEXT, entidadId TEXT, accion TEXT, campo TEXT, valorAnterior TEXT, valorNuevo TEXT, carreraId TEXT, usuarioId TEXT, fechaHora TEXT);
        INSERT INTO ProductoVariante VALUES ('v1', 10, 'antes');
        INSERT INTO Compra VALUES ('cp1', 'Pagada', 'antes'), ('cw1', 'Pagada', 'antes');
        INSERT INTO Inscripcion VALUES ('i3', 'kC', 'carrera3', 'antes'), ('i4', 'kD', 'carrera3', 'antes');
    `);
    return db;
}

const planRepetida = (compra: CompraResumen | null): OperacionFusion[] => [
    { tipo: "descartarInscripcion", inscripcionId: "i4", carreraId: "carrera3", estado: "Pagada", compra },
    { tipo: "eliminar", tabla: "Persona", id: "D" },
];

test("descartar una inscripción presencial: la elimina, anula la compra y repone el stock agrupado", () => {
    const sentencias = aSentencias(planRepetida(compraPresencial), AHORA);
    assert.deepEqual(sentencias.map((s) => s.sql), [
        `UPDATE "ProductoVariante" SET "stock" = "stock" + ?, "fechaHoraModificacion" = ? WHERE "id" = ? RETURNING "id"`,
        `UPDATE "Compra" SET "estado" = ?, "fechaHoraModificacion" = ? WHERE "id" = ? RETURNING "id"`,
        `DELETE FROM "Inscripcion" WHERE "id" = ? RETURNING "id"`,
        `DELETE FROM "Persona" WHERE "id" = ? RETURNING "id"`,
    ]);
    assert.deepEqual(sentencias[0].params, [3, AHORA_TEXTO, "v1"]);
    assert.deepEqual(sentencias[1].params, ["Anulada", AHORA_TEXTO, "cp1"]);
});

test("descartar una inscripción de compra web solo la elimina: stock y reembolso son del sistema web", () => {
    const web: CompraResumen = { ...compraPresencial, id: "cw1", metodoPago: "Pago_virtual" };
    const sentencias = aSentencias(planRepetida(web), AHORA);
    assert.deepEqual(sentencias.map((s) => s.sql.split(" ")[0] + " " + s.sql.split(" ")[1]), ["DELETE FROM", "DELETE FROM"]);
});

test("una compra presencial ya anulada no se vuelve a anular ni repone stock otra vez", () => {
    const sentencias = aSentencias(planRepetida({ ...compraPresencial, estado: "Anulada" }), AHORA);
    assert.equal(sentencias.length, 2);
});

test("ejecutarFusion contra SQLite: elimina, anula, repone stock y registra la eliminación con el Administrador", async () => {
    const db = baseConCompras();
    await ejecutarFusion(ejecutorSobre(db), planRepetida(compraPresencial), "admin1", AHORA);

    assert.deepEqual(consultar(db, `SELECT id FROM Inscripcion WHERE idCarrera = 'carrera3'`), [{ id: "i3" }]);
    assert.deepEqual(consultar(db, `SELECT stock FROM ProductoVariante`), [{ stock: 13 }]);
    assert.deepEqual(consultar(db, `SELECT estado, fechaHoraModificacion AS f FROM Compra WHERE id = 'cp1'`), [{ estado: "Anulada", f: AHORA_TEXTO }]);
    assert.deepEqual(consultar(db, `SELECT estado FROM Compra WHERE id = 'cw1'`), [{ estado: "Pagada" }]);

    const registros = consultar(db, `SELECT entidad, entidadId, accion, campo, valorAnterior, carreraId, usuarioId, fechaHora FROM RegistroModificacion`);
    assert.deepEqual(registros, [
        { entidad: "Inscripcion", entidadId: "i4", accion: "Eliminacion", campo: "estado", valorAnterior: "Pagada", carreraId: "carrera3", usuarioId: "admin1", fechaHora: AHORA_TEXTO },
    ]);
});

test("ejecutarFusion: si falla una sentencia no se registra nada en la auditoría", async () => {
    const db = baseConCompras();
    const plan = planRepetida({ ...compraPresencial, productos: [{ varianteId: "noExiste", cantidad: 1 }] });
    db.exec("BEGIN");
    await assert.rejects(ejecutarFusion(ejecutorSobre(db), plan, "admin1", AHORA), /afectó 0: Reponer/);
    db.exec("ROLLBACK");
    assert.deepEqual(consultar(db, `SELECT COUNT(*) AS n FROM RegistroModificacion`), [{ n: 0 }]);
    assert.deepEqual(consultar(db, `SELECT COUNT(*) AS n FROM Inscripcion WHERE id = 'i4'`), [{ n: 1 }]);
});
