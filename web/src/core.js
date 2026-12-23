import {check as checkInvestments} from './investments.js';
import {Temporal} from '@js-temporal/polyfill';

export const kinds = {expense:'Gasto', income:'Ingreso', transfer:'Transferencia', valuation:'Valoración'};
export const types = {bank:'Banco', cash:'Efectivo', investment:'Inversión'};
export const icons = ['tag','cart','car','bus','bicycle','house','heart','cross','book','graduationcap','gift','banknote','briefcase','laptopcomputer','gamecontroller','airplane','suitcase','tshirt','pawprint','leaf','fork.knife','cup.and.saucer','chart.line.uptrend.xyaxis','creditcard'];
export function emptyBook() {
  const names = ['Alimentación','Restaurantes','Transporte','Ocio','Hogar','Otros','Nómina','Trabajo extra','Dividendos','Regalos','Otros ingresos'];
  const symbols = ['cart','fork.knife','car','gamecontroller','house','tag','briefcase','laptopcomputer','chart.line.uptrend.xyaxis','gift','banknote'];
  return {version:1, ledger:{accounts:[],entries:[],budgets:[],timeZoneIdentifier:Intl.DateTimeFormat().resolvedOptions().timeZone,categories:names.map((name,i)=>({
    id:'00000000-0000-0000-0000-'+String(i+1).padStart(12,'0'), name, kind:i<6?'expense':'income',icon:symbols[i]
  }))}};
}
export const normalize = id => id?.toLowerCase();
export const euro = cents => new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(cents/100);
export const number = value => new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(value);
export const signed = cents => (cents>0?'+':'')+euro(cents);
export const limit = 1_000_000_000_000;
export function money(value, allowSigned=false) {
  const clean = String(value).trim().replace(/[\s€]/g,'');
  const normalized = clean.includes(',') ? clean.replace(/\./g,'').replace(',','.') : clean;
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) throw Error('Introduce un importe con un máximo de dos decimales.');
  const [whole,fraction=''] = normalized.replace(/^-/,'').split('.');
  const amount = (Number(whole)*100 + Number(fraction.padEnd(2,'0'))) * (normalized.startsWith('-')?-1:1);
  if (!Number.isSafeInteger(amount) || Math.abs(amount)>limit || (!allowSigned && amount<=0)) throw Error('Importe fuera del intervalo permitido.');
  return amount;
}
export const zone = ledger => ledger.timeZoneIdentifier ?? 'GMT';
export const today = ledger => Temporal.Now.plainDateISO(zone(ledger));
export const day = (iso, ledger) => Temporal.Instant.from(iso).toZonedDateTimeISO(zone(ledger)).toPlainDate();
export const instant = (date,ledger) => Temporal.PlainDate.from(date).toZonedDateTime(zone(ledger)).toInstant().toString({smallestUnit:'second'});
export const monthStart = date => Temporal.PlainDate.from(date).with({day:1});
export const monthLabel = (date, long=false) => Temporal.PlainDate.from(date).toLocaleString('es-ES',long ? {month:'long',year:'numeric'} : {month:'short'});
export const dateLabel = date => Temporal.PlainDate.from(date).toLocaleString('es-ES',{day:'numeric',month:'short'});
export function validate(book) {
  const need = (ok, message='La copia contiene datos no válidos.') => {if(!ok) throw Error(message);};
  const validDate = value => typeof value==='string' && Math.abs(Temporal.Instant.from(value).epochMilliseconds)<=100_000_000_000_000;
  const validMoney = value => Number.isSafeInteger(value) && Math.abs(value)<=limit;
  const isText = (v,n) => typeof v==='string' && v.trim().length>0 && v.length<=n;
  need(book?.version===1 && book.ledger,'Formato de libro no compatible.');
  const ledger = book.ledger;
  if(ledger.investments!==undefined)checkInvestments(ledger.investments);
  ledger.budgets ??= [];
  if (ledger.monthlySavingsTargets!==undefined) {
    const targets=ledger.monthlySavingsTargets;
    need(targets && typeof targets==='object' && !Array.isArray(targets) && Object.keys(targets).length<=1200,'Objetivos mensuales no válidos.');
    for(const [month,amount] of Object.entries(targets)) {
      need(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) && (amount===null || (validMoney(amount)&&amount>0)),'Meta mensual no válida.');
    }
  }
  // Older books have no goals. The existing ledger and backup format remain readable.
  if (ledger.goals!==undefined) {
    need(Array.isArray(ledger.goals) && ledger.goals.length<=1000,'Lista de metas no válida.');
    const goalIDs=new Set();
    for(const goal of ledger.goals) {
      need(typeof goal?.id==='string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(goal.id)
        && !goalIDs.has(normalize(goal.id)) && isText(goal.name,100) && validMoney(goal.target) && goal.target>0
        && validMoney(goal.saved) && goal.saved>=0,'Meta de ahorro no válida.');
      if(goal.due!=null) need(typeof goal.due==='string' && /^\d{4}-\d{2}-\d{2}$/.test(goal.due)
        && Temporal.PlainDate.from(goal.due).year>0,'Fecha de meta no válida.');
      goalIDs.add(normalize(goal.id));
    }
  }
  need(ledger.timeZoneIdentifier===undefined || typeof ledger.timeZoneIdentifier==='string');
  today(ledger);
  for(const [list,max] of [['accounts',10000],['categories',10000],['entries',100000],['budgets',10000]]) {
    need(Array.isArray(ledger[list]) && ledger[list].length<=max);
    const ids = new Set();
    for(const item of ledger[list]) {
      need(typeof item.id==='string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(item.id) && !ids.has(normalize(item.id)));
      ids.add(normalize(item.id));
    }
  }
  const accounts=new Map(ledger.accounts.map(a=>[normalize(a.id),a]));
  const categories=new Map(ledger.categories.map(c=>[normalize(c.id),c]));
  for(const a of accounts.values()) need(isText(a.name,100) && Object.hasOwn(types,a.type) && typeof a.isArchived==='boolean' && validMoney(a.initialBalance) && validDate(a.openingDate));
  for(const c of categories.values()) need(isText(c.name,100) && ['income','expense'].includes(c.kind) && (c.icon==null || icons.includes(c.icon)));
  const valuations=new Set(), budgets=new Set();
  for(const e of ledger.entries) {
    const a=accounts.get(normalize(e.accountID));
    need(a && validDate(e.date) && isText(e.concept,300) && typeof e.note==='string' && e.note.length<=5000 && validMoney(e.amount));
    const date=day(e.date,ledger).toString();
    need(Temporal.PlainDate.compare(date,day(a.openingDate,ledger))>=0,'La fecha es anterior al inicio de la cuenta.');
    if(e.kind==='valuation') {
      const key=normalize(e.accountID)+date;
      need(!e.categoryID && !e.destinationAccountID && !valuations.has(key),'Solo se permite una valoración por cuenta y día.');
      valuations.add(key);
    } else if(e.kind==='transfer') {
      const b=accounts.get(normalize(e.destinationAccountID));
      need(e.amount>0 && !e.categoryID && b && a!==b && Temporal.PlainDate.compare(date,day(b.openingDate,ledger))>=0,'Selecciona dos cuentas válidas para la transferencia.');
    } else {
      need(['income','expense'].includes(e.kind) && !e.destinationAccountID && e.amount>0 && categories.get(normalize(e.categoryID))?.kind===e.kind,'Selecciona una categoría del tipo correcto.');
    }
  }
  for(const b of ledger.budgets) {
    need(validDate(b.month) && categories.get(normalize(b.categoryID))?.kind==='expense');
    const date=day(b.month,ledger), key=normalize(b.categoryID)+date.toString();
    need(Temporal.Instant.compare(b.month,instant(monthStart(date),ledger))===0 && !budgets.has(key) && (b.amount==null || (validMoney(b.amount) && b.amount>0)));
    budgets.add(key);
  }
  return book;
}

