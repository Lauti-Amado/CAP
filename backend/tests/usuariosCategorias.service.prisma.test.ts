//backend/tests/usuariosCategorias.service.prisma.test.ts
// Services de usuarios y categorías con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerUsuariosYCategorias } from "./helpers/escenarioUsuariosYCategorias";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("usuarios y categorías: recorrido completo con la base de Prisma", recorrerUsuariosYCategorias);