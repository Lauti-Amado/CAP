//backend/spike/spike-sync.ts
// Cierra el spike de convivencia (docs/decisiones/03-convivencia-prisma-powersync.md): verificaciones 8, 9 y 10 (la parte que
// llega por sync). Necesitan un servicio de PowerSync real con las sync rules de docs/sincronizacion/sync-rules.md.
//
// Qué hace: abre dos bases locales descartables (una como Administrador y otra como Clasificador), las conecta al servicio con
// el conector real (ConectorCap) y apunta la subida a un servidor local que solo anota lo que recibe: NO toca la web.
//
// Variables de entorno (las mismas de backend/.env):
//   POWERSYNC_URL, POWERSYNC_JWT_SECRET, POWERSYNC_AUDIENCE (o se usa la URL), POWERSYNC_JWT_KID (si el servicio la pide)
// Opcional:
//   SPIKE_ESPERA_CAMBIO_SEG=60  espera ese tiempo a que alguien cambie una fila en la base web, para ver si db.watch avisa
//
// Condición previa en la base web: al menos una fila en ClaveRespaldo con claveCifrada cargada (generar claves desde el sistema).
// Ejecución (desde backend/):  npx tsx spike/spike-sync.ts
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { PowerSyncDatabase } from "@powersync/node";
import { ConectorCap, type SesionSincronizacion } from "../src/sync/conectorCap";
import { crearEsquemaPowerSync } from "../src/sync/esquemaPowerSync";
import { configDesdeEntorno, emitirTokenSincronizacion } from "../src/sync/tokenSincronizacion";
import { POWERSYNC } from "../src/config/powersync";

const DIR = path.resolve(process.cwd(), "spike/.tmp-sync");

type Estado = "OK" | "FALLA" | "INFO" | "NO VERIFICABLE";
const resultados: { n: number; verificacion: string; estado: Estado; detalle: string }[] = [];
const registrar = (n: number, verificacion: string, estado: Estado, detalle: string) => {
    const texto = detalle.replace(/\s+/g, " ").trim();
    resultados.push({ n, verificacion, estado, detalle: texto });
    console.log(`[${n}] ${estado}: ${verificacion}\n      ${texto}`);
};
const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Espera hasta que se cumpla la condición o se agote el tiempo
async function hasta(condicion: () => boolean | Promise<boolean>, ms: number, cada = 250): Promise<boolean> {
    const limite = Date.now() + ms;
    while (Date.now() < limite) {
        if (await condicion()) return true;
        await esperar(cada);
    }
    return condicion();
}