export function balanceSeries(ledger, dates) {
  const events = [
    ...ledger.accounts.map(a=>({day:day(a.openingDate,ledger).toString(), priority:0, id:normalize(a.id), value:a.initialBalance})),
    ...ledger.entries.map(e=>({day:day(e.date,ledger).toString(), priority:e.kind==='valuation'?2:1, id:normalize(e.accountID), entry:e}))
  ].sort((a,b)=>a.day.localeCompare(b.day)||a.priority-b.priority);
  let index=0;
  const balances=new Map();
  return dates.map(date=>{
    while(index<events.length && Temporal.PlainDate.compare(events[index].day,date)<=0) {
      const {id,value,entry}=events[index++];
      const last=balances.get(id)??0;
      if(!entry || entry.kind==='valuation') balances.set(id,entry?.amount??value);
      else if(entry.kind==='income') balances.set(id,last+entry.amount);
      else {
        balances.set(id,last-entry.amount);
        if(entry.kind==='transfer') {
          const destination=normalize(entry.destinationAccountID);
          balances.set(destination,(balances.get(destination)??0)+entry.amount);
        }
      }
    }
    return new Map(balances);
  });
}
export const total = balances => [...balances.values()].reduce((a,b)=>a+b,0);
export function history(ledger,end,range,liquidOnly=false) {
  if(!ledger.accounts.length) return [];
  const first=ledger.accounts.map(a=>day(a.openingDate,ledger)).reduce((a,b)=>Temporal.PlainDate.compare(a,b)<0?a:b);
  let start=range==='Todo'?first:end.subtract(range==='1S'?{days:6}:{months:{'1M':1,'6M':6,'1A':12}[range]});
  if(Temporal.PlainDate.compare(start,first)<0) start=first;
  if(Temporal.PlainDate.compare(start,end)>0) return [];
  const step=Math.max(1,Math.ceil(start.until(end).days/365)), dates=[];
  for(let date=start;Temporal.PlainDate.compare(date,end)<0;date=date.add({days:step})) dates.push(date);
  dates.push(end);
  const ids=ledger.accounts.map(a=>normalize(a.id));
  return balanceSeries(ledger,dates).map((values,i)=>({date:dates[i],value:liquidOnly?ids.reduce((n,id)=>n+(values.get(id)??0),0):total(values)}));
}
export function activity(ledger,start,end,account='') {
  const sums={income:0,expense:0,categories:new Map()};
  for(const e of ledger.entries) {
    if(!['income','expense'].includes(e.kind) || (account && normalize(e.accountID)!==normalize(account))) continue;
    const date=day(e.date,ledger);
    if(Temporal.PlainDate.compare(date,start)<0 || Temporal.PlainDate.compare(date,end)>=0) continue;
    sums[e.kind]+=e.amount;
    if(e.kind==='expense') {
      const id=normalize(e.categoryID);
      sums.categories.set(id,(sums.categories.get(id)??0)+e.amount);
    }
  }
  return {...sums,net:sums.income-sums.expense,rate:sums.income>0?(sums.income-sums.expense)/sums.income*100:null};
}
export function months(ledger,ending,account='') {
  return Array.from({length:6},(_,i)=>{
    const date=monthStart(ending).subtract({months:5-i});
    return {date,...activity(ledger,date,date.add({months:1}),account)};
  });
}
export function comparison(ledger,month,end,account='') {
  const start=monthStart(month), previous=start.subtract({months:1});
  const partial=monthStart(end).equals(start);
  const previousDay=Math.min(end.day,previous.daysInMonth);
  return {previous,partial,previousDay,
    now:activity(ledger,start,partial?end.add({days:1}):start.add({months:1}),account),
    before:activity(ledger,previous,partial?previous.add({days:previousDay}):start,account)};
}
export const upsert=(items,item)=>items.some(x=>normalize(x.id)===normalize(item.id))?items.map(x=>normalize(x.id)===normalize(item.id)?item:x):[...items,item];
