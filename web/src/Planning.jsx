import React,{useState} from 'react';
import {Target,PlusCircle} from 'lucide-react';
import {Budgets,Card,Segments} from './screens';
import {euro,number} from './core';
import {goalProgress} from './insights';

export function Plan(props) {
  const [view,setView]=useState('budgets');
  return <>
    <Segments label="Planificación" items={[[ 'budgets','Presupuestos'],['goals','Metas']]} selected={view} set={setView}/>
    {view==='budgets'?<Budgets {...props}/>:<Goals {...props}/>}
  </>;
}
function Goals({ledger,today,open}) {
  const goals=ledger.goals??[];
  return <>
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
