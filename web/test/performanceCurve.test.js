import test from 'node:test';
import assert from 'node:assert/strict';
import { performanceCurve, periodResult } from '../src/portfolio.js';
import { series } from '../src/market.js';

const rows = [
  { date:'2026-12-31', paid:8000, value:10000 },
  { date:'2027-01-01', paid:12000, value:14000 },
  { date:'2027-01-02', paid:12000, value:14700 }
];
test('a deposit does not inflate profit, including across year end', () => {
  const values = (result, opts) => performanceCurve(rows,result,opts).map(r=>r.value);
  const cumulative = periodResult(rows,'Máx',14700);
  assert.deepEqual(values(cumulative,{entire:true}),[2000,2000,2700]);
  assert.deepEqual(values(cumulative,{entire:true,percent:true}),[25,100*2000/12000,22.5]);
  const annual = {cost:14000,value:14700};
  assert.deepEqual(values(annual,{carried:true}),[0,0,700]);
  assert.deepEqual(values(annual,{carried:true,percent:true}),[0,0,5]);
  assert.deepEqual(values(periodResult(rows,'1S',14700),{}),[0,0,700]);
  assert.deepEqual(values(null,{}),[]);
});
test('three calendar months from May 31 start on February 28',()=>{
  const history=['2027-02-25','2027-02-28','2027-03-01','2027-05-31'].map(date=>({date}));
  assert.deepEqual(series(history,'3M'),history.slice(1));
});
