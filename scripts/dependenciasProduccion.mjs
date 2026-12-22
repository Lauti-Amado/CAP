//scripts/dependenciasProduccion.mjs
// Copia a backend/node_modules-produccion solo los paquetes que usa el backend compilado (backend/dist), con sus
// dependencias. El instalador lleva esa carpeta en lugar de backend/node_modules entero, que incluye herramientas
// de desarrollo (el CLI de prisma, typescript, tsx, esbuild) que la app instalada nunca carga.
// Corre después de rebuild:electron, así se copian los módulos nativos ya compilados para Electron.
import fs from 'fs';
import path from 'path';
import { isBuiltin } from 'module';

const BACKEND = path.resolve('backend');
const ORIGEN = path.join(BACKEND, 'node_modules');
const DESTINO = path.join(BACKEND, 'node_modules-produccion');
const DIST = path.join(BACKEND, 'dist');

function archivosJs(carpeta) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory()) return archivosJs(ruta);
    return e.name.endsWith('.js') ? [ruta] : [];
  });
}

//"@scope/paquete/sub" -> "@scope/paquete"; "paquete/sub" -> "paquete"
function nombrePaquete(especificador) {
  const partes = especificador.split('/');
  return especificador.startsWith('@') ? partes.slice(0, 2).join('/') : partes[0];
}

//Los paquetes que el código compilado carga con require() o import() (los que empiezan con # son alias internos, no paquetes)
function paquetesUsados() {
  const usados = new Set();
  const patron = /(?:require|import)\(\s*["']([^"'.#][^"']*)["']\s*\)/g;
  for (const archivo of archivosJs(DIST)) {
    for (const [, especificador] of fs.readFileSync(archivo, 'utf8').matchAll(patron)) {
      if (!isBuiltin(especificador)) usados.add(nombrePaquete(especificador));
    }
  }
  return usados;
}

//Busca el paquete como lo hace Node: en node_modules de la carpeta y después en las de arriba, hasta backend/
function resolver(nombre, desde) {
  for (let carpeta = desde; carpeta.startsWith(BACKEND); carpeta = path.dirname(carpeta)) {
    const candidato = path.join(carpeta, 'node_modules', nombre);
    if (fs.existsSync(path.join(candidato, 'package.json'))) return candidato;
    if (carpeta === BACKEND) break;
  }
  return null;
}

function dependenciasDe(carpeta) {
  const pkg = JSON.parse(fs.readFileSync(path.join(carpeta, 'package.json'), 'utf8'));
  const peersObligatorios = Object.keys(pkg.peerDependencies ?? {}).filter((p) => !pkg.peerDependenciesMeta?.[p]?.optional);
  return {
    obligatorias: [...Object.keys(pkg.dependencies ?? {}), ...peersObligatorios],
    opcionales: Object.keys(pkg.optionalDependencies ?? {}),
  };
}

const necesarios = new Set();
const faltantes = [];
const pendientes = [...paquetesUsados()].map((nombre) => ({ nombre, desde: BACKEND, opcional: false }));

while (pendientes.length > 0) {
  const { nombre, desde, opcional } = pendientes.pop();
  const carpeta = resolver(nombre, desde);
  if (!carpeta) {
    if (!opcional) faltantes.push(nombre);
    continue;
  }
  if (necesarios.has(carpeta)) continue;
  necesarios.add(carpeta);

  const { obligatorias, opcionales } = dependenciasDe(carpeta);
  for (const dep of obligatorias) pendientes.push({ nombre: dep, desde: carpeta, opcional: false });
  for (const dep of opcionales) pendientes.push({ nombre: dep, desde: carpeta, opcional: true });
}

if (faltantes.length > 0) {
  console.error(`Faltan paquetes que el backend necesita: ${[...new Set(faltantes)].join(', ')}. Corré npm install en backend/.`);
  process.exit(1);
}

//Se copian las carpetas de primer nivel: las dependencias anidadas viajan dentro de su paquete
const primerNivel = [...necesarios]
  .map((carpeta) => path.relative(ORIGEN, carpeta))
  .filter((relativa) => !relativa.includes(`${path.sep}node_modules${path.sep}`));

fs.rmSync(DESTINO, { recursive: true, force: true });
for (const relativa of primerNivel) {
  fs.cpSync(path.join(ORIGEN, relativa), path.join(DESTINO, relativa), { recursive: true });
}

function tamano(carpeta) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).reduce((total, e) => {
    const ruta = path.join(carpeta, e.name);
    return total + (e.isDirectory() ? tamano(ruta) : e.isFile() ? fs.statSync(ruta).size : 0);
  }, 0);
}
const mb = (bytes) => `${Math.round(bytes / 1024 / 1024)} MB`;
console.log(`Dependencias del instalador: ${primerNivel.length} paquetes, ${mb(tamano(DESTINO))} (backend/node_modules: ${mb(tamano(ORIGEN))})`);