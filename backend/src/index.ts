//backend/src/index.ts
import app from "./app";
import type { Server } from "node:http";
import { prisma } from "./config/prisma";
import { inicializarBaseLocal } from "./db/baseLocal";
import { detenerSincronizacion } from "./sync/powersync";
import { iniciarSincronizacionDeArranque } from "./sync/sesionSincronizacion";
import { revisarDuplicadosAlArrancar } from "./sync/detectorDuplicados";
import { iniciarMantenimientoClaves } from "./jobs/claveRespaldo.job";
import { cerrarClientes } from "./services/clasificacionEnVivo.service";
import { cerrarClientesSincronizacion } from "./services/sincronizacionEnVivo.service";
import { vaciarLecturasHuerfanas } from "./services/lecturaHuerfana.service";
import { detenerLectorRfid, iniciarLectorRfid } from "./rfid/lectorRfid";

const PORT = Number(process.env.PORT) || 3000;

let server: Server | null = null;

// Primero se prepara la base local (con BASE_LOCAL=prisma no hace nada) y recién después se atienden pedidos.
// 127.0.0.1: solo esta notebook. La CloudBox no se conecta a este backend: es el backend el que se conecta a ella
// (docs/rfid/cloudbox.md), así que no hace falta abrirlo a la red.
export const listo: Promise<void> = inicializarBaseLocal()
  .then(() => {
    server = app.listen(PORT, "127.0.0.1", () => {
      console.log(`Servidor escuchando en http://127.0.0.1:${PORT}`);
    });
    // El mantenimiento de claves lee la base: tiene que arrancar recién cuando la base local ya está lista
    iniciarMantenimientoClaves();
    // Primer arranque sin usuarios locales: se sincroniza en segundo plano para que bajen los usuarios (no demora el arranque)
    void iniciarSincronizacionDeArranque();
    // Revisa si ya hay DNI repetidos en la base local (solo avisa; con la base de Prisma no hace nada)
    void revisarDuplicadosAlArrancar();
    // Si rfid.json tiene la dirección de la CloudBox, se conecta en segundo plano (si no, la clasificación es manual)
    void iniciarLectorRfid().catch((error) => console.error("No se pudo iniciar el lector RFID", error));
  })
  .catch((error) => {
    console.error("No se pudo preparar la base local", error);
    process.exit(1);
  });

export async function apagar(): Promise<void> {
  await listo;
  cerrarClientes(); // las conexiones SSE abiertas impedirían que el servidor cierre
  cerrarClientesSincronizacion();
  const abierto = server;
  if (abierto) await new Promise<void>((resolve) => abierto.close(() => resolve()));
  await detenerLectorRfid(); // corta la conexión con la CloudBox y guarda las lecturas pendientes
  await vaciarLecturasHuerfanas(); // las lecturas agrupadas que todavía no se guardaron
  await detenerSincronizacion(); // no hace nada si nunca se inició
  await prisma.$disconnect();
}