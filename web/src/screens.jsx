import {virtualID} from './portfolio';
import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ChevronRight as Next,Plus,PlusCircle,Pencil,ArrowDownLeft,ArrowUpRight,ArrowLeftRight,ChartNoAxesCombined, Tag, ShoppingCart, Car, Bus, Bike, House, Heart, Cross, Book, GraduationCap, Gift, Banknote, Briefcase, Laptop, Gamepad, Plane, Luggage, Shirt, PawPrint, Leaf, Utensils, Coffee, CreditCard} from 'lucide-react';
import {Chart} from './charts';
import {IncomeUse} from './Insights.jsx';
import {day,monthStart,monthLabel,dateLabel,activity,comparison,months,normalize,history,kinds,types,icons} from './core';
import { euro, number, signed } from './privacy';
import {periodBounds,periodSeries,spendingCount,stepPeriod} from './dashboard';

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
export function Row({entry,ledger,open,scope}) {
  const category=find(ledger.categories,entry.categoryID);
  const account=find(ledger.accounts,entry.accountID);
  const destination=find(ledger.accounts,entry.destinationAccountID);
  const prefix=entry.kind==='transfer'&&scope?(same(scope,entry.destinationAccountID)?'+':'−'):entry.kind==='expense'?'−':entry.kind==='income'?'+':'';
  const accountLabel=entry.kind==='transfer'?[account?.name,destination?.name].filter(Boolean).join(' → '):account?.name;
  return <button className="row" onClick={()=>open(entry)}>
    <span className={'row-icon '+entry.kind}><Icon icon={category?.icon??(category?'tag':undefined)} kind={entry.kind}/></span>
    <span className="row-main"><strong>{entry.concept}</strong><small>{[category?.name??kinds[entry.kind],accountLabel,dateLabel(day(entry.date,ledger))].filter(Boolean).join(' · ')}</small></span>
    <strong className={entry.kind}>{prefix+euro(entry.amount)}</strong>
  </button>;
}
const editEntry=(open,item)=>open({type:'movement',item});
export function Home({setTab,ledger,today,open,balances}) {
  const [range,setRange]=useState('1M'),[picked,setPicked]=useState(5);
  const periodLabels={'1S':'en la última semana','1M':'en el último mes','6M':'en los últimos 6 meses','1A':'en el último año',Todo:'desde el inicio'};
  const [historyKey,setHistoryKey]=useState(0);
  const worth=[...balances.values()].reduce((a,b)=>a+b,0);
  const liquid=ledger.accounts.filter(a=>a.type!=='investment');
  const historical=history({...ledger,accounts:liquid},today,range,true), chart=historical.map(p=>({...p,label:dateLabel(p.date),worth:p.value}));
  const trend=historical.length?historical.at(-1).value-historical[0].value:0;
  const spent=months(ledger,today).map(m=>({...m,label:monthLabel(m.date)}));
  const {now,before,previous,previousDay}=comparison(ledger,today,today);
  const delta=now.expense-before.expense;
  const note=before.expense ? (delta>0?'+':'')+number(delta/before.expense*100)+' %' : signed(delta);
  return <>
    <Card className="hero-card">
      <button className="worth worth-link" onClick={()=>setTab('Cuentas')}><span>Patrimonio total · Ver cuentas ›</span><strong>{euro(worth)}</strong></button>
      {liquid.length>0&&<>
        <p className={'hero-change '+(trend<0?'expense':'income')}>{signed(trend)} {periodLabels[range]} · Sin inversiones</p>
        <Chart key={historyKey} label="Patrimonio sin inversiones" rows={chart} series={['worth']} line variant="hero"/>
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
    <div className="heading-row"><h2>Últimos movimientos</h2><button className="link" onClick={()=>open({type:'list',allMonths:true})}>Ver todos</button></div>
    <div className="rows">{[...ledger.entries].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(e=><Row key={e.id} entry={e} ledger={ledger} open={item=>editEntry(open,item)}/>)}</div>
    {!ledger.entries.length&&<p className="muted">Tus movimientos aparecerán aquí.</p>}
  </>;
}
function Metric({title,value,theme=''}) {return <div className="metric"><span>{title}</span><strong className={theme}>{euro(value)}</strong></div>;}
export function Accounts({ledger,balances,open,linkedID,setTab,commit}) {
  const choices=ledger.accounts.filter(a=>!a.isArchived&&a.type==='investment');
  const accounts=linkedID===virtualID?[...ledger.accounts,{id:virtualID,name:'Cartera de inversión',type:'investment'}]:ledger.accounts;
  const [selected,setSelected]=useState(null);
  const rail=useRef(null),timer=useRef(null);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const account=find(accounts,selected);
  const cards=[null,...accounts];
  const selectedIndex=Math.max(0,cards.indexOf(account));
  const total=[...balances.values()].reduce((sum,value)=>sum+value,0);
  const entries=ledger.entries.filter(e=>!account||same(e.accountID,account.id)||same(e.destinationAccountID,account.id)).sort((a,b)=>b.date.localeCompare(a.date));
  const active=ledger.accounts.filter(item=>!item.isArchived);
  const cardOffset=(node,index)=>Math.min(node.scrollWidth-node.clientWidth,node.children[index].offsetLeft-node.children[0].offsetLeft);
  function choose(index){
    const node=rail.current;
    setSelected(cards[index]?.id??null);
    node.scrollTo({left:cardOffset(node,index),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  if(!accounts.length)return <Card title="Cuentas"><p className="muted">Añade tus cuentas bancarias, efectivo o inversiones.</p><button className="primary" onClick={()=>open({type:'account'})}>Nueva cuenta</button></Card>;
  return <>
    <div className="account-rail" ref={rail} aria-label="Saldos de cuentas" onScroll={event=>{
      const node=event.currentTarget;
      clearTimeout(timer.current);
      timer.current=setTimeout(()=>{
        const nearest=cards.reduce((best,_,i)=>Math.abs(cardOffset(node,i)-node.scrollLeft)<Math.abs(cardOffset(node,best)-node.scrollLeft)?i:best,0);
        setSelected(cards[nearest]?.id??null);
      },90);
    }}>
      {cards.map(item=><section className="account-slide worth" key={item?.id??'total'} aria-label={item?.name??'Saldo total'}>
        <span>{item?.name??'Saldo total'}</span><strong>{euro(item?balances.get(normalize(item.id))??0:total)}</strong>
        <small>{item?(item.isArchived?'Archivada · ':'')+(item.id===linkedID?'Cartera vinculada':types[item.type]):accounts.length+' '+(accounts.length===1?'cuenta':'cuentas')}</small>
      </section>)}
    </div>
    <div className="account-controls">
      <button className="icon" aria-label="Cuenta anterior" disabled={selectedIndex===0} onClick={()=>choose(selectedIndex-1)}><ChevronLeft/></button>
      <select aria-label="Seleccionar cuenta" value={selectedIndex} onChange={event=>choose(Number(event.target.value))}>
        {cards.map((item,index)=><option key={item?.id??'total'} value={index}>{item?.name??'Todas las cuentas'}</option>)}
      </select>
      <button className="icon" aria-label="Cuenta siguiente" disabled={selectedIndex===cards.length-1} onClick={()=>choose(selectedIndex+1)}><ChevronRight/></button>
    </div>
    {linkedID&&<button className="link" onClick={()=>setTab('Inversiones')}>Ver cartera de inversión · {euro(balances.get(normalize(linkedID)))}</button>}
    {linkedID&&choices.length>1&&<label>Cuenta vinculada a la cartera<select value={linkedID} onChange={e=>{const id=e.target.value;commit(book=>{book.ledger.portfolioAccountID=id}).catch(err=>alert(err.message))}}>{choices.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
    {account?.id!==virtualID&&<div className="account-actions">
      <button disabled={!active.length||account?.isArchived} onClick={()=>open({type:'movement',account:account?.id})}><Plus size={17}/> Añadir</button>
      <button disabled={active.length<2||account?.isArchived} onClick={()=>open({type:'movement',kind:'transfer',account:account?.id})}><ArrowLeftRight size={17}/> Transferir</button>
      {account?<button onClick={()=>open({type:'account',item:account})}><Pencil size={17}/> Editar</button>:
        <button onClick={()=>open({type:'account'})}><PlusCircle size={17}/> Nueva cuenta</button>}
    </div>}
    {account&&account.id!==virtualID&&<button className="link" onClick={()=>open({type:'accountDetail',item:account})}>Gestionar cuenta</button>}
    <div className="heading-row"><h2>Movimientos</h2><button className="link" onClick={()=>open({type:'list',account:account?.id,allMonths:true})}>Ver todos</button></div>
    <Card>{entries.length?entries.slice(0,8).map(item=><Row key={item.id} entry={item} ledger={ledger} scope={account?.id} open={entry=>editEntry(open,entry)}/>):
      <p className="muted">Sin movimientos en esta cuenta.</p>}</Card>
  </>;
}
export function Budgets({ledger,today,open}) {
  const [chosen,set]=useState(null),month=chosen??monthStart(today);
  const sums=activity(ledger,month,month.add({months:1}));
  const categories=ledger.categories.filter(c=>c.kind==='expense');
  return <><MonthPicker month={month} set={set}/>{categories.map(category=>{
    const rule=ledger.budgets.filter(b=>same(b.categoryID,category.id)&&day(b.month,ledger).toString()<=month.toString()).sort((a,b)=>b.month.localeCompare(a.month))[0];
    const cap=rule?.amount,spent=sums.categories.get(normalize(category.id))??0,ratio=cap?spent/cap:0;
    return <Card key={category.id}><button className="row" onClick={()=>open({type:'list',category:category.id,month,title:category.name,categoryHistory:true})}>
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
  const [selected,setSelected]=useState(initialMonth),[unit,setUnit]=useState('month'),[account,setAccount]=useState(''),[rate,setRate]=useState(false);
  const [paceSelection,setPaceSelection]=useState(null);
  const anchor=selected??today;
  const filter=find(ledger.accounts,account)?account:'';
  const {range,previous,partial,elapsed,total}=periodBounds(unit,anchor,today);
  const {start,end}=range;
  const now=activity(ledger,start,end,filter),before=activity(ledger,previous.start,previous.end,filter);
  const delta=now.net-before.net,expenseCount=spendingCount(ledger,range,filter);
  const group=unit==='year'?'month':'day';
  const labelRow=row=>group==='month'?monthLabel(row.date):dateLabel(row.date);
  const chartRows=periodSeries(ledger,range,group,filter).map(row=>({...row,label:labelRow(row)}));
  const oldRows=periodSeries(ledger,previous,group,filter);
  let currentSpend=0,previousSpend=0;
  const paceRows=Array.from({length:Math.max(chartRows.length,oldRows.length)},(_,index)=>{
    const row=chartRows[index],old=oldRows[index];
    if(row)currentSpend+=row.expense;
    if(old)previousSpend+=old.expense;
    return {label:row?.label??(group==='month'?monthLabel(old.date):String(index+1)),expense:row?currentSpend:null,previous:old?previousSpend:null};
  });
  const paceKey=unit+start.toString()+filter;
  const paceIndex=paceSelection?.key===paceKey?paceSelection.index:null;
  const paceEnd=chartRows[paceIndex]?.end;
  const month=monthStart(anchor);
  const monthly=unit==='year'?chartRows:months(ledger,month,filter).map(row=>{
    if(!row.date.equals(monthStart(today)))return row;
    return {...row,...activity(ledger,row.date,today.add({days:1}),filter)};
  });
  const closed=monthly.filter(row=>row.date.add({months:1}).toString()<=today.add({days:1}).toString());
  const mean=closed.length?Math.round(closed.reduce((sum,row)=>sum+row.net,0)/closed.length):null;
  const caption=partial?'Hasta el mismo punto del periodo anterior':'Frente al periodo anterior';
  const title={day:'del día',week:'de la semana',month:'de '+start.toLocaleString('es-ES',{month:'long'}),year:'del año'}[unit];
  const periodLabel=unit==='day'?dateLabel(start)+' '+start.year:unit==='week'?dateLabel(start)+' – '+dateLabel(start.add({days:6}))+' '+start.add({days:6}).year:unit==='year'?String(start.year):monthLabel(start,true);
  const categories=ledger.categories.filter(c=>c.kind==='expense').map(c=>({...c,spent:now.categories.get(normalize(c.id))??0,prior:before.categories.get(normalize(c.id))??0}));
  const changes=categories.map(c=>({...c,delta:c.spent-c.prior})).filter(c=>c.delta).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,5);
  const categoryRows=categories.filter(c=>c.spent>0).sort((a,b)=>b.spent-a.spent);
  const detail=c=>open({type:'list',category:c.id,account:filter,range,title:c.name});
  let available=0,invested=balances.get(virtualID)??0;
  for(const a of ledger.accounts) {
    const balance=balances.get(normalize(a.id))??0;
    if(a.type==='investment')invested+=balance;else available+=balance;
  }
  return <>
    <Segments label="Periodo de estadísticas" items={[[ 'day','Día'],['week','Semana'],['month','Mes'],['year','Año']]} selected={unit} set={setUnit}/>
    <div className="summary-filters">
      <div className="month-picker summary-period">
        <button className="icon" aria-label="Periodo anterior" onClick={()=>setSelected(stepPeriod(unit,anchor,-1))}><ChevronLeft/></button>
        <strong>{periodLabel}</strong>
        <button className="icon" aria-label="Periodo siguiente" disabled={stepPeriod(unit,anchor,1).toString()>today.toString()} onClick={()=>setSelected(stepPeriod(unit,anchor,1))}><ChevronRight/></button>
      </div>
      <select aria-label="Filtrar por cuenta" value={filter} onChange={e=>setAccount(e.target.value)}><option value="">Todas las cuentas</option>{ledger.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
    </div>
    <Card className="summary-balance">
      <div className="worth"><span>Balance {title}</span><strong>{euro(now.net)}</strong></div>
      <small className={'summary-delta '+(delta<0?'expense':'income')}>{signed(delta)} · {caption.toLocaleLowerCase('es')}</small>
      <div className="balance-break">
        <div><small>Ingresos</small><strong className="income">{euro(now.income)}</strong></div>
        <div><small>Gastos</small><strong className="expense">{euro(now.expense)}</strong></div>
      </div>
      <div className="heading-row balance-rate"><small>Tasa de ahorro</small><strong className={now.rate<0?'expense':now.rate>0?'income':''} title={now.rate===null?'Sin ingresos en el periodo':undefined}>{now.rate===null?'—':number(now.rate)+' %'}</strong></div>
    </Card>
    {unit==='year'&&<SavingsCard {...{monthly,mean,rate,setRate,filter,open}}/>}
    <Card title="Ritmo de gasto">
      <div className="heading-row"><small>{signed(now.expense-before.expense)} · {caption.toLocaleLowerCase('es')}</small>{unit!=='day'&&<small>{elapsed} de {total} días</small>}</div>
      <div className="pace-metrics"><div><small>Gastado</small><strong>{euro(now.expense)}</strong></div>
        <div><small>Media diaria</small><strong>{elapsed?euro(Math.round(now.expense/elapsed)):'—'}</strong></div>
        <div><small>Media por gasto</small><strong>{expenseCount?euro(Math.round(now.expense/expenseCount)):'—'}</strong></div></div>
      <small>{expenseCount} {expenseCount===1?'gasto registrado':'gastos registrados'}</small>
      {unit!=='day'&&<>
        <div className="legend"><span className="expense">● Periodo seleccionado</span><span className="muted">– – Periodo anterior</span></div>
        <Chart key={paceKey} rows={paceRows} series={['expense','previous']} label="Gasto acumulado frente al periodo anterior" line variant="pace"
          selected={paceIndex} onSelect={index=>setPaceSelection({key:paceKey,index})}/>
      </>}
      <button className="link" onClick={()=>open({type:'list',range:{start,end:paceEnd??end},account:filter,expenseOnly:true,title:'Gastos del periodo'})}>
        {paceEnd?'Ver gastos hasta el '+dateLabel(paceEnd.subtract({days:1})):'Ver gastos del periodo'}
      </button>
    </Card>
    <Card title="Gastos por categoría">{categoryRows.length?categoryRows.map(c=><button className="category-stat" key={c.id} onClick={()=>detail(c)}>
      <span className="heading-row"><span className="inline"><Icon icon={c.icon}/>{c.name}</span><span>{euro(c.spent)} <small>{number(c.spent/now.expense*100)} %</small></span></span><Progress fraction={c.spent/now.expense}/>
    </button>):<p className="muted">Sin gastos en el periodo seleccionado.</p>}</Card>
    <Card title="Variación por categoría"><p className="muted caption">{caption}</p>
      <div className="heading-row"><span className="income">Ingresos {signed(now.income-before.income)}</span><span className="expense">Gastos {signed(now.expense-before.expense)}</span></div>
      {changes.length?changes.map(c=><button className="category-stat" key={c.id} onClick={()=>detail(c)}>
        <span className="heading-row"><span>{c.name}</span><span className={c.delta>0?'expense':'income'}>{signed(c.delta)}</span></span><Progress fraction={Math.abs(c.delta/changes[0].delta)} tone={c.delta>0?'red':'green'}/>
      </button>):<p className="muted">Sin cambios de gasto por categoría.</p>}
    </Card>
    {unit!=='year'&&<SavingsCard {...{monthly,rate,setRate,filter,open}}/>}
    <IncomeUse summary={now} categories={ledger.categories} detail={(id,name)=>detail({id,name})}/>
    <Card title="Ingresos y gastos">
      <Chart key={unit+start.toString()+filter} rows={chartRows} series={['income','expense']} label="Ingresos y gastos por periodo"/>
      <div className="legend"><span className="income">● Ingresos</span><span className="expense">● Gastos</span></div>
    </Card>
    <Card title="Dónde está tu dinero"><p className="muted caption">Saldos actuales de todas las cuentas</p>
      {available>=0&&invested>=0&&available+invested>0&&<div className="allocation" aria-hidden="true"><span style={{width:available/(available+invested)*100+'%'}}/></div>}
      <div className="legend"><span className="available">● Disponible {euro(available)}</span><span className="invested">● Invertido {euro(invested)}</span></div>
    </Card>
  </>;
}
function SavingsCard({monthly,mean,rate,setRate,filter,open}) {
  const latest=monthly.at(-1);
  const [selected,setSelected]=useState(null);
  const current=monthly.find(row=>row.date.toString()===selected)??latest;
  const index=monthly.indexOf(current);
  const openMonth=period=>open({type:'list',month:period.date,account:filter,title:'Movimientos de '+monthLabel(period.date,true)});
  return <Card title="Evolución del ahorro">
    {mean!=null&&<small>Media de los meses cerrados · {signed(mean)}</small>}
    {latest&&<strong>{signed(current.net)}{current.rate!==null?' · '+number(current.rate)+' % de los ingresos':''} <small>{monthLabel(current.date,true)}</small></strong>}
    <Segments label="Medida de ahorro" items={[[false,'Euros'],[true,'% de ingresos']]} selected={rate} set={setRate}/>
    <Chart key={String(rate)+(latest?.date.toString()??'')+filter} rows={monthly.map(m=>({label:monthLabel(m.date),savings:rate?m.rate:m.net}))} selected={index} onSelect={i=>setSelected(monthly[i].date.toString())} series={['savings']} label="Ahorro neto por mes" format={rate?v=>number(v)+' %':euro}/>
    <details className="savings-detail"><summary>Ver cantidades por mes</summary>
      {monthly.map(period=><button className="row heading-row" key={period.date.toString()} onClick={()=>openMonth(period)}><span>{monthLabel(period.date,true)}</span><strong className={period.net<0?'expense':'income'}>{signed(period.net)}</strong></button>)}
    </details>
  </Card>;
}
