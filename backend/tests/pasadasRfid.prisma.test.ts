//backend/tests/pasadasRfid.prisma.test.ts
// Pasadas de la CloudBox guardadas como lecturas RFID o huérfanas, con BASE_LOCAL=prisma.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerPasadasRfid } from "./helpers/escenarioPasadasRfid";

const carpeta = entornoDePrueba("prisma");

before(() => crearBase("prisma", carpeta));
after(() => limpiarBase("prisma", carpeta));

test("pasadas RFID: lecturas, huérfanas y descartadas con la base de Prisma", recorrerPasadasRfid);