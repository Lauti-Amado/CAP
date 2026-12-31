//scripts/powersync-calendario/usoNeon.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarUso, horasUsadas } from './usoNeon.mjs';

test('convierte los segundos de CPU de Neon a CU-hours', () => {
  //Una hora a 0,25 CU son 900 segundos de CPU
  assert.equal(horasUsadas(900), 0.25);
});

test('por debajo del 70 % no avisa', () => {
  assert.equal(evaluarUso(69), null);
});

test('desde el 70 % avisa, con los días que le quedan a PowerSync', () => {
  assert.deepEqual(evaluarUso(72), { nivel: 'aviso', porcentaje: 72, horas: 72, diasRestantes: 4 });
});

test('desde el 90 % es urgente', () => {
  assert.equal(evaluarUso(91.26).nivel, 'urgente');
  assert.equal(evaluarUso(91.26).horas, 91.3);
  assert.equal(evaluarUso(101).diasRestantes, 0);
});
