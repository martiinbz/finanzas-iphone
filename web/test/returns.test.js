import test from 'node:test';
import assert from 'node:assert/strict';
import { baseDay, periodBoundary, carriedReturn, positionReturn } from '../src/returns.js';
import { periodResult } from '../src/portfolio.js';
import { combinedHistory } from '../src/daily.js';
const asset = { id: 'a', code: 'AAA', units: 12, cost: 5000 };
const end = '2027-01-21';
const quote = { rows: [{ date: end, value: 1200 }] };
const close = {
  source: 'scheduled',
  date: '2026-12-31',
  paid: 8000,
  value: 10000,
  positions: [{ id: 'a', code: 'AAA', units: 10, price: 1000, asOf: '2026-12-30', value: 10000 }],
};
const book = {
  history: [{ date: '2026-01-01', paid: 8000, value: 8100 }],
  daily: [close],
  purchases: [
    { assetID: 'a', date: '2026-02-01', quantity: 10, spent: 8000 },
    { assetID: 'a', date: '2027-01-15', quantity: 2, spent: 2200 },
  ],
};
test('exclude legacy position gains and use execution cost, including fees', () => {
  assert.ok(positionReturn(book, { ...asset, cost: null }, quote, 'Máx', '2026-12-31').reason);
  for (const period of ['Máx', '1A', 'YTD', '1M']) {
    assert.deepEqual(positionReturn(book, asset, quote, period, end), { value: 14400, cost: 12200 });
  }
  assert.equal(baseDay('Máx', '2028-04-04'), close.date);
  assert.equal(baseDay('YTD', '2028-04-04'), '2027-12-31');
  assert.equal(baseDay('1S', end), '2027-01-14');
  assert.equal(periodBoundary('1A', end), '2026-01-21');
});
test('new position starts at its actual purchase, missing data do not invent gains', () => {
  const missing = { ...book, daily: [] };
  assert.ok(positionReturn(missing, asset, quote, 'Máx', end).reason);
  assert.ok(positionReturn(book, { ...asset, units: 13 }, quote, 'Máx', end).reason);
  assert.ok(positionReturn(book, { ...asset, code: 'BBB' }, quote, 'Máx', end).reason);
  assert.ok(positionReturn(book, asset, { ...quote, stale: true }, 'Máx', end).reason);
  assert.deepEqual(positionReturn(missing, { ...asset, units: 2 }, quote, 'Máx', end), {
    value: 2400,
    cost: 2200,
  });
});
test('portfolio keeps spreadsheet result while annual gain starts at prior close', () => {
  const rows = [...combinedHistory(book), { date: end, paid: 10200, value: 14400 }];
  assert.deepEqual(periodResult(rows, 'Máx', 14400), { value: 14400, cost: 10200 });
  assert.deepEqual(carriedReturn(rows, close.date, book), { value: 14400, cost: 12200 });
  assert.equal(carriedReturn(rows, close.date, { ...book, daily: [] }), null);
  assert.equal(
    carriedReturn(rows, close.date, { ...book, daily: [{ ...close, source: 'reconstructed' }] }),
    null,
  );
  assert.deepEqual(
    carriedReturn(rows, close.date, { ...book, history: [{ date: close.date, paid: 8000, value: 9900 }] }),
    { value: 14400, cost: 12100 },
  );
});

import { updatePositions } from '../src/positions.js';
test('legacy market changes and broker costs do not leak into opening balances', () => {
  const p = { ...book, assets: [{ ...asset, cost: null, value: 14400 }] };
  const { next } = updatePositions(p, 'AAA;12;COSTE;125,50');
  assert.equal(next.assets[0].cost, 12550);
  assert.deepEqual(next.history, p.history);
  assert.throws(() => updatePositions(p, 'AAA;10;COSTE;125'));
  assert.throws(() => updatePositions(next, 'AAA;12;COSTE;124'));
  const q = {
    rows: [
      { date: '2026-12-21', value: 1000 },
      { date: '2026-12-22', value: 1200 },
    ],
  };
  for (const period of ['1D', '1S', '1M'])
    assert.deepEqual(positionReturn(next, next.assets[0], q, period, '2026-12-23'), {
      value: 14400,
      cost: 12000,
    });
  for (const period of ['1A', 'YTD', 'Máx'])
    assert.deepEqual(positionReturn(next, next.assets[0], q, period, '2026-12-23'), {
      value: 14400,
      cost: 12550,
    });
  assert.deepEqual(positionReturn(next, next.assets[0], quote, 'Máx', end), { value: 14400, cost: 12200 });
});

import { settle } from '../src/portfolio.js';
import { dailySnapshot } from '../src/daily.js';
test('year-end order settled in January reconciles total, position and contribution once', () => {
  const p = {
    history: [{ date: '2026-01-01', value: 8000, paid: 8000 }],
    assets: [{ ...asset, units: 10, value: 10000, pending: { date: '2026-12-29', amount: 2200 } }],
    daily: [structuredClone(close)],
  };
  const day = '2027-01-04';
  settle(p, 'a', day, 2, 2200, false);
  const quotes = { AAA: { rows: [{ date: day, value: 1100 }] } };
  p.daily.push(dailySnapshot(p, quotes, day, 'scheduled'));
  const rows = combinedHistory(p);
  assert.equal(rows.at(-1).value, 13200);
  assert.equal(rows.at(-1).paid, 10200);
  const annual = carriedReturn(rows, close.date, p);
  assert.deepEqual(annual, { value: 13200, cost: 12200 });
  assert.deepEqual(positionReturn(p, p.assets[0], quotes.AAA, 'YTD', day), annual);
  assert.throws(() => settle(p, 'a', day, 2, 2200, false));
});
