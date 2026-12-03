//backend/tests/usuariosCategorias.service.powersync.test.ts
// Services de usuarios y categorías con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerUsuariosYCategorias } from "./helpers/escenarioUsuariosYCategorias";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("usuarios y categorías: recorrido completo con la base de PowerSync", recorrerUsuariosYCategorias);