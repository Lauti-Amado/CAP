//scripts/cloudboxDePrueba.mjs
// Simula una CloudBox de RUFUS (docs/rfid/cloudbox.md) para probar el lector RFID sin el equipo. Escucha solo en este
// equipo, responde los comandos que usa el backend y manda pasadas inventadas como lo describe el manual.
// Uso: npm run cloudbox:prueba -- [--puerto 4011] [--cada 1000] [--epcs E2801160...,E2801170...] [--sin-separador] [--sin-lector]
//   --epcs: códigos EPC de chips cargados en la base local (si no se pasan, todas las pasadas son huérfanas)
//   --sin-separador: manda los JSON pegados, sin \r\n (el manual no aclara cómo llegan)
//   --sin-lector: responde que no encuentra el lector RFID
import net from 'net';

const argumentos = process.argv.slice(2);
const valor = (nombre, porDefecto) => {
  const i = argumentos.indexOf(nombre);
  return i >= 0 && argumentos[i + 1] ? argumentos[i + 1] : porDefecto;
};
const PUERTO = Number(valor('--puerto', 4011));
const CADA_MS = Number(valor('--cada', 1000));
const SEPARADOR = argumentos.includes('--sin-separador') ? '' : '\r\n';
const CON_LECTOR = !argumentos.includes('--sin-lector');
const EPCS = valor('--epcs', '').split(',').map((e) => e.trim().toUpperCase()).filter(Boolean);
const EPC_DESCONOCIDO = 'E2000000000000000000DEAD';

const clientes = new Set();
const historial = [];
let numero = 0;
let iniciada = true; // como si se hubiera apretado Start en el equipo

// Hora con el formato del ejemplo del manual: "2024-09-17;14:34:23.123Z"
const horaCloudbox = (fecha) => fecha.toISOString().replace('T', ';');
const leerHora = (texto) => new Date(texto.replace(' ', 'T') + 'Z');
const azar = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const responder = (socket, comando, resultado) =>
  socket.write(JSON.stringify({ command: comando, result: resultado }) + SEPARADOR);
const enviarPasada = (socket, pasada) => socket.write(JSON.stringify(pasada) + SEPARADOR);

function nuevaPasada() {
  const epc = EPCS.length > 0 && Math.random() > 0.1 ? EPCS[azar(0, EPCS.length - 1)] : EPC_DESCONOCIDO;
  return {
    epc,
    timestamp: horaCloudbox(new Date()),
    seenCount: azar(1, 12),
    antenna: azar(1, 8),
    rssi: -azar(40, 75),
    passingNumber: ++numero,
    tagStr: null,
    latitude: null,
    longitude: null,
    chksum: null,
  };
}

function atender(socket, linea) {
  const [comando, ...args] = linea.trim().split(';');
  const nombre = comando.toUpperCase();
  console.log(`<- ${linea.trim()}`);
  switch (nombre) {
    case 'GETSYSTEMSTATUS':
      return responder(socket, nombre, {
        battery: 100,
        readerStatus: CON_LECTOR ? 'RFID Reader connected' : 'RFID Reader not found.',
        version: 'simulador',
      });
    case 'GETSYSTEMTIME':
      return responder(socket, nombre, { dateTimeSync: 'DISABLED', timezone: 'UTC', timestamp: horaCloudbox(new Date()) });
    case 'START':
      if (!CON_LECTOR) return responder(socket, nombre, 'READERNOTOK');
      if (iniciada) return responder(socket, nombre, 'START_MODE');
      iniciada = true;
      return responder(socket, nombre, 'OK');
    case 'STOP':
      iniciada = false;
      return responder(socket, nombre, 'OK');
    case 'SETBOUNCETIME':
      return responder(socket, nombre, 'OK');
    case 'REWIND': {
      responder(socket, nombre, 'OK');
      const desde = leerHora(args[0] ?? '');
      const hasta = leerHora(args[1] ?? '');
      const enRango = historial.filter((p) => {
        const hora = new Date(p.timestamp.replace(';', 'T'));
        return hora >= desde && hora <= hasta;
      });
      console.log(`   REWIND: reenvío ${enRango.length} pasadas`);
      return enRango.forEach((p) => enviarPasada(socket, p));
    }
    default:
      return responder(socket, nombre, 'CMDERROR');
  }
}

net
  .createServer((socket) => {
    clientes.add(socket);
    console.log(`Cliente conectado (${clientes.size})`);
    let resto = '';
    socket.setEncoding('utf8');
    socket.on('data', (pedazo) => {
      resto += pedazo;
      let fin;
      while ((fin = resto.indexOf('\r\n')) >= 0) {
        atender(socket, resto.slice(0, fin));
        resto = resto.slice(fin + 2);
      }
    });
    socket.on('close', () => {
      clientes.delete(socket);
      console.log(`Cliente desconectado (${clientes.size})`);
    });
    socket.on('error', () => undefined);
  })
  .listen(PUERTO, '127.0.0.1', () => {
    console.log(`CloudBox de prueba en 127.0.0.1:${PUERTO}`);
    console.log(EPCS.length > 0 ? `Chips: ${EPCS.join(', ')}` : 'Sin --epcs: todas las pasadas son de un chip desconocido');
  });

setInterval(() => {
  if (!iniciada || !CON_LECTOR || clientes.size === 0) return;
  const pasada = nuevaPasada();
  historial.push(pasada);
  if (historial.length > 10000) historial.shift();
  console.log(`-> pasada ${pasada.passingNumber}: ${pasada.epc} (antena ${pasada.antenna})`);
  for (const socket of clientes) enviarPasada(socket, pasada);
}, CADA_MS);