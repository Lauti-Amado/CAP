//scripts/powersync-calendario/ventana.mjs
//Decide si la instancia de PowerSync de producción tiene que estar prendida hoy, según las carreras de la web
//(docs/sincronizacion/powersync-calendario.md). No tiene efectos: la usa index.mjs y la prueban los tests.

const DIA_MS = 24 * 60 * 60 * 1000;

//Sin fecha conocida o que no se va a correr: no prenden la instancia
const ESTADOS_IGNORADOS = new Set(['Creada', 'Cancelada']);
//Pasa algo en las notebooks ahora mismo: la instancia queda prendida aunque las fechas ya hayan pasado
//(por ejemplo, una carrera postergada o finalizada tarde)
const ESTADOS_EN_MARCHA = new Set(['Entrega_kits', 'En_curso']);

//Desde diasAntes días antes de la carrera (o un día antes de la entrega de kits, si es antes)
//hasta diasDespues días después de la carrera
export function ventanaDeCarrera(carrera, { diasAntes, diasDespues }) {
  const largada = new Date(carrera.fechaHoraCarrera).getTime();
  const entregaKits = new Date(carrera.fechaHoraEntregaKits).getTime();
  if (!Number.isFinite(largada)) return null;
  const desdeLargada = largada - diasAntes * DIA_MS;
  const desdeKits = Number.isFinite(entregaKits) ? entregaKits - DIA_MS : desdeLargada;
  return { inicio: Math.min(desdeLargada, desdeKits), fin: largada + diasDespues * DIA_MS };
}

//Devuelve { prender, motivo }, con la carrera que la mantiene prendida si hay alguna
export function decidir(carreras, ahora, opciones) {
  const momento = ahora.getTime();
  for (const carrera of carreras) {
    if (ESTADOS_EN_MARCHA.has(carrera.estado)) {
      return { prender: true, motivo: `"${carrera.nombre}" está en ${carrera.estado}` };
    }
  }
  for (const carrera of carreras) {
    if (ESTADOS_IGNORADOS.has(carrera.estado)) continue;
    const ventana = ventanaDeCarrera(carrera, opciones);
    if (ventana && momento >= ventana.inicio && momento <= ventana.fin) {
      return { prender: true, motivo: `"${carrera.nombre}" es el ${new Date(carrera.fechaHoraCarrera).toISOString().slice(0, 10)}` };
    }
  }
  return { prender: false, motivo: 'no hay carreras en los próximos días' };
}