// Servidor de subida falso: acepta todo (2xx) y guarda lo que llega
type Subida = { operaciones: { op: string; tabla: string; id: string; datos: Record<string, unknown> | null }[] };
const subidas: Subida[] = [];
async function levantarSubida(): Promise<{ url: string; cerrar: () => Promise<void> }> {
    const servidor = createServer((req, res) => {
        const partes: Buffer[] = [];
        req.on("data", (p) => partes.push(p));
        req.on("end", () => {
            try { subidas.push(JSON.parse(Buffer.concat(partes).toString("utf8")) as Subida); } catch { /* se ignora */ }
            res.writeHead(200, { "content-type": "application/json" }).end("{}");
        });
    });
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", () => r()));
    const { port } = servidor.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}/subida`, cerrar: () => new Promise((r) => servidor.close(() => r())) };
}

type Equipo = { db: PowerSyncDatabase; cerrar: () => Promise<void> };
async function abrirEquipo(nombre: "admin" | "clasificador", rol: "Administrador" | "Clasificador", urlSubida: string): Promise<Equipo> {
    const config = configDesdeEntorno();
    if (!config || !POWERSYNC.url) throw new Error("Faltan POWERSYNC_URL y POWERSYNC_JWT_SECRET en el entorno");

    const db = new PowerSyncDatabase({ schema: crearEsquemaPowerSync(), database: { dbFilename: `${nombre}.db`, dbLocation: DIR } });
    await db.init();
    const sesion = { id: randomUUID(), roles: [rol] };
    await db.connect(new ConectorCap({
        urlPowerSync: POWERSYNC.url,
        urlSubida,
        sesionActual: () => sesion,
        emitirToken: (s: SesionSincronizacion) => emitirTokenSincronizacion(s.id, s.roles, config),
    }));
    return { db, cerrar: async () => { await db.disconnect(); await db.close(); } };
}

async function sincronizado(db: PowerSyncDatabase, ms = 60_000): Promise<boolean> {
    return hasta(() => db.currentStatus.hasSynced === true, ms);
}

type FilaClave = { id: string; claveHash: string | null; claveCifrada: string | null; estado: string | null };

async function main() {
    rmSync(DIR, { recursive: true, force: true });
    mkdirSync(DIR, { recursive: true });

    const subida = await levantarSubida();
    const equipos: Equipo[] = [];
    try {
        // --- Administrador: referencia de lo que hay en la base web ---
        const admin = await abrirEquipo("admin", "Administrador", subida.url);
        equipos.push(admin);
        if (!(await sincronizado(admin.db))) {
            const error = (admin.db.currentStatus.dataFlowStatus.downloadError ?? null)?.message ?? "sin respuesta";
            throw new Error(`El Administrador no llegó a sincronizar en 60 s (${error}). Revisar URL, secreto, audiencia y sync rules.`);
        }
        const claves = await admin.db.getAll<FilaClave>("SELECT id, claveHash, claveCifrada, estado FROM ClaveRespaldo");
        const conCifrada = claves.filter((c) => c.claveCifrada);
        registrar(0, "El Administrador descarga ClaveRespaldo con claveCifrada", conCifrada.length > 0 ? "OK" : "NO VERIFICABLE",
            `${claves.length} claves, ${conCifrada.length} con claveCifrada. ${conCifrada.length ? "" : "Generar claves de respaldo en la web antes de seguir."}`);

        // --- Clasificador ---
        const clasif = await abrirEquipo("clasificador", "Clasificador", subida.url);
        equipos.push(clasif);

        // 10. db.watch ante cambios que llegan por sync: la descarga inicial de un equipo vacío es un cambio por sync
        let avisosSync = 0;
        const cortar = new AbortController();
        clasif.db.watch("SELECT id FROM ClaveRespaldo", [], { onResult: () => { avisosSync++; }, onError: () => {} }, { signal: cortar.signal });
        const llego = await sincronizado(clasif.db);
        await esperar(500);
        registrar(10, "db.watch avisa de lo que llega por sync (descarga inicial)", llego && avisosSync > 1 ? "OK" : "FALLA",
            `avisos: ${avisosSync} (el primero es la consulta inicial)`);

        const espera = Number(process.env.SPIKE_ESPERA_CAMBIO_SEG ?? 0);
        if (espera > 0) {
            const antes = avisosSync;
            console.log(`\n>>> Cambiá ahora una fila de ClaveRespaldo en la base web (tenés ${espera} s)...\n`);
            const avisoVivo = await hasta(() => avisosSync > antes, espera * 1000);
            registrar(10, "db.watch avisa de un cambio en vivo hecho en la web", avisoVivo ? "OK" : "FALLA", `avisos nuevos: ${avisosSync - antes}`);
        } else {
            registrar(10, "db.watch avisa de un cambio en vivo hecho en la web", "NO VERIFICABLE", "no se pidió esperar un cambio (SPIKE_ESPERA_CAMBIO_SEG)");
        }
        cortar.abort();

        // 8. Columna excluida del stream
        const delClasif = await clasif.db.getAll<FilaClave>("SELECT id, claveHash, claveCifrada, estado FROM ClaveRespaldo");
        const cifradasLocal = delClasif.filter((c) => c.claveCifrada).length;
        registrar(8, "El Clasificador nunca recibe claveCifrada",
            delClasif.length === 0 ? "NO VERIFICABLE" : cifradasLocal === 0 ? "OK" : "FALLA",
            `${delClasif.length} claves descargadas, ${cifradasLocal} con claveCifrada`);

        const objetivo = delClasif.find((c) => c.estado === "Disponible") ?? delClasif[0];
        if (objetivo) {
            subidas.length = 0;
            await clasif.db.execute("UPDATE ClaveRespaldo SET estado = 'Utilizada', fechaHoraUso = ? WHERE id = ?", [new Date().toISOString(), objetivo.id]);
            const subio = await hasta(() => subidas.length > 0, 30_000);
            const op = subidas.flatMap((s) => s.operaciones).find((o) => o.tabla === "ClaveRespaldo" && o.id === objetivo.id);
            const columnas = op?.datos ? Object.keys(op.datos) : [];
            registrar(8, "Al marcar una clave como usada, el Clasificador sube solo las columnas que cambió",
                subio && op && op.op === "PATCH" && !columnas.includes("claveCifrada") ? "OK" : "FALLA",
                `op: ${op?.op ?? "ninguna"}, columnas: [${columnas.join(", ")}]. Si fuera PUT con claveCifrada vacía, la web la borraría.`);

            // Como la subida fue falsa (la web no aplicó nada), tras el checkpoint el servidor manda su estado: la fila vuelve a lo de la web
            await esperar(3000);
            const despues = await clasif.db.getAll<FilaClave>("SELECT id, claveCifrada, estado FROM ClaveRespaldo WHERE id = ?", [objetivo.id]);
            registrar(8, "Tras la subida, la fila local sigue sin claveCifrada", despues[0]?.claveCifrada ? "FALLA" : "OK",
                `estado local: ${despues[0]?.estado}, claveCifrada: ${despues[0]?.claveCifrada ? "con valor" : "vacía"}`);
        } else {
            registrar(8, "Subida de un cambio del Clasificador sobre ClaveRespaldo", "NO VERIFICABLE", "no hay claves descargadas");
        }

        // 9. Fila local en una tabla sin stream de descarga para el Clasificador (UsoClaveRespaldo)
        if (objetivo) {
            subidas.length = 0;
            const usoId = randomUUID();
            await clasif.db.execute("INSERT INTO UsoClaveRespaldo (id, claveId, fechaHoraUso) VALUES (?, ?, ?)", [usoId, objetivo.id, new Date().toISOString()]);
            const enLocalAntes = (await clasif.db.getAll("SELECT id FROM UsoClaveRespaldo WHERE id = ?", [usoId])).length;
            const subio = await hasta(() => subidas.some((s) => s.operaciones.some((o) => o.tabla === "UsoClaveRespaldo" && o.id === usoId)), 30_000);
            await esperar(5000); // tiempo para el checkpoint posterior a la subida
            const persiste = (await clasif.db.getAll("SELECT id FROM UsoClaveRespaldo WHERE id = ?", [usoId])).length;
            registrar(9, "Fila local en una tabla sin stream de descarga (UsoClaveRespaldo en el Clasificador)",
                !subio ? "FALLA" : "INFO",
                `en local antes: ${enLocalAntes}; se subió: ${subio}; después de la subida y el checkpoint ${persiste ? "SIGUE en local" : "DESAPARECIÓ de local"}. ` +
                `Con la subida real a la web, la fila queda guardada en la web igual.`);
        }
    } finally {
        for (const e of equipos) await e.cerrar().catch(() => {});
        await subida.cerrar();
        rmSync(DIR, { recursive: true, force: true });
    }

    console.log("\n| # | Verificación | Resultado |\n|---|---|---|");
    for (const r of resultados) console.log(`| ${r.n} | ${r.verificacion} | **${r.estado}:** ${r.detalle.slice(0, 220)} |`);
}

main().catch((e) => { console.error("El spike de sync no pudo completarse:", mensaje(e)); process.exit(1); });