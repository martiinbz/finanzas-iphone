import { day, monthStart, normalize } from './core.js';

export function spendingPace(ledger, month, today, account='') {
  const start=monthStart(month);
  const previous=start.subtract({months:1});
  const lastDay=monthStart(today).equals(start)?today.day:start.daysInMonth;
  const current=Array(lastDay).fill(0);
  const earlier=Array(Math.min(lastDay,previous.daysInMonth)).fill(0);
  for(const entry of ledger.entries) {
    if(entry.kind!=='expense' || (account && normalize(entry.accountID)!==normalize(account))) continue;
    const date=day(entry.date,ledger);
    const entryMonth=monthStart(date);
    if(entryMonth.equals(start) && date.day<=current.length) current[date.day-1]+=entry.amount;
    if(entryMonth.equals(previous) && date.day<=earlier.length) earlier[date.day-1]+=entry.amount;
  }
  let spent=0,previousSpent=0;
  const rows=current.map((amount,index)=>{
    spent+=amount;
    previousSpent+=earlier[index]??0;
    return {label:String(index+1),expense:spent,previous:index<earlier.length?previousSpent:null};
  });
  const comparedDay=earlier.length;
  return {rows,comparedDay,delta:rows[comparedDay-1].expense-rows[comparedDay-1].previous,previous};
}

export function incomeUse(summary, categories) {
  const items=categories.map(category=>({
    id:category.id,name:category.name,amount:summary.categories.get(normalize(category.id))??0
  })).filter(item=>item.amount>0).sort((a,b)=>b.amount-a.amount);
  const top=items.slice(0,3), rest=items.slice(3);
  if(rest.length)top.push({id:null,name:'Otros gastos',amount:rest.reduce((total,v)=>total+v.amount,0)});
  if(summary.net>0)top.push({id:null,name:'Ahorro neto',amount:summary.net,savings:true});
  return {items:top,total:Math.max(summary.income,summary.expense),deficit:Math.max(0,-summary.net)};
}

export function goalProgress(goal,today) {
  const remaining=Math.max(0,goal.target-goal.saved);
  if(!goal.due || !remaining || goal.due<today.toString()) return {remaining,monthly:null};
  const [year,month]=goal.due.split('-').map(Number);
  const payments=(year-today.year)*12+month-today.month+1;
  return {remaining,monthly:Math.ceil(remaining/payments)};
}
