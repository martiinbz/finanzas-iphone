import test from 'node:test';
import assert from 'node:assert/strict';
import {today,emptyBook} from '../src/core.js';
import {periodBounds, matchesMovement} from '../src/dashboard.js';

test('weeks start Monday and compare an open week with the same elapsed days',()=>{
  const date=today(emptyBook().ledger).with({year:2026,month:1,day:1});
  const result=periodBounds('week',date,date);
  assert.equal(result.range.start.toString(),'2025-12-29');
  assert.equal(result.range.end.toString(),'2026-01-02');
  assert.equal(result.previous.end.toString(),'2025-12-26');
  assert.equal(result.elapsed,4);
});

test('full months compare across their complete calendar boundaries',()=>{
  const current=today(emptyBook().ledger).with({year:2026,month:11,day:13});
  const result=periodBounds('month',current.subtract({months:1}),current);
  assert.equal(result.range.end.toString(),'2026-11-01');
  assert.equal(result.previous.end.toString(),'2026-10-01');
});

test('search accepts accents, amount in euros and Spanish decimal separators',()=>{
  const item={concept:'Cafetería',amount:3990,note:'Viaje'};
  assert.equal(matchesMovement(item,'cafeteria'),true);
  assert.equal(matchesMovement(item,'39,90 €'),true);
  assert.equal(matchesMovement(item,'39.9'),true);
  assert.equal(matchesMovement(item,'3990'),false);
});
