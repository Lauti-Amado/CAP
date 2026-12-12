// backend/prisma/seed-powersync.ts
// Seed para la base local creada por PowerSync (BASE_LOCAL=powersync).
// Reutiliza exactamente la misma lógica y datos declarativos de `./seed.ts` (que escribe a través
// de los services del proyecto y de `escribir()`), evitando duplicar código entre ambos modos.
//
// Uso: npm run prisma:seed-powersync

import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { inicializarBaseLocal, modoBase } from "../src/db/baseLocal";
import { detenerSincronizacion } from "../src/sync/powersync";
import { detenerMonitoreoBackup } from "../src/services/backupService";
import { sembrar } from "./seed";

export { sembrar };

async function main(): Promise<void> {
    process.env.BASE_LOCAL = "powersync";
    await inicializarBaseLocal();
    await sembrar();
    console.log(`Seed terminado correctamente (base local: ${modoBase()}).`);
}

if (require.main === module) {
    main()
        .catch((e) => {
            console.error("Error ejecutando seed-powersync:", e);
            process.exit(1);
        })
        .finally(async () => {
            detenerMonitoreoBackup();
            await detenerSincronizacion();
            await prisma.$disconnect();
        });
}
