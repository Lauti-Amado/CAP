//scripts/powersync-calendario/ventana.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from './ventana.mjs';

const OPCIONES = { diasAntes: 5, diasDespues: 1 };
const carrera = (estado, fechaHoraCarrera, fechaHoraEntregaKits) => ({
  nombre: 'Carrera', estado, fechaHoraCarrera, fechaHoraEntregaKits,
});
const FEBRERO = carrera('Activa', '2027-02-14T11:00:00.000Z', '2027-02-13T13:00:00.000Z');

test('sin carreras queda apagada', () => {
  assert.equal(decidir([], new Date('2027-02-10T09:00:00Z'), OPCIONES).prender, false);
});

test('se prende desde diasAntes días antes de la carrera', () => {
  assert.equal(decidir([FEBRERO], new Date('2027-02-08T09:00:00Z'), OPCIONES).prender, false);
  assert.equal(decidir([FEBRERO], new Date('2027-02-09T12:00:00Z'), OPCIONES).prender, true);
});

test('sigue prendida hasta diasDespues días después de la carrera', () => {
  assert.equal(decidir([FEBRERO], new Date('2027-02-15T09:00:00Z'), OPCIONES).prender, true);
  assert.equal(decidir([FEBRERO], new Date('2027-02-15T12:00:00Z'), OPCIONES).prender, false);
});

test('con una entrega de kits muy anticipada, se prende un día antes de la entrega', () => {
  const anticipada = carrera('Activa', '2027-02-14T11:00:00.000Z', '2027-02-05T13:00:00.000Z');
  assert.equal(decidir([anticipada], new Date('2027-02-04T14:00:00Z'), OPCIONES).prender, true);
});

test('una carrera Creada o Cancelada no la prende', () => {
  const ahora = new Date('2027-02-12T09:00:00Z');
  assert.equal(decidir([{ ...FEBRERO, estado: 'Creada' }], ahora, OPCIONES).prender, false);
  assert.equal(decidir([{ ...FEBRERO, estado: 'Cancelada' }], ahora, OPCIONES).prender, false);
});

test('una carrera En_curso o en Entrega_kits la mantiene prendida aunque ya pasó la fecha', () => {
  const ahora = new Date('2027-03-01T09:00:00Z');
  assert.equal(decidir([{ ...FEBRERO, estado: 'En_curso' }], ahora, OPCIONES).prender, true);
  assert.equal(decidir([{ ...FEBRERO, estado: 'Entrega_kits' }], ahora, OPCIONES).prender, true);
});

test('una carrera Finalizada se apaga al terminar su período', () => {
  const finalizada = { ...FEBRERO, estado: 'Finalizada' };
  assert.equal(decidir([finalizada], new Date('2027-02-14T20:00:00Z'), OPCIONES).prender, true);
  assert.equal(decidir([finalizada], new Date('2027-02-16T09:00:00Z'), OPCIONES).prender, false);
});
