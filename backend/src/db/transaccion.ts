//backend/src/db/transaccion.ts
// Punto único para escribir en la base local. Los services leen con Prisma, deciden, y escriben TODO junto con
// escribir(): una transacción de Prisma (BASE_LOCAL=prisma) o una writeTransaction del SDK (BASE_LOCAL=powersync).
// Una lectura de Prisma no ve lo escrito en una writeTransaction hasta que se confirma: no se lee entre escrituras.
import type { Ejecutor } from "./escritura";
import { modoBase } from "./baseLocal";
import { ejecutorDe } from "./ejecutorPrisma";
import { ejecutorPowerSync } from "./ejecutorPowerSync";
import { obtenerPowerSync } from "../sync/powersync";

export async function escribir<T>(trabajo: (ejecutor: Ejecutor) => Promise<T>): Promise<T> {
    if (modoBase() === "powersync") {
        return obtenerPowerSync().writeTransaction((contexto) => trabajo(ejecutorPowerSync(contexto)));
    }
    // Import diferido: el cliente de Prisma solo se carga si hace falta
    const { prisma } = await import("../config/prisma.js");
    return prisma.$transaction((tx) => trabajo(ejecutorDe(tx)));
}

// Cola en memoria: las operaciones (leer + decidir + escribir) corren de a una, para que dos pedidos simultáneos no
// lean el mismo estado y decidan sobre algo viejo. Usarla solo en la operación completa, nunca anidada: una operación
// que espera a otra dentro de la cola se bloquea para siempre.
let ultima: Promise<unknown> = Promise.resolve();

export function enCola<T>(operacion: () => Promise<T>): Promise<T> {
    const actual = ultima.then(operacion, operacion);
    ultima = actual.catch(() => undefined);
    return actual;
}