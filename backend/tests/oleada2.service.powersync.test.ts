//backend/tests/oleada2.service.powersync.test.ts
// Services de la oleada 2 (plantillas, resultados por categoría, dorsales y entrega de kits) con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerOleada2 } from "./helpers/escenarioOleada2";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("oleada 2: recorrido completo con la base de PowerSync", { timeout: 60_000 }, recorrerOleada2);