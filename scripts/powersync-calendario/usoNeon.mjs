//scripts/powersync-calendario/usoNeon.mjs
//Decide si hay que avisar por el consumo de horas de Neon del mes (docs/sincronizacion/powersync-calendario.md,
//"Aviso de consumo de Neon"). No tiene efectos: la usa avisoNeon.mjs y la prueban los tests.

export const LIMITE_HORAS_FREE = 100;
export const UMBRAL_AVISO = 0.7;
export const UMBRAL_URGENTE = 0.9;
const HORAS_POR_DIA_PRENDIDA = 6;

//compute_time_seconds de Neon son segundos de CPU: 3600 equivalen a 1 CU-hour
export function horasUsadas(computeTimeSeconds) {
  return computeTimeSeconds / 3600;
}

//Devuelve null si no hay que avisar, o { nivel, porcentaje, horas, diasRestantes }
export function evaluarUso(horas, limite = LIMITE_HORAS_FREE) {
  const proporcion = horas / limite;
  const nivel = proporcion >= UMBRAL_URGENTE ? 'urgente' : proporcion >= UMBRAL_AVISO ? 'aviso' : null;
  if (!nivel) return null;
  return {
    nivel,
    porcentaje: Math.round(proporcion * 100),
    horas: Math.round(horas * 10) / 10,
    //Cuántos días más puede estar prendida PowerSync antes de agotar las horas, sin contar lo que use la web
    diasRestantes: Math.max(0, Math.floor((limite - horas) / HORAS_POR_DIA_PRENDIDA)),
  };
}
