//scripts/powersync-calendario/avisoNeon.mjs
//Revisa las horas de Neon de producción usadas en el mes y, si pasan del 70 % o del 90 %, abre un issue en el
//repo CAP: GitHub le manda un mail a quien lo sigue. Lo corre el workflow powersync-calendario.yml.
//
//Variables de entorno:
//  NEON_API_KEY        clave de la API de Neon (secret)
//  NEON_PROJECT_ID     id del proyecto de Neon de producción
//  GITHUB_TOKEN, GITHUB_REPOSITORY   los pone GitHub Actions
import { evaluarUso, horasUsadas, LIMITE_HORAS_FREE } from './usoNeon.mjs';

const env = process.env;
const ETIQUETA = 'neon-consumo';

async function proyectoDeNeon() {
  const respuesta = await fetch(`https://console.neon.tech/api/v2/projects/${env.NEON_PROJECT_ID}`, {
    headers: { Authorization: `Bearer ${env.NEON_API_KEY}`, Accept: 'application/json' },
  });
  if (!respuesta.ok) throw new Error(`Neon respondió ${respuesta.status} al pedir el proyecto`);
  return (await respuesta.json()).project;
}

async function github(ruta, opciones = {}) {
  const respuesta = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}${ruta}`, {
    ...opciones,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
  });
  if (!respuesta.ok) throw new Error(`GitHub respondió ${respuesta.status} en ${ruta}`);
  return respuesta.json();
}

async function main() {
  if (!env.NEON_PROJECT_ID || !env.NEON_API_KEY) {
    console.log('NEON_PROJECT_ID o NEON_API_KEY no están definidas: no se revisa el consumo de Neon.');
    return;
  }
  const proyecto = await proyectoDeNeon();
  const horas = horasUsadas(proyecto.compute_time_seconds ?? 0);
  const mes = (proyecto.consumption_period_start ?? new Date().toISOString()).slice(0, 7);
  console.log(`Neon: ${horas.toFixed(1)} de ${LIMITE_HORAS_FREE} CU-hours usadas en ${mes}.`);

  const uso = evaluarUso(horas);
  if (!uso) return;

  //Un issue por nivel y por mes: no se repite todos los días
  const titulo = `Neon: consumo ${uso.nivel} en ${mes}`;
  const abiertos = await github(`/issues?state=all&labels=${ETIQUETA}&per_page=100`);
  if (abiertos.some((issue) => issue.title === titulo)) {
    console.log(`Ya existe el issue "${titulo}".`);
    return;
  }
  const cuerpo = [
    `La base de Neon de producción lleva **${uso.horas} de ${LIMITE_HORAS_FREE} CU-hours** este mes (${uso.porcentaje} %).`,
    '',
    `Al ritmo de PowerSync prendida (unas 6 por día), quedan **unos ${uso.diasRestantes} días** antes de agotarlas, sin contar lo que use la web.`,
    'Si se agotan, Neon suspende la base hasta el mes siguiente y **la web entera queda sin base de datos**.',
    '',
    'Qué hacer (docs/sincronizacion/powersync-calendario.md, "Aviso de consumo de Neon"):',
    '- Si no hay una carrera en los próximos días: apagar PowerSync desde Actions → PowerSync según el calendario → Run workflow → `apagar`.',
    '- Si hay una carrera: achicar `POWERSYNC_DIAS_ANTES`, o pasar a un plan pago de Neon por este mes.',
  ].join('\n');
  await github('/issues', { method: 'POST', body: JSON.stringify({ title: titulo, body: cuerpo, labels: [ETIQUETA] }) });
  console.log(`Issue abierto: "${titulo}".`);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
