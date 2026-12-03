//backend/tests/claveRespaldo.service.powersync.test.ts
// Services de claves de respaldo con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerClavesDeRespaldo } from "./helpers/escenarioClaveRespaldo";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("claves de respaldo: recorrido completo con la base de PowerSync", recorrerClavesDeRespaldo);