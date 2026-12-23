import React,{useState} from 'react';
import {Target,PlusCircle} from 'lucide-react';
import {Budgets,Card,Segments} from './screens';
import {activity,monthStart} from './core';
import { euro, number } from './privacy';
import {goalProgress} from './insights';
import {monthlySavingsGoal} from './monthlySavings';

export function Plan(props) {
  const [view,setView]=useState('budgets');
  return <>
    <Segments label="Planificación" items={[[ 'budgets','Presupuestos'],['goals','Metas']]} selected={view} set={setView}/>
    {view==='budgets'?<Budgets {...props}/>:<Goals {...props}/>}
  </>;
}
function Goals({ledger,today,open}) {
  const goals=ledger.goals??[];
  const target=monthlySavingsGoal(ledger,today);
  const {net}=activity(ledger,monthStart(today),today.add({days:1}));
  return <>
    <Card title="Meta de ahorro mensual">
      {target===null?<p className="muted">Fija cuánto quieres ahorrar cada mes.</p>:<>
        <p><strong className={net<0?'expense':'income'}>{euro(net)}</strong> de {euro(target)}</p>
        <progress className="green" value={Math.min(1,Math.max(0,net/target))} max={1} aria-label="Progreso de la meta mensual"/>
        <p className="muted">{net>=target?'Meta alcanzada':euro(target-net)+' por ahorrar'} · ingresos menos gastos</p>
      </>}
      <button className="link" onClick={()=>open({type:'monthlyGoal',cap:target})}>{target===null?'Fijar meta mensual':'Editar meta mensual'}</button>
    </Card>
    <button className="primary" onClick={()=>open({type:'goal'})}><PlusCircle size={18}/> Nueva meta</button>
    {goals.length===0&&<Card title="¿Para qué quieres ahorrar?"><p className="muted">Define un importe y apunta cuánto llevas reservado.</p></Card>}
    {goals.map(goal=>{
      const {remaining,monthly}=goalProgress(goal,today);
      const ratio=goal.saved/goal.target;
      return <Card key={goal.id}>
        <div className="heading-row"><h2 className="inline"><Target size={18}/>{goal.name}</h2><strong className="income">{number(ratio*100)} %</strong></div>
        <progress className="green" value={Math.min(1,ratio)} max={1} aria-label="Progreso de la meta"/>
        <p>{euro(goal.saved)} de {euro(goal.target)}</p>
        <p className="muted">{remaining?euro(remaining)+' por ahorrar':'Meta alcanzada'}{monthly?' · '+euro(monthly)+' al mes':''}</p>
        {goal.due&&<small>Fecha objetivo · {goal.due.split('-').reverse().join('/')}</small>}
        <button className="link" onClick={()=>open({type:'goal',item:goal})}>Actualizar meta</button>
      </Card>;
    })}
  </>;
}
