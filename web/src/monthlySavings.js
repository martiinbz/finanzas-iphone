import {activity, day, euro, monthStart} from './core.js';

export function monthlySavingsGoal(ledger,date) {
  const month=monthStart(date).toString().slice(0,7);
  const targets=ledger.monthlySavingsTargets??{};
  const effective=Object.keys(targets).filter(key=>key<=month).sort().at(-1);
  return targets[effective]??null;
}

export function closedMonthReport(ledger,now) {
  const end=monthStart(day(now,ledger));
  const start=end.subtract({months:1});
  const {expense,net}=activity(ledger,start,end);
  const goal=monthlySavingsGoal(ledger,start);
  const goalReached=goal===null?null:net>=goal;
  const label=start.toLocaleString('es-ES',{month:'long',year:'numeric'});
  const body='Has gastado '+euro(expense)+'. '+(net>=0?'Has ahorrado '+euro(net):'Ahorro neto: '+euro(net))+'.'
    +(goal===null?'':' '+(goalReached?'Meta alcanzada':'Meta no alcanzada')+' ('+euro(goal)+').');
  return {id:start.toString().slice(0,7),end:end.toString(),expense,net,goal,goalReached,title:'Tu resumen de '+label,body};
}
