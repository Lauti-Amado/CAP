//scripts/exportarConfiguracion.mjs
// Genera cap-config.json para configurar un equipo sin internet (alternativa a la activación con la web).
import fs from 'fs';
import { armarConfiguracion } from './configuracionEquipo.mjs';

const ARCHIVO = 'cap-config.json';

let configuracion;
try {
  configuracion = armarConfiguracion();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
fs.writeFileSync(ARCHIVO, JSON.stringify(configuracion, null, 2));

console.log(`${ARCHIVO} generado con: ${Object.keys(configuracion).join(', ')}`);
console.log('Contiene secretos: no lo subas al repositorio ni lo mandes por chat.');