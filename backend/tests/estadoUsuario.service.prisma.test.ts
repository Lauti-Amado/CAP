//backend/tests/estadoUsuario.service.prisma.test.ts
// Usuario Activo / Inactivo con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerEstadoUsuario } from "./helpers/escenarioEstadoUsuario";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("estado de usuario: recorrido completo con la base de Prisma", recorrerEstadoUsuario);