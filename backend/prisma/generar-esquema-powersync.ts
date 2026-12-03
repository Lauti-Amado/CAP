//backend/prisma/generar-esquema-powersync.ts
// Regenera src/sync/columnasPowerSync.generated.ts desde prisma/schema.prisma. Correr cada vez que cambia el schema:
//   npm run sync:generar-esquema
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { columnasDesdeSchema, renderizarColumnas } from "../src/sync/esquemaPrisma";

const raiz = path.resolve(__dirname, "..");
const schema = readFileSync(path.join(raiz, "prisma", "schema.prisma"), "utf8");
const destino = path.join(raiz, "src", "sync", "columnasPowerSync.generated.ts");

const tablas = columnasDesdeSchema(schema);
writeFileSync(destino, renderizarColumnas(tablas), "utf8");
console.log(`Esquema de PowerSync generado: ${Object.keys(tablas).length} tablas en ${destino}`);