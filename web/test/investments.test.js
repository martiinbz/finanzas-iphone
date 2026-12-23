import test from 'node:test';
import assert from 'node:assert/strict';
import { fromOriginal, distribute, windowRows, sum } from '../src/investments.js';
import { tables, parseTables, synchronizeSheet, fingerprint } from '../src/investmentSheets.js';
const fixture = () =>
  fromOriginal({
    A1: 'ACTIVO',
    M1: 'FECHA',
    N1: 'TOTAL APORTADO',
    B10: '100',
    A2: 'Fondo',
    B2: '80',
    C2: '50',
    A3: 'Otro',
    B3: '20',
    C3: '50',
    M2: '01-01-2026',
    N2: '70',
    O2: '80',
    M3: '46059.0',
    N3: '95',
    O3: '100',
  });
test('Excel mezcla fechas de texto y números de serie con decimales', () => {
  const p = fixture();
  assert.deepEqual(
    p.history.map((r) => r.date),
    ['2026-01-01', '2026-02-06'],
  );
  assert.equal(windowRows(p.history, '1S').length, 1);
  assert.equal(windowRows(p.history, 'YTD').length, 2);
  assert.deepEqual(distribute(p), [10000, 0]);
  assert.deepEqual(parseTables(tables(p)), p);
});
test('reparto exacto sin asignar a posiciones con exceso', () => {
  const p = fixture();
  p.assets[0].target = 5000;
  p.assets[1].target = 5000;
  for (const budget of [0, 1, 100, 101, 39999, 40000])
    assert.equal(sum(distribute({ ...p, budget })), budget);
  p.assets[0].target = 100;
  assert.equal(distribute(p), null);
});
test('Google Sheets importa cambios y frena ediciones simultáneas', async (t) => {
  const p = fixture();
  p.sheet = { id: 'test', hash: await fingerprint(tables(p)) };
  const remote = tables(p);
  remote[2][1][0] = 200;
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ valueRanges: remote.map((values) => ({ values })) }),
  );
  const next = await synchronizeSheet(p, 'mock');
  assert.equal(next.budget, 20000);
  await assert.rejects(synchronizeSheet({ ...p, budget: 900 }, 'mock'), /Ambas copias/);
});
test('Sheets escribe el presupuesto y expande las pestañas en una sola petición', async (t) => {
  const p = fixture(),
    remote = tables(p);
  p.sheet = { id: 'test', hash: await fingerprint(remote) };
  p.budget = 900;
  let body;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('batchGet')) return Response.json({ valueRanges: remote.map((values) => ({ values })) });
    if (url.includes('batchUpdate')) {
      body = JSON.parse(options.body);
      return Response.json({});
    }
    return Response.json({
      sheets: ['Activos', 'Historial', 'Plan'].map((title, sheetId) => ({
        properties: { title, sheetId, gridProperties: { rowCount: 1 } },
      })),
    });
  });
  const next = await synchronizeSheet(p, 'mock');
  assert.equal(body.requests.at(-1).updateCells.rows[1].values[0].userEnteredValue.numberValue, 9);
  assert.equal(next.sheet.hash, await fingerprint(tables(p)));
});
import { reserveForecast } from '../src/investments.js';
test('reserva sin doble contabilización', () => {
  const asset = { reserve: 4000, unitPrice: 7000 };
  assert.deepEqual(reserveForecast(asset, 4000), { available: 8000, units: 1, remaining: 1000 });
  assert.equal(asset.reserve, 4000);
});
