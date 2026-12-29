//backend/tests/estadoUsuario.service.powersync.test.ts
// Usuario Activo / Inactivo con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerEstadoUsuario } from "./helpers/escenarioEstadoUsuario";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("estado de usuario: recorrido completo con la base de PowerSync", recorrerEstadoUsuario);