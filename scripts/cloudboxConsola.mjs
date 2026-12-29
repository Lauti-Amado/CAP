//scripts/cloudboxConsola.mjs
// Consola para la primera prueba con la CloudBox real (docs/rfid/cloudbox.md, "Primera prueba con el equipo").
// Se conecta, deja escribir comandos (GETSYSTEMSTATUS, START, ...) y muestra lo que llega TAL CUAL, con los \r\n
// visibles, para confirmar los supuestos del protocolo. Todo lo recibido se guarda en cloudbox-captura.txt.
// Uso: npm run cloudbox:consola -- 192.168.1.10 8080
import net from 'net';
import readline from 'readline';
import { appendFileSync } from 'fs';

const [host = '127.0.0.1', puerto = '8080'] = process.argv.slice(2);
const ARCHIVO = 'cloudbox-captura.txt';

const anotar = (texto) => appendFileSync(ARCHIVO, `${new Date().toISOString()} ${texto}\n`);

const socket = net.createConnection({ host, port: Number(puerto) });
socket.setEncoding('utf8');

socket.on('connect', () => {
  console.log(`Conectado a ${host}:${puerto}. Escribí un comando y Enter (Ctrl+C para salir). Se guarda todo en ${ARCHIVO}`);
  anotar(`CONECTADO ${host}:${puerto}`);
});
socket.on('data', (pedazo) => {
  // JSON.stringify deja ver \r, \n y cualquier carácter raro
  const visible = JSON.stringify(pedazo);
  console.log(`<- ${visible}`);
  anotar(`<- ${visible}`);
});
socket.on('error', (error) => console.error(`Error: ${error.message}`));
socket.on('close', () => {
  console.log('Conexión cerrada');
  anotar('CERRADO');
  process.exit(0);
});

readline.createInterface({ input: process.stdin }).on('line', (linea) => {
  if (!linea.trim()) return;
  socket.write(`${linea.trim()}\r\n`);
  anotar(`-> ${JSON.stringify(linea.trim() + '\r\n')}`);
});