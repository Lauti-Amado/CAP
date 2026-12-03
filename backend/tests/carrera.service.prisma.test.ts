//backend/tests/carrera.service.prisma.test.ts
// Carrera de punta a punta (entrega de kits, inicio, clasificación, resultados y cierre) con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerCarrera } from "./helpers/escenarioCarrera";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("carrera: recorrido completo con la base de Prisma", { timeout: 60_000 }, recorrerCarrera);