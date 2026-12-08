//backend/tests/certificados.service.prisma.test.ts
// Certificados y cambios manuales de estado de la clasificación con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerCertificados } from "./helpers/escenarioCertificados";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("certificados: recorrido completo con la base de Prisma", { timeout: 60_000 }, recorrerCertificados);