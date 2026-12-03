// Arma una base local de PowerSync con Personas de DNI repetido, para probar el aviso y la pantalla de fusión
// (Administración > Personas duplicadas) con BASE_LOCAL=powersync.
// En la base de PowerSync las tablas no tienen el índice único de dni, así que los duplicados se pueden crear
// (así queda la base cuando llegan duplicados por sincronización).
//
// Uso (desde backend, en una base NUEVA para no tocar la tuya):
//   DATABASE_URL="file:./dev-ps-duplicados.db" npm run prisma:seed-duplicados-powersync
// Después levantar el backend con:
//   DATABASE_URL="file:./dev-ps-duplicados.db" BASE_LOCAL=powersync npm run dev
import { prisma } from "../src/config/prisma";
import { insertar } from "../src/db/escritura";
import { escribir } from "../src/db/transaccion";
import { inicializarBaseLocal } from "../src/db/baseLocal";
import { detenerSincronizacion } from "../src/sync/powersync";
import { sembrar } from "./seed-powersync";
import "dotenv/config";

const duplicadas = [
    { dni: "30111222", nombre: "Lucía", apellido: "Gómez", telefono: "3511111111" },
    { dni: "30111222", nombre: "Lucia", apellido: "Gomez", telefono: "3511111112" },
    { dni: "30333444", nombre: "Marcos", apellido: "Díaz", telefono: "3512222221" },
    { dni: "30333444", nombre: "Marcos", apellido: "Diaz", telefono: "3512222222" },
];

async function main() {
    process.env.BASE_LOCAL = "powersync";
    await inicializarBaseLocal();
    await sembrar(); // usuarios (admin@cap.test), carreras, etc.
    const ya = await prisma.persona.count({ where: { dni: { in: ["30111222", "30333444"] } } });
    if (ya === 0) {
        for (const p of duplicadas) await escribir((e) => insertar(e, "Persona", p));
    }
    console.log("Listo: 2 DNI con más de una Persona (30111222 y 30333444).");
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(async () => { await detenerSincronizacion(); await prisma.$disconnect(); });