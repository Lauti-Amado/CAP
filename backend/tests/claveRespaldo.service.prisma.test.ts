//backend/tests/claveRespaldo.service.prisma.test.ts
// Services de claves de respaldo con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerClavesDeRespaldo } from "./helpers/escenarioClaveRespaldo";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("claves de respaldo: recorrido completo con la base de Prisma", recorrerClavesDeRespaldo);