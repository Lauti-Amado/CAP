//scripts/powersync-calendario/index.mjs
//Prende o apaga la instancia de PowerSync de producción según el calendario de carreras de la web.
//Lo corre el workflow .github/workflows/powersync-calendario.yml (docs/sincronizacion/powersync-calendario.md).
//
//Variables de entorno:
//  PS_ADMIN_TOKEN       token de PowerSync Cloud (secret)
//  INSTANCE_ID          id de la instancia de producción
//  NEON_POWERSYNC_URL   cadena directa de Neon de producción con powersync_role (secret), para borrar el slot
//  WEB_URL              dirección del backend de la web
//  DIAS_ANTES, DIAS_DESPUES
//  ACCION               auto (por defecto), prender o apagar
import * as sdk from '@journeyapps-labs/common-sdk';
import { PowerSyncManagementClient } from '@powersync/management-client';
import pg from 'pg';
import { decidir } from './ventana.mjs';

const env = process.env;
//La misma que usa la CLI oficial de PowerSync (@powersync/cli-core)
const API_POWERSYNC = 'https://powersync-api.journeyapps.com';
const ESPERA_OPERACION_MS = 10 * 60 * 1000;
//Render en el plan gratuito tarda en despertar: se reintenta durante unos 3 minutos
const INTENTOS_WEB = 6;
const ESPERA_ENTRE_INTENTOS_MS = 30_000;

const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

function obligatoria(nombre) {
  const valor = env[nombre];
  if (!valor) throw new Error(`Falta ${nombre}`);
  return valor;
}

async function carrerasDeLaWeb() {
  const url = `${obligatoria('WEB_URL').replace(/\/$/, '')}/api/carreras`;
  for (let intento = 1; ; intento++) {
    try {
      const respuesta = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!respuesta.ok) throw new Error(`la web respondió ${respuesta.status}`);
      return await respuesta.json();
    } catch (error) {
      if (intento >= INTENTOS_WEB) throw new Error(`No se pudieron leer las carreras de ${url}: ${error.message}`);
      console.log(`La web no respondió (${error.message}). Reintento en ${ESPERA_ENTRE_INTENTOS_MS / 1000} s.`);
      await dormir(ESPERA_ENTRE_INTENTOS_MS);
    }
  }
}

function clienteDePowerSync() {
  const token = obligatoria('PS_ADMIN_TOKEN');
  return new PowerSyncManagementClient({
    client: sdk.createWebNetworkClient({ headers: async () => ({ Authorization: `Bearer ${token}` }) }),
    endpoint: API_POWERSYNC,
  });
}

async function esperarOperacion(cliente, ids, operationId) {
  const desde = Date.now();
  for (;;) {
    const { operations } = await cliente.getInstanceStatus(ids);
    const estado = operations?.find((op) => op.id === operationId)?.status;
    if (estado === 'completed') return;
    if (estado === 'failed' || estado === undefined) throw new Error(`La operación ${operationId} terminó con estado ${estado}`);
    if (Date.now() - desde > ESPERA_OPERACION_MS) throw new Error(`La operación ${operationId} no terminó en 10 minutos`);
    await dormir(5_000);
  }
}

//Vuelve a desplegar la configuración que ya tiene la instancia (conexión, Client Auth y Sync Streams), igual que
//"Deploy" en el dashboard. No cambia nada de la configuración.
async function prender(cliente, ids) {
  const actual = await cliente.getInstanceConfig(ids);
  if (!actual.config) throw new Error('La instancia no tiene configuración: hay que desplegarla una vez desde el dashboard');
  const { operation_id } = await cliente.deployInstance({
    ...ids,
    name: actual.name,
    config: actual.config,
    program_version: actual.program_version,
    sync_rules: actual.sync_rules,
  });
  await esperarOperacion(cliente, ids, operation_id);
  console.log('Instancia prendida.');
}

async function apagar(cliente, ids) {
  const { operation_id } = await cliente.deactivateInstance(ids);
  await esperarOperacion(cliente, ids, operation_id);
  console.log('Instancia apagada.');
  await borrarSlotsInactivos();
}

//Un slot de replicación inactivo hace que Neon guarde todo el historial de cambios. Solo se borran los de
//PowerSync: wal_proposer_slot es interno de Neon y no se toca.
async function borrarSlotsInactivos() {
  const conexion = new pg.Client({ connectionString: obligatoria('NEON_POWERSYNC_URL') });
  await conexion.connect();
  try {
    const { rows } = await conexion.query(
      `SELECT slot_name FROM pg_replication_slots
        WHERE NOT active AND slot_name LIKE 'powersync%' AND slot_name <> 'wal_proposer_slot'`,
    );
    for (const { slot_name } of rows) {
      await conexion.query('SELECT pg_drop_replication_slot($1)', [slot_name]);
      console.log(`Slot inactivo borrado: ${slot_name}`);
    }
    if (rows.length === 0) console.log('No había slots inactivos de PowerSync.');
  } finally {
    await conexion.end();
  }
}

async function main() {
  if (!env.INSTANCE_ID) {
    console.log('INSTANCE_ID no está definida: todavía no hay instancia de producción. No se hace nada.');
    return;
  }
  const accion = env.ACCION || 'auto';
  let prenderla;
  if (accion === 'prender' || accion === 'apagar') {
    prenderla = accion === 'prender';
    console.log(`Acción manual: ${accion}.`);
  } else {
    const opciones = { diasAntes: Number(env.DIAS_ANTES || 5), diasDespues: Number(env.DIAS_DESPUES || 1) };
    const decision = decidir(await carrerasDeLaWeb(), new Date(), opciones);
    prenderla = decision.prender;
    console.log(`${prenderla ? 'Tiene que estar prendida' : 'Tiene que estar apagada'}: ${decision.motivo}.`);
  }

  const cliente = clienteDePowerSync();
  const { org_id, app_id } = await cliente.getInstance({ id: env.INSTANCE_ID });
  const ids = { org_id, app_id, id: env.INSTANCE_ID };
  const { provisioned } = await cliente.getInstanceStatus(ids);

  if (prenderla && !provisioned) await prender(cliente, ids);
  else if (!prenderla && provisioned) await apagar(cliente, ids);
  else console.log(`La instancia ya está ${provisioned ? 'prendida' : 'apagada'}. No se hace nada.`);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
