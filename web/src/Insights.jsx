import React,{useState} from 'react';
import {Card} from './screens';
import {Chart} from './charts';
import {euro,signed,monthLabel} from './core';
import {spendingPace,incomeUse} from './insights.js';

export function SpendingPace({ledger,month,today,account,onSelect}) {
  const {rows,delta,comparedDay,previous}=spendingPace(ledger,month,today,account);
  const [selected,setSelected]=useState(null);
  return <Card title="Ritmo de gasto">
    <div><strong className={delta>0?'expense':'income'}>{signed(delta)}</strong> <small>hasta el día {comparedDay} frente a {monthLabel(previous)}</small></div>
    <div className="legend"><span className="expense">● {monthLabel(month)}</span><span className="muted">– – {monthLabel(previous)}</span></div>
    <Chart label="Gasto acumulado por día" rows={rows} series={['expense','previous']} line onSelect={index=>setSelected(month.with({day:index+1}))}/>
    {selected?<button className="link" onClick={()=>onSelect(selected)}>Ver gastos hasta el día {selected.day}</button>:
      <small>Toca un día para consultar el total acumulado.</small>}
  </Card>;
}
const colors=['#e38880','#8c78c3','#bb9353','#708a9c'];
export function IncomeUse({summary,categories,detail}) {
  const {items,total,deficit}=incomeUse(summary,categories);
  return <Card title="Destino de los ingresos">
    <p className="muted">{euro(summary.income)} ingresados</p>
    {total>0?<><div className="income-use" aria-hidden="true">{items.map((item,i)=><span key={item.name}
      style={{flexGrow:item.amount,background:item.savings?'#63a98b':colors[i]}}/>)}</div>
      {items.map((item,i)=><div key={item.name} className="heading-row">
        {item.id?<button className="link" onClick={()=>detail(item.id,item.name)}><span aria-hidden="true" style={{color:colors[i]}}>● </span>{item.name}</button>:
          <span>{item.name}</span>}
        <strong>{euro(item.amount)}</strong>
      </div>)}
      {deficit>0&&<p className="expense">Gastos por encima de los ingresos · {euro(deficit)}</p>}
    </>:<p className="muted">Sin ingresos ni gastos en el periodo.</p>}
  </Card>;
}
