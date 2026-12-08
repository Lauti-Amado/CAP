//backend/tests/carrera.service.powersync.test.ts
// Carrera de punta a punta (entrega de kits, inicio, clasificación, resultados y cierre) con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerCarrera } from "./helpers/escenarioCarrera";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("carrera: recorrido completo con la base de PowerSync", { timeout: 60_000 }, recorrerCarrera);