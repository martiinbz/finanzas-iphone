import React,{useState} from 'react';
import {Icon,Segments,Row,same,find} from './screens';
import {icons,kinds,types,money,day,instant,normalize,upsert,dateLabel} from './core';
import { euro } from './privacy';

const uuid=()=>crypto.randomUUID();
const inputMoney=cents=>cents==null?'':String(cents/100);
const label=(title,field)=><label>{title}{field}</label>;
export function Editor({panel,ledger,today,commit,open,close,balances,showSaved,linkedID,setTab}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [kind,setKind]=useState(panel.item?.kind??panel.kind??'expense');
  const [icon,setIcon]=useState(panel.item?.icon??'tag');
  const item=panel.item;
  async function save(change,after=close) {
    setBusy(true);setError('');
    try {await commit(change);after();}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  function form(action,fields,extra) {
    return <form onSubmit={e=>{
      e.preventDefault();
      if(!busy)save(action(new FormData(e.currentTarget)),()=>{
        close();
        if(panel.type==='movement')showSaved(item?'Movimiento actualizado':kinds[kind]+' '+(kind==='transfer'||kind==='valuation'?'guardada':'guardado'));
      });
    }}>{fields}{extra}<button className="primary save" disabled={busy}>Guardar</button></form>;
  }
  const remove=(what,action)=><button type="button" className="danger" disabled={busy} onClick={()=>{if(confirm('¿Eliminar '+what+'?'))save(action);}}>Eliminar {what}</button>;
  const field=(name,value='',options={})=><input name={name} defaultValue={value} {...options}/>;
  let content;
  if(panel.type==='movement') {
    const accounts=ledger.accounts.filter(a=>!a.isArchived||same(a.id,item?.accountID)||same(a.id,item?.destinationAccountID));
    const categories=ledger.categories.filter(c=>c.kind===kind);
    content=accounts.length?form(f=>book=>{
      const entry={id:item?.id??uuid(),kind,amount:money(f.get('amount'),kind==='valuation'),accountID:f.get('account'),
        concept:String(f.get('concept')).trim()||find(categories,f.get('category'))?.name||kinds[kind],note:String(f.get('note')??item?.note??'').trim(),date:instant(f.get('date'),book.ledger)};
      if(kind==='transfer')entry.destinationAccountID=f.get('destination');
      if(kind==='income'||kind==='expense')entry.categoryID=f.get('category');
      book.ledger.entries=upsert(book.ledger.entries,entry);
    },<>
      {!panel.quick&&<Segments label="Tipo de movimiento" items={Object.entries(kinds)} selected={kind} set={setKind}/>}
      <label className="movement-amount">{kind==='valuation'?'Valor total en euros':'Importe en euros'}
        {field('amount',inputMoney(item?.amount),{inputMode:'decimal',required:true,autoFocus:panel.quick,placeholder:'0,00'})}
      </label>
      <div className="movement-fields">
        {(kind==='income'||kind==='expense')&&label('Categoría',<select key={kind} name="category" aria-label="Categoría" required defaultValue={item?.categoryID??''}><option value="" disabled>Selecciona una categoría</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>)}
        {label('Fecha',field('date',item?day(item.date,ledger).toString():today.toString(),{type:'date',required:true}))}
      </div>
      <label><span>Concepto <small className="muted">Opcional</small></span>{field('concept',item?.concept,{maxLength:300,placeholder:'Ej. Café'})}</label>
      {label(kind==='transfer'?'Cuenta de origen':'Cuenta',<select name="account" required defaultValue={item?.accountID??panel.account??accounts[0].id}>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>)}
      {kind==='transfer'&&label('Cuenta de destino',<select name="destination" defaultValue={item?.destinationAccountID??''} required><option value="" disabled>Selecciona una cuenta</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>)}
      {!panel.quick&&<details className="movement-note" open={Boolean(item?.note)}><summary>{item?.note?'Nota':'Añadir nota'}</summary>{label('Nota opcional',<textarea name="note" defaultValue={item?.note} maxLength={5000}/>)}</details>}
    </>,item&&remove('movimiento',book=>{book.ledger.entries=book.ledger.entries.filter(e=>!same(e.id,item.id));})):
    <><p>Crea una cuenta activa para registrar movimientos.</p><button className="primary" onClick={()=>open({type:'account',returnTo:panel})}>Crear cuenta</button></>;
  } else if(panel.type==='account') {
    content=form(f=>book=>{
      const account={id:item?.id??uuid(),name:String(f.get('name')).trim(),type:f.get('type'),initialBalance:money(f.get('balance'),true),
        openingDate:instant(f.get('date'),book.ledger),isArchived:item?.isArchived??false};
      book.ledger.accounts=upsert(book.ledger.accounts,account);
    },<>
      {label('Nombre',field('name',item?.name,{required:true,maxLength:100}))}
      {label('Tipo de cuenta',<select name="type" defaultValue={item?.type??'bank'}>{Object.entries(types).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select>)}
      {label('Saldo inicial en euros',field('balance',inputMoney(item?.initialBalance),{inputMode:'decimal',required:true}))}
      {label('Fecha inicial',field('date',item?day(item.openingDate,ledger).toString():today.toString(),{type:'date',required:true}))}
    </>);
  } else if(panel.type==='accountDetail') {
    const account=find(ledger.accounts,item.id);
    const entries=ledger.entries.filter(e=>same(e.accountID,item.id)||same(e.destinationAccountID,item.id)).sort((a,b)=>b.date.localeCompare(a.date));
    if(!account)return null;
    content=<><div className="worth"><span>SALDO ACTUAL</span><strong>{euro(balances.get(normalize(item.id))??0)}</strong></div>
      <p>Saldo inicial {euro(account.initialBalance)} · {dateLabel(day(account.openingDate,ledger))}</p>
      <div className="actions"><button onClick={()=>open({type:'account',item:account})}>Editar cuenta</button>
      {account.id===linkedID?<button onClick={()=>{close();setTab('Inversiones')}}>Ver cartera vinculada</button>:!account.isArchived&&<button onClick={()=>open({type:'movement',kind:'valuation',account:account.id})}>Registrar valoración</button>}
      <button disabled={busy} onClick={()=>save(book=>{book.ledger.accounts=upsert(book.ledger.accounts,{...account,isArchived:!account.isArchived});},()=>{})}>{account.isArchived?'Reactivar':'Archivar'}</button>
      {!entries.length&&remove('cuenta',book=>{book.ledger.accounts=book.ledger.accounts.filter(a=>!same(a.id,account.id));})}</div>
      <h2>Movimientos</h2>{entries.map(e=><Row key={e.id} entry={e} ledger={ledger} open={entry=>open({type:'movement',item:entry})}/>)}</>;
  } else if(panel.type==='category') {
    content=form(f=>book=>{
      const cat={id:item?.id??uuid(),kind,name:String(f.get('name')).trim(),icon};
      book.ledger.categories=upsert(book.ledger.categories,cat);
    },<>
      {label('Nombre',field('name',item?.name,{required:true,maxLength:100}))}
      <Segments label="Tipo de categoría" items={Object.entries(kinds).slice(0,2)} selected={kind} set={setKind}/>
      <fieldset><legend>Icono</legend><div className="icon-grid">{icons.map((name,i)=><button type="button" key={name} aria-label={iconNames[i]} aria-pressed={icon===name} onClick={()=>setIcon(name)}><Icon icon={name}/></button>)}</div></fieldset>
    </>,item&&remove('categoría',book=>{
      if(book.ledger.entries.some(e=>same(e.categoryID,item.id)))throw Error('La categoría tiene movimientos. Reasígnalos antes de eliminarla.');
      book.ledger.categories=book.ledger.categories.filter(c=>!same(c.id,item.id));
      book.ledger.budgets=book.ledger.budgets.filter(b=>!same(b.categoryID,item.id));
    }));
  } else if(panel.type==='goal') {
    content=form(f=>book=>{
      const goal={id:item?.id??uuid(),name:String(f.get('name')).trim(),target:money(f.get('target')),
        saved:money(f.get('saved')||'0',true),due:f.get('due')||null};
      if(goal.saved<0)throw Error('El ahorro reservado debe ser positivo o cero.');
      book.ledger.goals=upsert(book.ledger.goals??[],goal);
    },<>
      {label('Nombre de la meta',field('name',item?.name,{required:true,maxLength:100}))}
      {label('Importe objetivo',field('target',inputMoney(item?.target),{inputMode:'decimal',required:true}))}
      {label('Importe ya reservado',field('saved',inputMoney(item?.saved),{inputMode:'decimal',placeholder:'0,00'}))}
      {label('Fecha objetivo (opcional)',field('due',item?.due??'',{type:'date'}))}
      <p className="muted caption">El importe reservado se usa para medir el progreso de tu meta.</p>
    </>,item&&remove('meta',book=>{book.ledger.goals=book.ledger.goals.filter(goal=>!same(goal.id,item.id));}));
  } else if(panel.type==='monthlyGoal') {
    const setTarget=amount=>book=>{
      book.ledger.monthlySavingsTargets??={};
      book.ledger.monthlySavingsTargets[today.toString().slice(0,7)]=amount;
    };
    content=form(f=>book=>setTarget(money(f.get('amount')))(book),<>
      <p>Se aplica desde este mes y se repite hasta que lo cambies.</p>
      {label('Objetivo al mes en euros',field('amount',inputMoney(panel.cap),{inputMode:'decimal',required:true}))}
    </>,panel.cap!==null&&<button type="button" className="danger" disabled={busy} onClick={()=>save(setTarget(null))}>Quitar meta mensual</button>);
  } else if(panel.type==='budget') {
    const updateLimit=amount=>book=>{
      const month=instant(panel.month,book.ledger);
      const existing=book.ledger.budgets.find(b=>same(b.categoryID,item.id)&&day(b.month,book.ledger).equals(panel.month));
      const rule={id:existing?.id??uuid(),categoryID:item.id,month};
      if(amount!==null)rule.amount=amount;
      book.ledger.budgets=upsert(book.ledger.budgets,rule);
    };
    content=form(f=>book=>updateLimit(money(f.get('amount')))(book),<>
      <p>{item.name}. Se aplica desde este mes y se repite hasta que lo cambies.</p>
      {label('Límite mensual en euros',field('amount',inputMoney(panel.cap),{inputMode:'decimal',required:true}))}
    </>,panel.cap!=null&&<button type="button" className="danger" disabled={busy} onClick={()=>save(updateLimit(null))}>Quitar límite desde este mes</button>);
  }
  return <>{error&&<p role="alert" className="error">{error}</p>}{content}</>;
}
const iconNames=['Etiqueta','Compra','Coche','Autobús','Bicicleta','Hogar','Corazón','Salud','Libro','Estudios','Regalo','Efectivo','Trabajo','Ordenador','Ocio','Avión','Viaje','Ropa','Mascotas','Naturaleza','Restaurante','Café','Inversión','Tarjeta'];
