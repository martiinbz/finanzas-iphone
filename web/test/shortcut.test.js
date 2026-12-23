import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import handler, {centsFromInput,dateFromInput} from '../../api/atajo.mjs';

const owner='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const account='00000000-0000-4000-8000-000000000003';
const category='00000000-0000-4000-8000-000000000004';
const income='00000000-0000-4000-8000-000000000005';
const id='00000000-0000-4000-8000-000000000006';

test('parses decimal euros as exact cents',()=>{
  assert.equal(centsFromInput('8,25'),825);
  assert.equal(centsFromInput(0.01),1);
  assert.equal(centsFromInput('1.234,50'),123450);
  assert.equal(centsFromInput('1\u202f234,50'),123450);
  for(const invalid of ['1,234','-5','0','1e2',null,10000000001]) assert.equal(centsFromInput(invalid),null);
});

test('date normalizes date-only or Spanish input without changing the chosen day',()=>{
  assert.equal(dateFromInput('2026-11-30'),'2026-11-30');
  assert.equal(dateFromInput('2026-11-30T00:00:00+01:00'),'2026-11-30');
  assert.equal(dateFromInput('3/12/2026'),'2026-12-03');
  assert.equal(dateFromInput('lunes, 30 de noviembre de 2026'),'2026-11-30');
  assert.equal(dateFromInput('30 nov. 2026, 0:00'),'2026-11-30');
  assert.equal(dateFromInput('30 Nov 2026 at 11:22'),'2026-11-30');
  assert.equal(dateFromInput('3 May 2026 at 11:22 PM'),'2026-05-03');
  assert.equal(dateFromInput('30 November 2026 at 11:22'),'2026-11-30');
  for(const raw of ['2026-02-29','31/11/2026','01/02/26','hoy','',null]) assert.equal(dateFromInput(raw),null);
});

test('the shortcut API returns explicit statuses and fills a blank concept', async t=>{
  let sent;
  t.mock.method(globalThis,'fetch',async (_url,request)=>{
    sent=JSON.parse(request.body);
    if(sent.p_action==='options')return Response.json({categories:[{id:category,name:'Café'}],requestId:id,today:'2026-11-30'});
    return Response.json({saved:true});
  });
  async function call(body,authorization='Bearer '+'a'.repeat(64)) {
    let result;
    const response={setHeader(){},status(){return this;},json(value){result=value;return this;}};
    await handler({method:'POST',headers:{authorization},body},response);
    return result;
  }
  const reply=await call({action:'options'});
  assert.equal(reply.status,'ready');
  assert.equal(reply.options['Café'],category);
  assert.equal(reply.requestId,id);
  const saved=await call({action:'register',amount:'12,50',category,requestId:id,date:'2026-11-30',concept:' '});
  assert.equal(saved.status,'saved');
  assert.equal(sent.p_amount,1250);
  assert.equal(sent.p_concept,'Gasto');
  const input={action:'register',amount:'12,50',category,requestId:id,date:'2026-11-30'};
  assert.match((await call({...input,date:''})).message,/fecha vacía/);
  assert.match((await call({...input,date:'Custom'})).message,/«Custom»/);
  assert.equal((await call({...input,date:'Custom',calendarDate:'30 nov 2026'})).status,'saved');
  assert.equal(sent.p_day,'2026-11-30');
  assert.equal((await call({...input,date:'30 Nov 2026 at 11:22'})).status,'saved');
  assert.equal(sent.p_day,'2026-11-30');
  assert.match((await call({...input,category:''})).message,/categoría elegida/);
  assert.match((await call({...input,amount:'12,345'})).message,/importe/);
  assert.equal((await call({action:'options'},'')).status,'error');
});

test('a revocable shortcut can only append expenses to its linked book', async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to anon, authenticated;
      insert into auth.users values ('${owner}'),('${other}');`);
    for(const name of ['202610300001_private_ledgers','202611300001_web_expense_shortcuts']) {
      await db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
    }
    const payload={version:1,ledger:{timeZoneIdentifier:'Europe/Madrid',accounts:[{id:account.toUpperCase(),isArchived:false,openingDate:'2026-01-01T00:00:00Z'}],
      categories:[{id:category.toUpperCase(),name:'Café',kind:'expense'},{id:income,name:'Nómina',kind:'income'}],entries:[]}};
    await db.query('insert into finance_snapshots(user_id,payload,revision,request_id) values ($1,$2,10,$3),($4,$2,10,$3)',[owner,payload,id,other]);
    await db.exec(`set role authenticated;set request.jwt.claim.sub='${owner}'`);
    const invoke=async (sql,params)=>(await db.query(sql,params)).rows[0].result;
    const key=await invoke("select finance_expense_key('create',$1) result",[account]);
    assert.match(key.token,/^[a-f0-9]{64}$/);
    await db.exec('set role anon;reset request.jwt.claim.sub');
    const options=await invoke("select finance_expense_shortcut($1,'options') result",[key.token]);
    assert.equal(options.categories.length,1);
    assert.equal(options.categories[0].name,'Café');
    assert.equal(Object.hasOwn(options,'accounts'),false);
    await assert.rejects(db.query('select * from finance_snapshots'),/permission denied/);
    await assert.rejects(db.query("select finance_expense_key('revoke')"),/permission denied/);
    const register="select finance_expense_shortcut($1,'register',$2,$3,$4,$5,$6) result";
    const params=[key.token,category,1250,' Café ','2026-11-30',options.requestId];
    await assert.rejects(db.query(register,[key.token,income,...params.slice(2)]),/categoría/);
    assert.deepEqual(await invoke(register,params),{saved:true});
    assert.deepEqual(await invoke(register,params),{saved:true});
    await db.exec('reset role');
    const snapshots=(await db.query('select user_id, payload,revision from finance_snapshots order by user_id')).rows;
    assert.deepEqual(snapshots.map(x=>Number(x.revision)),[11,10]);
    assert.equal(snapshots[1].payload.ledger.entries.length,0);
    assert.deepEqual(snapshots[0].payload.ledger.entries[0],{
      id:options.requestId,kind:'expense',amount:1250,concept:'Café',note:'',
      date:'2026-11-29T23:00:00Z',accountID:account.toUpperCase(),categoryID:category.toUpperCase()
    });
    await db.exec(`set role authenticated;set request.jwt.claim.sub='${other}'`);
    await invoke("select finance_expense_key('revoke') result");
    await db.exec('set role anon');
    assert.equal((await invoke("select finance_expense_shortcut($1,'options') result",[key.token])).categories.length,1);
    await db.exec(`set role authenticated;set request.jwt.claim.sub='${owner}'`);
    await invoke("select finance_expense_key('revoke') result");
    await db.exec('set role anon');
    await assert.rejects(db.query("select finance_expense_shortcut($1,'options')",[key.token]),/revocada/);
  }finally{await db.close();}
});
