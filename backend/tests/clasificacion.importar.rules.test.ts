//backend/tests/clasificacion.importar.rules.test.ts
// Se ejecuta con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    planificarImportacionResultados,
    type ClasificacionParaImportar,
} from "../src/services/clasificacion.reglas";

const corredor = (
    id: string,
    dni: string,
    dorsal: string,
    parcial: Partial<ClasificacionParaImportar> = {}
): ClasificacionParaImportar => ({
    id,
    estado: "Pendiente",
    idDistancia: "dist-5k",
    kilometraje: 5,
    inscripcionEstado: "Confirmada",
    dorsal,
    dni,
    resultado: null,
    ...parcial,
});

test("importa solo tiempos asociando la posición de cada fila con el puesto existente", () => {
    const clasificaciones = [
        corredor("c1", "45260533", "255", { estado: "Finalizo", resultado: { puestoGeneral: 1, tiempoLlegada: null, estado: "Oficial" } }),
        corredor("c2", "45220533", "233", { estado: "Finalizo", resultado: { puestoGeneral: 2, tiempoLlegada: null, estado: "Oficial" } }),
        corredor("c3", "45220534", "235", { estado: "Finalizo", resultado: { puestoGeneral: 3, tiempoLlegada: null, estado: "Oficial" } }),
    ];

    const plan = planificarImportacionResultados(clasificaciones, [
        { filaNumero: 1, tiempoLlegada: 1800000 }, // 00:30:00.000
        { filaNumero: 2, tiempoLlegada: 1880000 }, // 00:31:20.000
        { filaNumero: 3, tiempoLlegada: 2030000 }, // 00:33:50.000
    ]);

    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.deepEqual(plan.operaciones.map((o) => [o.clasificacionId, o.puestoGeneral, o.tiempoLlegada]), [
        ["c1", 1, 1800000],
        ["c2", 2, 1880000],
        ["c3", 3, 2030000],
    ]);
});

test("importa filas completas asociando por DNI y dorsal", () => {
    const clasificaciones = [
        corredor("c1", "45260533", "255"),
        corredor("c2", "45220533", "233"),
        corredor("c3", "45220534", "235"),
    ];

    const plan = planificarImportacionResultados(clasificaciones, [
        { filaNumero: 1, puesto: 1, dorsal: "255", dni: "45.260.533", tiempoLlegada: 1800000 },
        { filaNumero: 2, puesto: 2, dorsal: "#233", dni: "45220533", tiempoLlegada: 1880000 },
        { filaNumero: 3, puesto: 3, dorsal: "235", dni: "45220534", tiempoLlegada: 2030000 },
    ]);

    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.deepEqual(plan.operaciones, [
        { clasificacionId: "c1", idDistancia: "dist-5k", puestoGeneral: 1, tiempoLlegada: 1800000, estadoResultado: "Oficial" },
        { clasificacionId: "c2", idDistancia: "dist-5k", puestoGeneral: 2, tiempoLlegada: 1880000, estadoResultado: "Oficial" },
        { clasificacionId: "c3", idDistancia: "dist-5k", puestoGeneral: 3, tiempoLlegada: 2030000, estadoResultado: "Oficial" },
    ]);
});

test("permite intercambiar tiempos dentro del mismo lote importado", () => {
    const clasificaciones = [
        corredor("c1", "11111111", "101", { estado: "Finalizo", resultado: { puestoGeneral: 1, tiempoLlegada: 600000, estado: "Oficial" } }),
        corredor("c2", "22222222", "102", { estado: "Finalizo", resultado: { puestoGeneral: 2, tiempoLlegada: 700000, estado: "Oficial" } }),
    ];

    const plan = planificarImportacionResultados(clasificaciones, [
        { filaNumero: 1, puesto: 1, tiempoLlegada: 700000 },
        { filaNumero: 2, puesto: 2, tiempoLlegada: 600000 },
    ]);

    assert.equal(plan.ok, true);
});

test("importar solo tiempos falla si hay múltiples distancias con el mismo puesto sin filtro", () => {
    const clasificaciones = [
        corredor("c1", "11111111", "101", { idDistancia: "dist-5k", kilometraje: 5, estado: "Finalizo", resultado: { puestoGeneral: 1, tiempoLlegada: null, estado: "Oficial" } }),
        corredor("c2", "22222222", "201", { idDistancia: "dist-10k", kilometraje: 10, estado: "Finalizo", resultado: { puestoGeneral: 1, tiempoLlegada: null, estado: "Oficial" } }),
    ];

    const sinFiltro = planificarImportacionResultados(clasificaciones, [{ filaNumero: 1, tiempoLlegada: 1800000 }]);
    assert.equal(sinFiltro.ok, false);

    const conFiltro = planificarImportacionResultados(clasificaciones, [{ filaNumero: 1, tiempoLlegada: 1800000 }], 10);
    assert.equal(conFiltro.ok, true);
    if (conFiltro.ok) {
        assert.equal(conFiltro.operaciones[0].clasificacionId, "c2");
    }
});

test("rechaza fila si el DNI no coincide con el dorsal", () => {
    const clasificaciones = [
        corredor("c1", "11111111", "101"),
        corredor("c2", "22222222", "102"),
    ];

    const plan = planificarImportacionResultados(clasificaciones, [
        { filaNumero: 1, puesto: 1, dni: "11111111", dorsal: "102", tiempoLlegada: 600000 },
    ]);
    assert.equal(plan.ok, false);
});

test("rechaza corredor descalificado o tiempos duplicados", () => {
    const descalificado = planificarImportacionResultados(
        [corredor("c1", "11111111", "101", { estado: "Descalificado" })],
        [{ filaNumero: 1, puesto: 1, dni: "11111111", tiempoLlegada: 600000 }]
    );
    assert.equal(descalificado.ok, false);

    const tiempoDuplicado = planificarImportacionResultados(
        [corredor("c1", "11111111", "101"), corredor("c2", "22222222", "102")],
        [
            { filaNumero: 1, puesto: 1, dni: "11111111", tiempoLlegada: 600000 },
            { filaNumero: 2, puesto: 2, dni: "22222222", tiempoLlegada: 600000 },
        ]
    );
    assert.equal(tiempoDuplicado.ok, false);
});
