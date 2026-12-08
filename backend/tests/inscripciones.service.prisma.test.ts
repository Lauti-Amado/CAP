//backend/tests/inscripciones.service.prisma.test.ts
// Gestión de inscripciones presenciales con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerInscripciones } from "./helpers/escenarioInscripciones";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("inscripciones: recorrido completo con la base de Prisma", { timeout: 60_000 }, recorrerInscripciones);