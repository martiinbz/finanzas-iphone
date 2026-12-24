import test from 'node:test';
import assert from 'node:assert/strict';
import { distribute, balance, check } from '../src/investments.js';
import { startBatch, transferPurchase } from '../src/orders.js';
import { trade, withPayouts } from '../src/shares.js';
import { positionReturn, carriedReturn } from '../src/returns.js';
import { combinedHistory } from '../src/daily.js';
import { portfolioBalances } from '../src/portfolio.js';
import { tables, parseTables, synchronizeSheet, fingerprint } from '../src/investmentSheets.js';
import { emptyBook, instant, validate, balanceSeries, total } from '../src/core.js';
import { reminder } from '../server/monthlyPush.js';
import { quote } from '../../api/cotizacion.mjs';

const day = '2027-01-26';
const prices = { XYZ: { rows: [{ date: day, value: 1200 }] } };
const asset = (id, target, value) => ({
  id,
  name: id,
  code: id,
  target,
  value,
  units: value / 1000,
  cost: value,
  reserve: 0,
});
function fixture() {
  return {
    assets: [
      asset('A', 7000, 60000),
      { ...asset('XYZ', 0, 0), stock: true, inPlan: false },
      asset('B', 3000, 40000),
    ],
    budget: 40000,
    history: [{ date: '2026-12-31', value: 100000, paid: 100000 }],
  };
}
test('independent position never affects allocation, batch or reminder', () => {
  const p = fixture(),
    a = p.assets[1];
  trade(p, a, 'buy', day, 100, 100000, prices);
  assert.deepEqual(distribute(p), [38000, 0, 2000]);
  assert.equal(balance(p), 220000);
  assert.ok(reminder(day, p));
  startBatch(p, [38000, 5555, 2000], day);
  assert.equal(a.pending, undefined);
  assert.ok(p.assets[2].pending);
  const copy = parseTables(tables(p));
  assert.equal(copy.assets[1].inPlan, false);
  assert.equal(copy.assets[1].stock, true);
  assert.deepEqual(distribute(copy), [38000, 0, 2000]);
});
test('cash paid out contributes to returns but not to invested value, with no monthly expense', () => {
  const book = emptyBook(),
    l = book.ledger,
    p = (l.investments = fixture()),
    a = p.assets[1];
  const id = crypto.randomUUID();
  l.accounts.push({
    id,
    name: 'Banco',
    type: 'bank',
    initialBalance: 100000,
    openingDate: instant('2020-01-01', l),
    isArchived: false,
  });
  for (const [kind, n, cash] of [
    ['buy', 10, 10000],
    ['buy', 10, 12000],
    ['sale', 5, 6500],
    ['dividend', 0, 300],
  ]) {
    const t = trade(p, a, kind, day, n, cash, prices);
    transferPurchase(l, t, id);
  }
  validate(book);
  assert.equal(a.units, 15);
  assert.equal(a.cost, 16500);
  assert.equal(a.value, 18000);
  assert.equal(l.entries.filter((e) => e.kind !== 'transfer').length, 0);
  assert.equal(total(portfolioBalances(l, balanceSeries(l, [day])[0], prices).balances), 202800);
  const rows = withPayouts(combinedHistory(p), p.payouts, true);
  assert.deepEqual(carriedReturn(rows, '2026-12-31', p), { cost: 122000, value: 124800 });
  assert.deepEqual(positionReturn(p, a, prices.XYZ, 'YTD', day), { cost: 22000, value: 24800 });
  assert.throws(() => trade(p, a, 'sale', day, 16, 19000, prices));
  trade(p, a, 'sale', day, 15, 18000, prices);
  assert.equal(a.units, 0);
  assert.equal(a.cost, 0);
  assert.equal(a.value, 0);
  assert.deepEqual(positionReturn(p, a, prices.XYZ, 'Máx', day), { cost: 22000, value: 24800 });
  check(p);
});
test('USD equity uses each day’s EURUSD close, never a future conversion', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const fx = url.includes('EURUSD');
    return Response.json({
      chart: {
        result: [
          {
            meta: { currency: 'USD' },
            timestamp: fx ? [86400, 259200] : [0, 86400, 172800, 259200],
            indicators: { quote: [{ close: fx ? [1.25, 1.2] : [120, 125, 150, 120] }] },
          },
        ],
      },
    });
  });
  const result = await quote('XYZ');
  assert.equal(result.currency, 'EUR');
  assert.equal(result.originalCurrency, 'USD');
  assert.deepEqual(
    result.rows.map((r) => r.value),
    [10000, 12000, 10000],
  );
});

test('Sheets exports independent trades once, including cash payouts', async (t) => {
  const p = fixture();
  const a = p.assets[1];
  let remote = tables(p);
  p.sheet = { id: 'test', hash: await fingerprint(remote) };
  trade(p, a, 'buy', day, 3, 3000, prices);
  trade(p, a, 'sale', day, 1, 1200, prices);
  trade(p, a, 'dividend', day, 0, 100, prices);
  let requests;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('batchGet')) return Response.json({ valueRanges: remote.map((values) => ({ values })) });
    if (url.includes('batchUpdate')) {
      requests = JSON.parse(options.body).requests;
      return Response.json({});
    }
    return Response.json({
      sheets: ['Activos', 'Historial', 'Plan'].map((title, sheetId) => ({
        properties: { title, sheetId, gridProperties: { rowCount: 1000 } },
      })),
    });
  });
  const next = await synchronizeSheet(p, 'mock');
  const rows = requests.at(-1).updateCells.rows.slice(1);
  assert.deepEqual(
    rows.map((r) => r.values[8].userEnteredValue.stringValue),
    ['Compra', 'Venta', 'Dividendo'],
  );
  assert.ok(rows.every((r) => r.values[9].userEnteredValue.stringValue === 'Fuera del plan'));
  remote = tables(next);
  requests = null;
  await synchronizeSheet(next, 'mock');
  assert.equal(requests, null);
});
