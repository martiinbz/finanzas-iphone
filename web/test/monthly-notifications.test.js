import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {emptyBook, instant, validate} from '../src/core.js';
import {closedMonthReport, monthlySavingsGoal} from '../src/monthlySavings.js';
import {dispatchMonthly} from '../server/monthlyPush.js';

function fixture() {
  const {ledger}=emptyBook();
  ledger.timeZoneIdentifier='Europe/Madrid';
  ledger.monthlySavingsTargets={'2026-10':60000,'2026-12':90000,'2027-02':null};
  ledger.entries=[
    {kind:'income',amount:100000,date:'2026-10-31T23:00:00Z'},
    {kind:'expense',amount:35000,date:'2026-11-30T22:59:59Z'},
    {kind:'expense',amount:4000,date:'2026-11-30T23:00:00Z'},
    {kind:'transfer',amount:20000,date:instant('2026-11-20',ledger)}
  ];
  return ledger;
}

test('closes the preceding month in the ledger time zone and keeps the goal effective in that month',()=>{
  const ledger=fixture();
  const report=closedMonthReport(ledger,'2026-12-01T07:00:00Z');
  assert.equal(report.id,'2026-11');
  assert.equal(report.expense,35000);
  assert.equal(report.net,65000);
  assert.equal(report.goal,60000);
  assert.equal(report.goalReached,true);
  assert.match(report.body,/350,00.*650,00.*Meta alcanzada/);
  assert.equal(monthlySavingsGoal(ledger,'2027-02-15'),null);
});

test('reports a deficit and only mentions the goal when one exists',()=>{
  const ledger=fixture();
  const report=closedMonthReport(ledger,'2026-12-31T23:00:00Z');
  assert.equal(report.id,'2026-12');
  assert.equal(report.goalReached,false);
  assert.match(report.body,/ahorro neto.*-40,00.*Meta no alcanzada/i);
  delete ledger.monthlySavingsTargets;
  assert.doesNotMatch(closedMonthReport(ledger,'2027-01-01T07:00:00Z').body,/meta/i);
});

test('invalid targets cannot enter the synced book',()=>{
  const book=emptyBook();
  book.ledger.monthlySavingsTargets={'2026-13':100};
  assert.throws(()=>validate(book));
});

test('dispatcher claims a report before sending, retries a temporary error and skips a delivered report',async()=>{
  const row={id:crypto.randomUUID(),created_at:'2026-11-27T12:00:00Z',ledger:fixture()};
  const subscription={endpoint:'https://web.push.apple.com/test',keys:{}};
  const config={secret:'a'.repeat(64),publicKey:'public',privateKey:'private'};
  let claimed=false, attempts=0;
  const job=async(action,args)=>{
    if(action==='list')return args.p_id?[]:[row,{...row,id:crypto.randomUUID(),created_at:'2026-12-01T02:00:00Z'}];
    if(action==='claim') {
      assert.equal(args.p_month,'2026-11-01');
      assert.equal(args.p_cutoff,'2026-11-30T23:00:00Z');
      if(claimed)return null;
      claimed=true;
      return subscription;
    }
    if(action==='retry')claimed=false;
    if(action==='sent')row.sent_month=args.p_month;
  };
  const send=async(target,body)=>{
    attempts++;
    assert.equal(target,subscription);
    assert.equal(JSON.parse(body).month,'2026-11');
    if(attempts===1)throw Object.assign(Error('temporary'),{statusCode:503});
  };
  const options={now:'2026-12-01T09:00:00Z',job,send};
  assert.equal((await dispatchMonthly(config,options)).failed,1);
  assert.equal((await dispatchMonthly(config,options)).sent,1);
  assert.equal((await dispatchMonthly(config,options)).sent,0);
  assert.equal(attempts,2);
});

test('database isolates subscriptions and permits only one claim per device and month',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.finance_snapshots(user_id uuid primary key, payload jsonb not null);
    `);
    await db.exec(await readFile(new URL('../../supabase/migrations/202611300002_monthly_push.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/202612230002_invest_reminders.sql',import.meta.url),'utf8'));
    const owner=crypto.randomUUID(), stranger=crypto.randomUUID(), firstClaim=crypto.randomUUID(), secondClaim=crypto.randomUUID();
    const endpoint='https://web.push.apple.com/mock', secret='ab'.repeat(32);
    await db.query('insert into auth.users values ($1),($2)',[owner,stranger]);
    await db.query("insert into public.finance_monthly_push_dispatch values (sha256(convert_to($1,'UTF8')))",[secret]);
    const asUser=async user=>{
      await db.exec('reset role; set role authenticated');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    };
    const preference=(action)=>db.query('select public.finance_monthly_push_preference($1,$2,$3,$4) as result',[endpoint,action,'a'.repeat(87),'a'.repeat(22)]);
    await asUser(owner);
    assert.equal((await preference('enable')).rows[0].result,true);
    await asUser(stranger);
    assert.equal((await preference('status')).rows[0].result,false);
    await preference('disable');
    await assert.rejects(()=>preference('enable'),{code:'42501'});
    await db.exec('reset role');
    const {rows:[{id}]}=await db.query('select id from public.finance_monthly_push');
    await db.exec('set role anon');
    const job=(action,claim,token=secret)=>db.query('select public.finance_monthly_push_job($1,$2,$3,$4,$5,$6) as result',[token,action,id,'2026-11-01','2099-01-01T00:00:00Z',claim]).then(res=>res.rows[0].result);
    await assert.rejects(()=>job('list',null,'c'.repeat(64)),{code:'42501'});
    assert.equal((await job('claim',firstClaim)).endpoint,endpoint);
    assert.equal(await job('claim',secondClaim),null);
    await job('sent',firstClaim);
    const invest=(action,day)=>db.query('select public.finance_investment_push_job($1,$2,$3,$4,null,$5) as r',[secret,action,id,day,secondClaim]).then(res=>res.rows[0].r);
    assert.ok(await invest('claim','2026-11-26'));
    await invest('sent','2026-11-26');
    assert.equal(await invest('claim','2026-11-26'),null);
    assert.ok(await invest('claim','2026-11-30'));
    await invest('sent','2026-11-30');
    assert.equal(await job('claim',secondClaim),null);
  }finally{
    await db.close();
  }
});
