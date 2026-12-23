import {day,money,monthStart,normalize} from './core.js';

const units={day:{days:1},week:{weeks:1},month:{months:1},year:{years:1}};

export function periodStart(unit,date) {
  if(unit==='week')return date.subtract({days:date.dayOfWeek-1});
  if(unit==='month')return monthStart(date);
  if(unit==='year')return date.with({month:1,day:1});
  return date;
}

export function stepPeriod(unit,date,step) {
  const [key,size]=Object.entries(units[unit])[0];
  return periodStart(unit,date).add({[key]:size*step});
}

const earlier=(a,b)=>a.toString()<=b.toString()?a:b;
export function periodBounds(unit,date,today) {
  const start=periodStart(unit,date);
  const fullEnd=stepPeriod(unit,start,1);
  const end=earlier(fullEnd,today.add({days:1}));
  const previousStart=stepPeriod(unit,start,-1),previousFullEnd=start;
  const elapsed=Math.max(0,start.until(end).days),total=start.until(fullEnd).days;
  const partial=elapsed<total;
  const previousEnd=partial?earlier(previousStart.add({days:elapsed}),previousFullEnd):previousFullEnd;
  return {range:{start,end},previous:{start:previousStart,end:previousEnd},elapsed,total,partial};
}

export function periodSeries(ledger,{start,end},group,account='') {
  const rows=new Map();
  const byMonth=group==='month';
  const key=date=>(byMonth?monthStart(date):date).toString();
  for(let date=start;date.toString()<end.toString();){
    const next=earlier(byMonth?monthStart(date).add({months:1}):date.add({days:1}),end);
    rows.set(key(date),{date,end:next,income:0,expense:0});
    date=next;
  }
  for(const item of ledger.entries){
    if((item.kind!=='expense'&&item.kind!=='income')||(account&&normalize(item.accountID)!==normalize(account)))continue;
    const date=day(item.date,ledger);
    const row=rows.get(key(date));
    if(row&&inRange(date,{start,end}))row[item.kind]+=item.amount;
  }
  return [...rows.values()].map(row=>({...row,net:row.income-row.expense,rate:row.income?(row.income-row.expense)/row.income*100:null}));
}

export function spendingCount(ledger,{start,end},account='') {
  return ledger.entries.filter(item=>item.kind==='expense'&&(!account||normalize(item.accountID)===normalize(account))&&
    inRange(day(item.date,ledger),{start,end})).length;
}

export function inRange(date,{start,end}) {
  const key=date.toString();
  return key>=start.toString()&&key<end.toString();
}

const searchable=text=>String(text??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').trim();
export function matchesMovement(item,query,context='') {
  const term=searchable(query);
  if(!term)return true;
  const amount=term.replace(/\s*€$/u,'').replace(/^[-+−]/u,'');
  if(/^\d+(?:[.,]\d{1,2})?$|^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/u.test(amount)){
    const value=amount.includes('.')&&!amount.includes(',')&&/\.\d{3}$/u.test(amount)?amount.replaceAll('.',''):amount;
    try{return Math.abs(item.amount)===money(value,true);}catch{return false;}
  }
  return searchable([item.concept,item.note,context].join(' ')).includes(term);
}
