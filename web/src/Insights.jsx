import React,{useState} from 'react';
import {Card} from './screens';
import {Chart} from './charts';
import {euro,signed,monthLabel,number} from './core';
import {spendingPace,incomeUse} from './insights.js';

export function SpendingPace({ledger,month,today,account,onSelect}) {
  const {rows,delta,comparedDay,previous}=spendingPace(ledger,month,today,account);
  const [selected,setSelected]=useState(null);
  return <Card title="Ritmo de gasto">
    <div className="pace-comparison"><strong>{signed(delta)}</strong> <small>frente al {comparedDay} de {monthLabel(previous)}</small></div>
    <div className="legend"><span className="expense">● {monthLabel(month)}</span><span className="muted">– – {monthLabel(previous)}</span></div>
    <Chart label="Gasto acumulado por día" rows={rows} series={['expense','previous']} line variant="pace" onSelect={index=>setSelected(month.with({day:index+1}))}/>
    {selected?<button className="link" onClick={()=>onSelect(selected)}>Ver gastos hasta el día {selected.day}</button>:
      <small>Toca un día para consultar el total acumulado.</small>}
  </Card>;
}
const colors=['var(--red)','var(--purple)','#e2bd78','#82b3c6'];
export function IncomeUse({summary,categories,detail}) {
  const {items,total,deficit}=incomeUse(summary,categories);
  return <Card title="Destino de los ingresos" className="income-card">
    <p className="muted">{euro(summary.income)} ingresados</p>
    {total>0?<><div className="income-use" aria-hidden="true">{items.map((item,i)=><span key={item.id??item.name}
      style={{flexGrow:item.amount,background:item.savings?'var(--green)':colors[i]}}/>)}</div>
      {items.map((item,i)=>{
        const contents=<><span className="income-dot" aria-hidden="true" style={{background:item.savings?'var(--green)':colors[i]}}/><span>{item.name}</span><strong>{euro(item.amount)}</strong>{item.id&&<span aria-hidden="true" className="muted">›</span>}</>;
        return item.id?<button key={item.id} className="income-row" onClick={()=>detail(item.id,item.name)}>{contents}</button>:
          <div key={item.name} className="income-row">{contents}</div>;
      })}
      {deficit>0&&<p className="expense">Gastos por encima de los ingresos · {euro(deficit)}</p>}
      {summary.rate>0&&<p className="income-footnote">{number(summary.rate)} % de tus ingresos ahorrados</p>}
    </>:<p className="muted">Sin ingresos ni gastos en el periodo.</p>}
  </Card>;
}
