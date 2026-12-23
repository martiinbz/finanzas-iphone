import test from 'node:test';
import assert from 'node:assert/strict';
import { series, performance, revalue, lookup } from '../src/market.js';
import { quote } from '../../api/cotizacion.mjs';
const rows = ['2025-12-31', '2026-01-02', '2026-01-05', '2026-01-06', '2026-01-09', '2026-01-12'].map(
  (date, i) => ({ date, value: 1000 + 100 * i }),
);
test('la sesión anterior es el viernes y los periodos respetan el calendario', () => {
  assert.deepEqual(series(rows, '1D'), rows.slice(-2));
  assert.deepEqual(series(rows, '1S'), rows.slice(2));
  assert.deepEqual(series(rows, 'YTD'), rows);
  assert.deepEqual(series([], '1D'), []);
  assert.equal(performance({ units: 2 }, rows.slice(-1), '1S'), null);
});
test('valor de las participaciones y rendimiento desde compra o mercado', () => {
  const asset = { code: 'BTC', units: 0.5, value: 1000, cost: 300 };
  const current = revalue({ assets: [asset] }, { BTC: { rows } }).assets[0];
  assert.equal(current.value, 750);
  assert.equal(asset.value, 1000);
  assert.deepEqual(performance(current, rows, '1D'), { value: 750, cost: 700 });
  assert.deepEqual(performance(current, rows, 'Máx'), { value: 750, cost: 300 });
  assert.equal(lookup({ name: 'BTC' }), 'BTC');
  assert.equal(lookup({ name: 'ORO' }), '');
});
test('la búsqueda ignora USD y cierra en EUR, sin duplicar fechas', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('search'))
      return Response.json({
        quotes: ['A', 'B'].map((symbol) => ({ symbol, quoteType: 'ETF', isYahooFinance: true })),
      });
    return Response.json({
      chart: {
        result: [
          {
            meta: { currency: url.includes('/A?') ? 'USD' : 'EUR' },
            timestamp: [86400, 86401, 172800],
            indicators: { quote: [{ close: [6, 7, 8] }] },
          },
        ],
      },
    });
  });
  const r = await quote('IE0000000000');
  assert.equal(r.symbol, 'B');
  assert.deepEqual(r.rows, [
    { date: '1970-01-02', value: 700 },
    { date: '1970-01-03', value: 800 },
  ]);
});
import { estimateSeries } from '../src/market.js';
test('las posiciones incompletas no producen una curva ficticia', () => {
  const assets = [
    { code: 'AAA', units: 3 },
    { code: 'BBB', units: 2 },
  ];
  assert.deepEqual(estimateSeries(assets, { AAA: { rows } }, '1D'), []);
  assert.deepEqual(
    estimateSeries(assets, { AAA: { rows }, BBB: { rows } }, '1D').map((r) => r.value),
    [7000, 7500],
  );
});
import { updatePositions } from '../src/positions.js';
test('bulk update preserves existing records and disallows ambiguous mappings', () => {
  const p = {
    history: [{ value: 500 }],
    assets: [
      { name: 'Metal', id: 'a', target: 100, reserve: 75 },
      { name: 'BTC', id: 'b', code: 'BTC' },
    ],
  };
  const { next } = updatePositions(p, 'BTC;0.000023\nTEST;1,04;Metal;Nuevo');
  assert.deepEqual(next.history, p.history);
  assert.equal(next.assets[0].reserve, 75);
  assert.equal(next.assets[0].units, 1.04);
  assert.equal(next.assets[1].units, 0.000023);
  assert.equal(p.assets[0].name, 'Metal');
  assert.throws(() => updatePositions(p, 'BTC;2\nBTC;3'));
  assert.throws(() => updatePositions(p, 'TEST;1;Otro'));
  assert.throws(() => updatePositions(p, 'TEST;1;BTC'));
});

import { positionSeries, positionStart } from '../src/market.js';
test('Máx excludes pre-investment prices in both the position and the detail', () => {
  const asset = { id: 'a', units: 2, cost: null, value: 3000 };
  const purchases = [{ assetID: 'a', date: rows[4].date, quantity: 1 }];
  const start = positionStart(asset, purchases, rows[2].date);
  assert.equal(start, rows[2].date);
  assert.deepEqual(positionSeries(rows, 'Máx', start), rows.slice(2));
  assert.deepEqual(performance(asset, rows, 'Máx', undefined, start), {value:3000,cost:2400});
  assert.equal(performance(asset, rows, 'Máx'), null);
  assert.equal(positionStart({...asset, units:1}, purchases, start), rows[4].date);
  assert.deepEqual(positionSeries(rows,'1D',start),rows.slice(-2));
});

import { coversInception } from '../src/market.js';
test('annual windows include initial gains only when they cover the investment', () => {
  const start='2026-01-01', end='2026-12-23';
  for (const period of ['1A','YTD','Máx']) {
    assert.equal(coversInception(period,start,end),true);
    assert.deepEqual(positionSeries(rows,period,start,end),rows.slice(1));
    assert.deepEqual(performance({cost:1000,value:1500},rows,period,end,start),{cost:1000,value:1500});
  }
  assert.equal(coversInception('1A',start,'2027-01-02'),false);
  assert.equal(coversInception('YTD',start,'2027-01-01'),false);
  assert.equal(coversInception('1M',start,end),false);
  assert.equal(coversInception('1A',undefined,end),false);
});
