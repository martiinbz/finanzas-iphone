import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBook, instant, validate, balanceSeries } from '../src/core.js';
import { settle, portfolioBalances } from '../src/portfolio.js';
import { startBatch, transferPurchase, proposedOrder } from '../src/orders.js';
import { tables, synchronizeSheet, fingerprint } from '../src/investmentSheets.js';
import { reminder, dispatchMonthly } from '../server/monthlyPush.js';
import { ftRows, combine, finectRows } from '../server/liveQuotes.js';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

function fixture() {
  const p = {
    assets: ['a', 'b', 'c'].map((id) => ({
      id,
      name: id,
      code: id,
      target: 0,
      units: 1,
      value: 1000,
      reserve: 0,
      cost: 1000,
    })),
    budget: 40000,
    history: [{ date: '2026-01-01', value: 3000, paid: 3000 }],
  };
  startBatch(p, [2000, 500, 0], '2026-01-23');
  return p;
}
test('batch, late confirmations, internal transfer, no second debit', () => {
  const book = emptyBook(),
    l = book.ledger,
    p = (l.investments = fixture());
  const id = crypto.randomUUID();
  l.accounts.push({
    id,
    type: 'bank',
    name: 'Ahorro',
    openingDate: instant('2025-01-01', l),
    initialBalance: 10000,
    isArchived: false,
  });
  assert.equal(p.assets[0].pending.batch, p.assets[1].pending.batch);
  assert.equal(p.assets[2].pending, undefined);
  assert.throws(() => startBatch(p, [1, 1, 1], '2026-01-23'));
  settle(p, 'a', '2026-01-27', 2.2, 2100, false);
  transferPurchase(l, p.purchases[0], id);
  assert.throws(() => transferPurchase(l, p.purchases[0], id));
  settle(p, 'b', '2026-01-25', 0.5, 500, false);
  transferPurchase(l, p.purchases[1], '');
  validate(book);
  assert.deepEqual(
    p.history.map((r) => r.paid),
    [3000, 3500, 5600],
  );
  assert.equal(l.entries.length, 1);
  assert.equal(l.entries[0].kind, 'transfer');
  const base = balanceSeries(l, ['2026-01-28'])[0];
  assert.equal(base.get(id), 7900);
  assert.equal(portfolioBalances(l, base, {}).balances.get(l.portfolioAccountID), 5600);
  assert.equal(
    proposedOrder({ whole: true, reserve: 4500, unitPrice: 7100, autoReserve: true }, 4500, {}),
    0,
  );
});
test('sheet creates purchase export without duplicated rows', async (t) => {
  const p = fixture();
  let remote = tables(p),
    requests;
  p.sheet = { id: 'test', hash: await fingerprint(remote) };
  settle(p, 'a', '2026-01-27', 2, 2100, false);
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
  assert.equal(requests[0].addSheet.properties.title, 'Compras · Finanzas');
  assert.equal(requests.at(-1).updateCells.rows[1].values[5].userEnteredValue.numberValue, 10.5);
  remote = tables(next);
  requests = null;
  await synchronizeSheet(next, 'mock');
  assert.equal(requests, null);
});
test('reminders on 26th and last day only, including leap years', async () => {
  const p = fixture();
  assert.equal(reminder('2026-01-26', p), null);
  settle(p, 'a', '2026-01-27', 2, 2100, false);
  delete p.assets[1].pending;
  assert.equal(reminder('2026-01-31', p), null);
  assert.equal(reminder('2028-02-28', p), null);
  assert.ok(reminder('2028-02-29', p));
  const result = await dispatchMonthly(
    {},
    {
      invest: true,
      now: '2026-02-26T08:00:00Z',
      job: async (action, args) => (action === 'list' ? (args.p_id ? [] : [{ portfolio: p, id: '1' }]) : {}),
      send: async (_, s) => assert.equal(JSON.parse(s).invest, true),
    },
  );
  assert.equal(result.sent, 1);
});
test('prefer precise NAV and validate currency, class and date', () => {
  const code = 'IE00BYX5NX33';
  const data = {
    Dates: [45658],
    Elements: [
      {
        Symbol: '667887206',
        Status: 1,
        Currency: 'EUR',
        ComponentSeries: [{ Type: 'Close', Values: [14.5568] }],
      },
    ],
  };
  const rows = ftRows(data, code);
  assert.equal(rows[0].value, 1455.68);
  assert.equal(ftRows(data, 'IE00B42W4L06').length, 0);
  const old = {
    rows: [
      { date: '2025-01-01', value: 1 },
      { date: '2025-01-02', value: 2 },
    ],
  };
  assert.deepEqual(
    combine(old, rows, code).rows.map((r) => r.value),
    [1455.68, 2],
  );
  data.Elements[0].Currency = 'USD';
  assert.deepEqual(ftRows(data, code), []);
  assert.deepEqual(finectRows('404', code), []);
});
test('market clock stores verified responses and schedules BTC even with app closed', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;create role authenticated;create schema net;create schema cron;
      create table net._http_response(id bigint,status_code int,content text);
      create sequence net.n;
      create function net.http_get(url text, timeout_milliseconds int) returns bigint language sql as
        $$select nextval('net.n')$$;
      create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
    `);
    const sql = await readFile(
      new URL('../../supabase/migrations/202612230003_market_clock.sql', import.meta.url),
      'utf8',
    );
    await db.exec(sql.replace(/^create extension.*$/gm, ''));
    await db.exec(`select finance_market.tick();
      insert into net._http_response select id,200,'{"code":"BTC","date":"2025-01-01","value":123,"currency":"EUR"}' from finance_market.requests where code='BTC';
      select finance_market.tick();set role authenticated;`);
    assert.equal((await db.query('select public.finance_market_prices() as v')).rows[0].v.BTC.value, 123);
    await assert.rejects(db.query('select finance_market.tick()'));
  } finally {
    await db.close();
  }
});
