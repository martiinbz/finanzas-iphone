import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Temporal} from '@js-temporal/polyfill';
import {emptyBook, validate, money, instant, months, comparison, balanceSeries, history, total} from '../src/core.js';

test('native-compatible budget dates, month totals and same-day comparisons',()=>{
  const book=emptyBook(), ledger=book.ledger;
  ledger.timeZoneIdentifier='Europe/Madrid';
  const account={id:'00000000-aaaa-aaaa-aaaa-000000000000',name:'Banco',type:'bank',openingDate:instant('2026-10-01',ledger),initialBalance:100000,isArchived:false};
  ledger.accounts.push(account);
  const categoryID=ledger.categories[0].id;
  for (const [i,date,amount] of [[1,'2026-10-13',24000],[2,'2026-10-28',38000],[3,'2026-11-13',26000]]) {
    ledger.entries.push({id:'00000000-aaaa-aaaa-aaaa-'+String(i).padStart(12,'0'),kind:'expense',categoryID,accountID:account.id,date:instant(date,ledger),amount,concept:'Compra',note:''});
  }
  ledger.budgets.push({id:'00000000-bbbb-aaaa-aaaa-000000000000',categoryID,month:instant('2026-11-01',ledger),amount:50000});
  validate(book);
  const date=Temporal.PlainDate.from('2026-11-13');
  assert.deepEqual(months(ledger,date).slice(-2).map(m=>m.expense),[62000,26000]);
  const c=comparison(ledger,date,date);
  assert.deepEqual([c.before.expense,c.now.expense],[24000,26000]);
  assert.equal(total(balanceSeries(ledger,[date])[0]),12000);
  assert.equal(history(ledger,date,'Todo').at(-1).value,12000);
  assert.equal(money('1.234,50'),123450);
  assert.throws(()=>money('1,234'));
});
