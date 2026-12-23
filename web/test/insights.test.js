import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Temporal} from '@js-temporal/polyfill';
import {emptyBook,instant} from '../src/core.js';
import {spendingPace,incomeUse,goalProgress} from '../src/insights.js';
import {parseCSV} from '../src/csvImport.js';

test('compares like days even when the previous month is shorter',()=>{
  const ledger=emptyBook().ledger;
  ledger.timeZoneIdentifier='Europe/Madrid';
  ledger.entries=[
    {kind:'expense',accountID:'AAA',date:instant('2026-03-25',ledger),amount:1000},
    {kind:'expense',accountID:'AAA',date:instant('2026-03-30',ledger),amount:500},
    {kind:'expense',accountID:'AAA',date:instant('2026-02-25',ledger),amount:750},
    {kind:'expense',accountID:'BBB',date:instant('2026-02-10',ledger),amount:4000}
  ];
  const today=Temporal.PlainDate.from('2026-03-31');
  const current=spendingPace(ledger,today,today,'aaa');
  assert.equal(current.comparedDay,28);
  assert.equal(current.delta,250);
  assert.equal(current.rows.at(-1).expense,1500);
  assert.equal(current.rows.at(-1).previous,null);
});

test('shows a deficit without assigning a negative savings segment',()=>{
  const report=incomeUse({income:100,expense:130,net:-30,categories:new Map([['a',130]])},[{id:'A',name:'Comida'}]);
  assert.equal(report.deficit,30);
  assert.equal(report.total,130);
  assert.deepEqual(report.items.map(item=>item.amount),[130]);
  assert.deepEqual(goalProgress({target:100000,saved:40000,due:'2027-01-20'},Temporal.PlainDate.from('2026-11-30')),{remaining:60000,monthly:20000});
});

test('CSV keeps quoted concepts, signed amounts and rejects internal transfers',()=>{
  const rows=parseCSV('Fecha;Concepto;Importe;Tipo;Categoría\n30/11/2026;"Comida; café";-12,50;Gasto;Restaurantes\n30/11/2026;Entre cuentas;50;Transferencia;\n31/11/2026;Fecha errónea;10;Ingreso;');
  assert.deepEqual(rows[0],{key:0,date:'2026-11-30',concept:'Comida; café',amount:1250,kind:'expense',categoryName:'Restaurantes',sourceAccount:''});
  assert.match(rows[1].error,/Tipo no importable/);
  assert.ok(rows[2].error);
});
