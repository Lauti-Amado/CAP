//scripts/configuracionEquipo.mjs
// Arma, con los valores de backend/.env, la configuración que necesita cada equipo instalado.
// La usan config:exportar (archivo) y activacion:prueba (simula la respuesta de la web).
const POWERSYNC = ['POWERSYNC_URL', 'POWERSYNC_JWT_SECRET', 'POWERSYNC_UPLOAD_URL'];
const OPCIONALES = ['BREVO_API_KEY', 'BREVO_TEMPLATE_CERTIFICADO_ID'];

export function armarConfiguracion(env = process.env) {
  const secreto = env.CLAVES_RESPALDO_SECRET ?? '';
  if (!/^[0-9a-f]{64}$/i.test(secreto)) {
    throw new Error('CLAVES_RESPALDO_SECRET de backend/.env tiene que tener 64 caracteres hexadecimales.');
  }

  //Sin los tres datos obligatorios de PowerSync no se incluye ninguno: la app usa solo la base local
  const conPowerSync = POWERSYNC.every((variable) => env[variable]);
  const variables = [
    'CLAVES_RESPALDO_SECRET',
    ...OPCIONALES,
    ...(conPowerSync ? ['BASE_LOCAL', ...POWERSYNC, 'POWERSYNC_AUDIENCE', 'POWERSYNC_JWT_KID'] : []),
  ];

  return Object.fromEntries(variables.filter((variable) => env[variable]).map((variable) => [variable, env[variable]]));
}