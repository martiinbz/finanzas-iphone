import React,{useState} from 'react';
import {ChevronLeft,ChevronRight,ChevronRight as Next,PlusCircle,ArrowDownLeft,ArrowUpRight,ArrowLeftRight,ChartNoAxesCombined, Tag, ShoppingCart, Car, Bus, Bike, House, Heart, Cross, Book, GraduationCap, Gift, Banknote, Briefcase, Laptop, Gamepad, Plane, Luggage, Shirt, PawPrint, Leaf, Utensils, Coffee, CreditCard} from 'lucide-react';
import {Chart} from './charts';
import {SpendingPace,IncomeUse} from './Insights.jsx';
import {euro, number, signed, day, monthStart, monthLabel, dateLabel, activity, comparison, months, balanceSeries, normalize, history, kinds, types, icons} from './core';

const iconViews=[Tag,ShoppingCart,Car,Bus,Bike,House,Heart,Cross,Book,GraduationCap,Gift,Banknote,Briefcase,Laptop,Gamepad,Plane,Luggage,Shirt,PawPrint,Leaf,Utensils,Coffee,ChartNoAxesCombined,CreditCard];
const kindViews={expense:ArrowUpRight,income:ArrowDownLeft,transfer:ArrowLeftRight,valuation:ChartNoAxesCombined};
export const same=(a,b)=>Boolean(a&&b&&normalize(a)===normalize(b));
export const find=(items,id)=>items.find(item=>same(item.id,id));
export function Icon({icon,kind}) {const Graphic=iconViews[icons.indexOf(icon)]??kindViews[kind]??Tag;return <Graphic size={18} aria-hidden="true"/>;}
export function Card({title,children,className=''}) {return <section className={('card '+className).trim()}>{title&&<h2>{title}</h2>}{children}</section>;}
export function Segments({items,selected,set,label}) {
  return <div className="segments" role="group" aria-label={label}>{items.map(([value,text])=><button key={value} aria-pressed={selected===value} onClick={()=>set(value)}>{text}</button>)}</div>;
}
export function MonthPicker({month,set}) {
  return <div className="month-picker"><button className="icon" aria-label="Mes anterior" onClick={()=>set(month.subtract({months:1}))}><ChevronLeft/></button>
    <strong>{monthLabel(month,true)}</strong><button className="icon" aria-label="Mes siguiente" onClick={()=>set(month.add({months:1}))}><ChevronRight/></button></div>;
}
export function Row({entry,ledger,open}) {
  const category=find(ledger.categories,entry.categoryID);
  const account=find(ledger.accounts,entry.accountID);
  const prefix=entry.kind==='expense'?'−':entry.kind==='income'?'+':'';
  return <button className="row" onClick={()=>open(entry)}>
    <span className={'row-icon '+entry.kind}><Icon icon={category?.icon??(category?'tag':undefined)} kind={entry.kind}/></span>
    <span className="row-main"><strong>{entry.concept}</strong><small>{[category?.name??kinds[entry.kind],account?.name,dateLabel(day(entry.date,ledger))].join(' · ')}</small></span>
    <strong className={entry.kind}>{prefix+euro(entry.amount)}</strong>
  </button>;
}
const editEntry=(open,item)=>open({type:'movement',item});
export function Home({ledger,today,open,balances}) {
  const [range,setRange]=useState('1M'),[picked,setPicked]=useState(5);
  const periodLabels={'1S':'en la última semana','1M':'en el último mes','6M':'en los últimos 6 meses','1A':'en el último año',Todo:'desde el inicio'};
  const [historyKey,setHistoryKey]=useState(0);
  const worth=[...balances.values()].reduce((a,b)=>a+b,0);
  const historical=history(ledger,today,range), chart=historical.map(p=>({...p,label:dateLabel(p.date),worth:p.value}));
  const trend=historical.length?historical.at(-1).value-historical[0].value:0;
  const spent=months(ledger,today).map(m=>({...m,label:monthLabel(m.date)}));
  const {now,before,previous,previousDay}=comparison(ledger,today,today);
  const delta=now.expense-before.expense;
  const note=before.expense ? (delta>0?'+':'')+number(delta/before.expense*100)+' %' : signed(delta);
  return <>
    <Card className="hero-card">
      <div className="worth"><span>Patrimonio total</span><strong>{euro(worth)}</strong></div>
      {ledger.accounts.length>0&&<>
        <p className={'hero-change '+(trend<0?'expense':'income')}>{signed(trend)} {periodLabels[range]}</p>
        <Chart key={historyKey} label="Evolución del patrimonio" rows={chart} series={['worth']} line variant="hero"/>
        <Segments label="Periodo del patrimonio" items={['1S','1M','6M','1A','Todo'].map(v=>[v,v])} selected={range} set={v=>{setRange(v);setHistoryKey(k=>k+1);}}/>
      </>}
    </Card>
    {!ledger.accounts.length?<Card title="Tu dinero, con claridad"><p className="muted">Crea tu primera cuenta con su saldo actual para empezar.</p><button className="primary" onClick={()=>open({type:'account'})}>Crear cuenta</button></Card>:<>
      <Card title="Gasto por mes" className="monthly-card"><div className="amount">{euro(spent[picked].expense)} <small>{monthLabel(spent[picked].date,true)}</small></div>
        <Chart label="Gasto total por mes" rows={spent} series={['expense']} selected={picked} onSelect={setPicked} variant="monthly"/>
        {(now.expense>0||before.expense>0)&&<p className="muted caption">{note} hasta el día {today.day} frente al {previousDay} de {monthLabel(previous)}</p>}
      </Card>
      <div className="metrics"><Metric title="Ingresos del mes" value={now.income} theme="income"/><Metric title="Gastos del mes" value={now.expense} theme="expense"/><Metric title="Ahorro del mes" value={now.net} theme={now.net<0?'expense':'income'}/></div>
    </>}
    <div className="heading-row"><h2>Últimos movimientos</h2><button className="link" onClick={()=>open({type:'list'})}>Ver todos</button></div>
    <div className="rows">{[...ledger.entries].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(e=><Row key={e.id} entry={e} ledger={ledger} open={item=>editEntry(open,item)}/>)}</div>
    {!ledger.entries.length&&<p className="muted">Tus movimientos aparecerán aquí.</p>}
  </>;
}
function Metric({title,value,theme=''}) {return <div className="metric"><span>{title}</span><strong className={theme}>{euro(value)}</strong></div>;}
export function Accounts({ledger,balances,open}) {
  return <>
    <button className="primary" onClick={()=>open({type:'account'})}><PlusCircle size={18}/> Nueva cuenta</button>
    {['bank','cash','investment'].map(type=>{
      const accounts=ledger.accounts.filter(a=>a.type===type);
      if(!accounts.length)return null;
      return <Card key={type} title={types[type]}>{accounts.map(a=><button className="row" key={a.id} onClick={()=>open({type:'accountDetail',item:a})}>
        <span className="row-icon"><Icon icon={type==='cash'?'banknote':type==='bank'?'creditcard':'chart.line.uptrend.xyaxis'}/></span>
        <span className="row-main"><strong>{a.name}</strong>{a.isArchived&&<small>Archivada</small>}</span><strong>{euro(balances.get(normalize(a.id))??0)}</strong><Next size={16}/>
      </button>)}</Card>;
    })}
    {!ledger.accounts.length&&<p className="muted">Añade tus cuentas bancarias, efectivo o inversiones.</p>}
    {ledger.accounts.length>0&&<button className="link" onClick={()=>open({type:'movement',kind:'transfer'})}>Transferir entre cuentas</button>}
  </>;
}
export function Budgets({ledger,today,open}) {
  const [chosen,set]=useState(null),month=chosen??monthStart(today);
  const sums=activity(ledger,month,month.add({months:1}));
  const categories=ledger.categories.filter(c=>c.kind==='expense');
  return <><MonthPicker month={month} set={set}/>{categories.map(category=>{
    const rule=ledger.budgets.filter(b=>same(b.categoryID,category.id)&&day(b.month,ledger).toString()<=month.toString()).sort((a,b)=>b.month.localeCompare(a.month))[0];
    const cap=rule?.amount,spent=sums.categories.get(normalize(category.id))??0,ratio=cap?spent/cap:0;
    return <Card key={category.id}><button className="row" onClick={()=>open({type:'list',category:category.id,month,title:category.name})}>
      <span className="row-icon"><Icon icon={category.icon}/></span><strong className="row-main">{category.name}</strong><Next size={17}/></button>
      <div className="heading-row"><span>{euro(spent)}{cap?' de '+euro(cap):''}</span><strong className={ratio>=1?'expense':''}>{cap?number(ratio*100)+' %':'Sin límite'}</strong></div>
      {cap&&<Progress fraction={ratio} tone={ratio>=1?'red':ratio>=.75?'amber':'green'}/>}
      {cap&&<small className={ratio>1?'expense':'muted'}>{ratio>1?'Exceso de '+euro(spent-cap):euro(cap-spent)+' disponibles'}</small>}
      <button className="link" onClick={()=>open({type:'budget',item:category,month,cap})}>{cap?'Editar presupuesto':'Fijar presupuesto'}</button>
    </Card>;
  })}{!categories.length&&<p className="muted">Crea una categoría de gasto en Ajustes.</p>}</>;
}
function Progress({fraction,tone='red'}) {return <progress className={tone} value={Math.max(0,Math.min(fraction,1))} max={1} aria-label="Proporción"/>;}
export function Summary({ledger,today,open,balances,initialMonth=null}) {
  const [selected,setMonth]=useState(initialMonth),month=selected??monthStart(today),[account,setAccount]=useState(''),[group,setGroup]=useState('Semana'),[rate,setRate]=useState(false);
  const filter=find(ledger.accounts,account)?account:'';
  const {now,before,previous,partial,previousDay}=comparison(ledger,month,today,filter);
  const monthly=months(ledger,month,filter);
  if (partial) monthly[monthly.length-1]={...monthly.at(-1),...now};
  const rows=[];
  const cutoff=partial?today.day:month.daysInMonth;
  const size=group==='Día'?1:7;
  for(let i=0;group!=='Mes'&&i<cutoff;i+=size) {
    const end=Math.min(i+size,cutoff);
    rows.push({label:size===1?String(i+1):`${i+1}–${end}`,...activity(ledger,month.add({days:i}),month.add({days:end}),filter)});
  }
  const chartRows=group==='Mes'?monthly.map(m=>({...m,label:monthLabel(m.date)})):rows;
  const categories=ledger.categories.filter(c=>c.kind==='expense').map(c=>({...c,spent:now.categories.get(normalize(c.id))??0,prior:before.categories.get(normalize(c.id))??0}));
  const changes=categories.map(c=>({...c,delta:c.spent-c.prior})).filter(c=>c.delta).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,5);
  const categoryRows=categories.filter(c=>c.spent>0).sort((a,b)=>b.spent-a.spent);
  const detail=c=>open({type:'list',category:c.id,account:filter,month,through:partial?today:null,title:c.name});
  let available=0,invested=0;
  for(const a of ledger.accounts) {
    const balance=balances.get(normalize(a.id))??0;
    if(a.type==='investment')invested+=balance;else available+=balance;
  }
  return <>
    <div className="summary-filters">
      <MonthPicker month={month} set={setMonth}/>
      <select aria-label="Filtrar por cuenta" value={filter} onChange={e=>setAccount(e.target.value)}><option value="">Todas las cuentas</option>{ledger.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
    </div>
    <SpendingPace key={month.toString()+filter} {...{ledger,month,today}} account={filter}
      onSelect={through=>open({type:'list',month,account:filter,through,expenseOnly:true,title:'Gastos hasta el día '+through.day})}/>
    <IncomeUse summary={now} categories={ledger.categories} detail={(id,name)=>detail({id,name})}/>
    <div className="metrics"><Metric title="Ingresos" value={now.income} theme="income"/><Metric title="Gastos" value={now.expense} theme="expense"/><Metric title="Ahorro neto" value={now.net}/></div>
    <Card title="Ingresos y gastos"><Segments label="Agrupar movimientos" items={['Día','Semana','Mes'].map(v=>[v,v])} selected={group} set={setGroup}/>
      <Chart key={group+month.toString()+filter} rows={chartRows} series={['income','expense']} label="Ingresos y gastos por periodo"/>
      <div className="legend"><span className="income">● Ingresos</span><span className="expense">● Gastos</span></div>
    </Card>
    <Card title="Gastos por categoría">{categoryRows.length?categoryRows.map(c=><button className="category-stat" key={c.id} onClick={()=>detail(c)}>
      <span className="heading-row"><span className="inline"><Icon icon={c.icon}/>{c.name}</span><span>{euro(c.spent)} <small>{number(c.spent/now.expense*100)} %</small></span></span><Progress fraction={c.spent/now.expense}/>
    </button>):<p className="muted">Sin gastos en el mes seleccionado.</p>}</Card>
    <Card title="Variación por categoría"><p className="muted caption">{partial?`Hasta el día ${today.day} frente al ${previousDay} de ${monthLabel(previous)}`:'Frente al mes anterior'}</p>
      <div className="heading-row"><span className="income">Ingresos {signed(now.income-before.income)}</span><span className="expense">Gastos {signed(now.expense-before.expense)}</span></div>
      {changes.length?changes.map(c=><button className="category-stat" key={c.id} onClick={()=>detail(c)}>
        <span className="heading-row"><span>{c.name}</span><span className={c.delta>0?'expense':'income'}>{signed(c.delta)}</span></span><Progress fraction={Math.abs(c.delta/changes[0].delta)} tone={c.delta>0?'red':'green'}/>
      </button>):<p className="muted">Sin cambios de gasto por categoría.</p>}
    </Card>
    <Card title="Evolución del ahorro"><strong>{signed(monthly.at(-1).net)}{monthly.at(-1).rate!==null?' · '+number(monthly.at(-1).rate)+' % de los ingresos':''}</strong>
      <Segments label="Medida de ahorro" items={[[false,'Euros'],[true,'% de ingresos']]} selected={rate} set={setRate}/>
      <Chart key={String(rate)+month.toString()+filter} rows={monthly.map(m=>({label:monthLabel(m.date),savings:rate?m.rate:m.net}))} series={['savings']} label="Ahorro neto por mes" format={rate?v=>number(v)+' %':euro}/>
      <details className="savings-detail"><summary>Ver cantidades por mes</summary>
        {monthly.map(period=><div className="heading-row" key={period.date.toString()}><span>{monthLabel(period.date,true)}</span><strong className={period.net<0?'expense':'income'}>{signed(period.net)}</strong></div>)}
      </details>
    </Card>
    <Card title="Dónde está tu dinero"><p className="muted caption">Saldos actuales de todas las cuentas</p>
      {available>=0&&invested>=0&&available+invested>0&&<div className="allocation" aria-hidden="true"><span style={{width:available/(available+invested)*100+'%'}}/></div>}
      <div className="legend"><span className="available">● Disponible {euro(available)}</span><span className="invested">● Invertido {euro(invested)}</span></div>
    </Card>
  </>;
}
