import test from 'node:test';
import assert from 'node:assert/strict';
import { Temporal } from '@js-temporal/polyfill';
import { portfolioBalances, virtualID, periodResult, settle, whole, accrue } from '../src/portfolio.js';
import { total, history } from '../src/core.js';
test('live account replaces manual balance and leaves unrelated balances alone', () => {
  const ledger = {
    accounts: [
      { id: 'X', type: 'investment' },
      { id: 'y', type: 'investment' },
    ],
    investments: { assets: [{ name: 'BTC', units: 2, value: 800 }] },
  };
  const base = new Map([
    ['x', 100],
    ['y', 300],
    ['bank', 500],
  ]);
  const quotes = { BTC: { rows: [{ value: 1000 }] } };
  assert.equal(total(portfolioBalances(ledger, base, quotes).balances), 2800);
  assert.equal(base.get('x'), 100);
  ledger.portfolioAccountID = 'y';
  assert.equal(total(portfolioBalances(ledger, base, quotes).balances), 2600);
  ledger.accounts = [];
  assert.equal(portfolioBalances(ledger, new Map(), quotes).balances.get(virtualID), 2000);
});
test('liquid curve ignores investment valuation but keeps the bank side of transfers', () => {
  const openingDate = '2026-01-01T00:00:00Z';
  const ledger = {
    accounts: [{ id: 'B', openingDate, initialBalance: 10000 }],
    entries: [
      { accountID: 'B', destinationAccountID: 'I', kind: 'transfer', date: openingDate, amount: 1500 },
      { accountID: 'I', kind: 'valuation', date: openingDate, amount: 6000 },
    ],
  };
  assert.equal(history(ledger, Temporal.PlainDate.from('2026-01-02'), 'Todo', true).at(-1).value, 8500);
});
test('period profits remove deposits and weight capital by time', () => {
  const rows = [
    { date: '2026-01-01', value: 10000, paid: 9000 },
    { date: '2026-01-02', value: 15600, paid: 14000 },
    { date: '2026-01-03', value: 16000, paid: 14000 },
  ];
  assert.deepEqual(periodResult(rows, '1S', 16000), { value: 13500, cost: 12500 });
  assert.deepEqual(periodResult(rows, 'Máx', 16000), { value: 16000, cost: 14000 });
  assert.equal(periodResult([], '1D', 12345), null);
});
test('reserve once per month, settle at actual cost only once', () => {
  let a = { id: 'a', name: 'Oro', reserve: 0, units: 1, value: 7000, cost: 6500, autoReserve: true };
  assert.equal(whole(a), true);
  assert.equal(whole({ ...a, whole: false }), false);
  a = accrue(a, '2026-01', 4000);
  assert.equal(accrue(a, '2026-01', 4500).reserve, 4000);
  a = accrue(a, '2026-02', 4000);
  a.pending = { date: '2026-02-24', amount: 7000 };
  const p = { assets: [a], history: [{ date: '2026-01-24', paid: 6500, value: 7000 }] };
  assert.throws(() => settle(p, 'a', '2026-02-25', 0.1, 7100, true));
  settle(p, 'a', '2026-02-26', 1, 7100, true);
  assert.equal(a.reserve, 900);
  assert.equal(a.units, 2);
  assert.equal(p.history.at(-1).paid, 13600);
  assert.equal(a.cost, 13600);
  assert.throws(() => settle(p, 'a', '2026-02-26', 1, 7100, true));
});
