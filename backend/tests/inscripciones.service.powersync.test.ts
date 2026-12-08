//backend/tests/inscripciones.service.powersync.test.ts
// Gestión de inscripciones presenciales con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerInscripciones } from "./helpers/escenarioInscripciones";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("inscripciones: recorrido completo con la base de PowerSync", { timeout: 60_000 }, recorrerInscripciones);