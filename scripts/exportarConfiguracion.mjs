//scripts/exportarConfiguracion.mjs
// Genera cap-config.json con los valores de backend/.env que necesita cada equipo instalado.
import fs from 'fs';

const ARCHIVO = 'cap-config.json';
const POWERSYNC = ['POWERSYNC_URL', 'POWERSYNC_JWT_SECRET', 'POWERSYNC_UPLOAD_URL'];
const OPCIONALES = ['BREVO_API_KEY', 'BREVO_TEMPLATE_CERTIFICADO_ID'];

const secreto = process.env.CLAVES_RESPALDO_SECRET ?? '';
if (!/^[0-9a-f]{64}$/i.test(secreto)) {
  console.error('CLAVES_RESPALDO_SECRET de backend/.env tiene que tener 64 caracteres hexadecimales.');
  process.exit(1);
}

//Sin los tres datos obligatorios de PowerSync no se exporta ninguno: la app usa solo la base local
const conPowerSync = POWERSYNC.every((variable) => process.env[variable]);
const variables = [
  'CLAVES_RESPALDO_SECRET',
  ...OPCIONALES,
  ...(conPowerSync ? ['BASE_LOCAL', ...POWERSYNC, 'POWERSYNC_AUDIENCE', 'POWERSYNC_JWT_KID'] : []),
];

const configuracion = Object.fromEntries(
  variables.filter((variable) => process.env[variable]).map((variable) => [variable, process.env[variable]]),
);
fs.writeFileSync(ARCHIVO, JSON.stringify(configuracion, null, 2));

console.log(`${ARCHIVO} generado con: ${Object.keys(configuracion).join(', ')}`);
console.log('Contiene secretos: no lo subas al repositorio ni lo mandes por chat.');