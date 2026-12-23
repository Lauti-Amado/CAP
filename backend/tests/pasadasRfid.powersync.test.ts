//backend/tests/pasadasRfid.powersync.test.ts
// Pasadas de la CloudBox guardadas como lecturas RFID o huérfanas, con BASE_LOCAL=powersync.
import { after, before, test } from "node:test";
import { crearBase, entornoDePrueba, limpiarBase } from "./helpers/baseDePrueba";
import { recorrerPasadasRfid } from "./helpers/escenarioPasadasRfid";

const carpeta = entornoDePrueba("powersync");

before(() => crearBase("powersync", carpeta));
after(() => limpiarBase("powersync", carpeta));

test("pasadas RFID: lecturas, huérfanas y descartadas con la base de PowerSync", recorrerPasadasRfid);