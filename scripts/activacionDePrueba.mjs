//scripts/activacionDePrueba.mjs
// Simula el endpoint de activación de la web (docs/integracion/activacion-equipos-web.md) para probar la app instalada
// antes de que exista el real. Escucha solo en este equipo y acepta el Administrador del seed.
import http from 'http';
import { armarConfiguracion } from './configuracionEquipo.mjs';

const PUERTO = 4010;
const RUTA = '/api/sistema-chips/dispositivos/activar';
const CUENTA = { email: 'admin@cap.test', password: 'Admin1234' };

const configuracion = armarConfiguracion();

const responder = (res, estado, cuerpo) => {
  res.writeHead(estado, { 'Content-Type': 'application/json' });
  res.end(cuerpo === undefined ? '' : JSON.stringify(cuerpo));
};

http
  .createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== RUTA) return responder(res, 404, { error: 'Ruta inexistente' });

    let texto = '';
    req.on('data', (parte) => (texto += parte));
    req.on('end', () => {
      let datos;
      try {
        datos = JSON.parse(texto);
      } catch {
        return responder(res, 400, { error: 'Cuerpo inválido' });
      }
      if (datos.email !== CUENTA.email || datos.password !== CUENTA.password) {
        console.log(`Rechazado: ${datos.email ?? '(sin email)'}`);
        return responder(res, 401, { error: 'Credenciales inválidas' });
      }
      console.log(`Equipo configurado: ${datos.equipo} (versión ${datos.version})`);
      responder(res, 200, { configuracion });
    });
  })
  .listen(PUERTO, '127.0.0.1', () => {
    console.log(`Activación de prueba en http://127.0.0.1:${PUERTO}${RUTA}`);
    console.log(`Acepta ${CUENTA.email} / ${CUENTA.password}. Ctrl+C para cerrar.`);
  });