//backend/tests/certificados.service.powersync.test.ts
// Certificados y cambios manuales de estado de la clasificación con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerCertificados } from "./helpers/escenarioCertificados";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("certificados: recorrido completo con la base de PowerSync", { timeout: 60_000 }, recorrerCertificados);