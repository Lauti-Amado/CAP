//backend/tests/oleada2.service.prisma.test.ts
// Services de la oleada 2 (plantillas, resultados por categoría, dorsales y entrega de kits) con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerOleada2 } from "./helpers/escenarioOleada2";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("oleada 2: recorrido completo con la base de Prisma", { timeout: 60_000 }, recorrerOleada2);