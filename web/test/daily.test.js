import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { dailyUpdates, combinedHistory, mergeDaily } from '../src/daily.js';
import { tables } from '../src/investmentSheets.js';
import { dispatchDaily } from '../../api/cierre-diario.mjs';
const p = {
  assets: [{ name: 'Activo', code: 'TEST', id: 'a', value: 100, units: 2 }],
  history: [{ date: '2026-01-01', value: 100, paid: 85 }],
};
const prices = {
  TEST: {
    rows: [
      { date: '2026-01-01', value: 60 },
      { date: '2026-01-04', value: 75 },
    ],
  },
};
test('one row per day, exact source dates, manual priority and no forecast', () => {
  const first = dailyUpdates(p, prices, '2026-01-01');
  assert.equal(first[0].value, 120);
  const next = { ...p, daily: first };
  assert.deepEqual(dailyUpdates(next, prices, '2026-01-01'), []);
  const more = dailyUpdates(next, prices, '2026-01-04');
  assert.equal(more.length, 3);
  assert.equal(more[0].positions[0].asOf, '2026-01-01');
  assert.equal(more[2].value, 150);
  const result = { ...next, daily: mergeDaily(next, more) };
  assert.equal(combinedHistory(result)[0].value, 100);
  assert.equal(tables(result)[1].length, 5);
  assert.equal(
    dailyUpdates({ ...next, assets: [{ ...p.assets[0], units: 3 }] }, prices, '2026-01-04').length,
    1,
  );
});
test('scheduled write requires the job secret, preserves manual ledger and checks revision', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create table public.finance_monthly_push_dispatch(secret_hash bytea);
 create table finance_snapshots(user_id uuid primary key,payload jsonb,revision bigint,request_id uuid,updated_at timestamptz);`);
    await db.exec(await readFile('../supabase/migrations/202612230001_daily_portfolio.sql', 'utf8'));
    const secret = 'a'.repeat(64),
      id = crypto.randomUUID();
    await db.query("insert into finance_monthly_push_dispatch values(sha256(convert_to($1,'UTF8')))", [
      secret,
    ]);
    await db.query('insert into finance_snapshots(user_id,payload,revision) values($1,$2,1)', [
      id,
      JSON.stringify({ ledger: { investments: p } }),
    ]);
    await db.exec('set role anon');
    const rpc = async (a, key = secret) =>
      (
        await db.query('select public.finance_daily_job($1,$2,$3,$4,$5) as r', [
          key,
          a.p_after ?? null,
          a.p_owner ?? null,
          a.p_revision ?? null,
          a.p_rows ? JSON.stringify(a.p_rows) : null,
        ])
      ).rows[0].r;
    await assert.rejects(rpc({}, 'bad'));
    const run = () => dispatchDaily(rpc, async () => prices.TEST, '2026-01-02');
    assert.equal((await run()).saved, 1);
    assert.equal((await run()).saved, 0);
    assert.equal(
      await rpc({ p_owner: id, p_revision: 1, p_rows: dailyUpdates(p, prices, '2026-01-03', true) }),
      false,
    );
    await db.exec('reset role');
    const saved = (await db.query('select payload from finance_snapshots')).rows[0].payload.ledger
      .investments;
    assert.deepEqual(saved.history, p.history);
    assert.equal(saved.daily[0].value, 120);
  } finally {
    await db.close();
  }
});
