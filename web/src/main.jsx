import { isPrivate, togglePrivacy, subscribePrivacy } from './privacy';
import React,{useState,useEffect,useRef,useMemo,useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {House,TrendingUp,ChartNoAxesColumn,ChartPie,Plus,Settings,Eye,EyeOff,Leaf,X,Search} from 'lucide-react';
import {supabase,readBook,watchBook,synchronize,editBook,dirty,resolve} from './sync';
import {validate,today as bookToday,balanceSeries,normalize,day,dateLabel,monthStart,monthLabel,kinds,months,activity} from './core';
import { euro } from './privacy';
import {Home,Accounts,Summary,Card,Row,Icon,MonthPicker,same,find} from './screens';
import {Chart} from './charts';
import {inRange,matchesMovement} from './dashboard';
import {Editor} from './editors';
import {ShortcutSettings} from './ShortcutSettings';
import {Plan} from './Planning';
import {CSVReview} from './CSVReview';
import {NotificationSettings,disableMonthlyPush} from './NotificationSettings';
import './style.css';
import {useDaily} from './Daily';
import {usePrices} from './Prices';
import {portfolioBalances} from './portfolio';
import {Investments} from './Investments';

const quickPath='/nuevo-gasto';
const recoveryPath='/auth/recovery';
function Auth({recovery,done}) {
  const [mode,setMode]=useState('login'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget),email=String(fields.get('email')??'').trim(), password=String(fields.get('password')??'');
    setBusy(true);setMessage('');
    try {
      let result;
      if(recovery)result=await supabase.auth.updateUser({password});
      else if(mode==='register')result=await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/auth/callback'}});
      else if(mode==='reset')result=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+recoveryPath});
      else result=await supabase.auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      if(recovery)done();
      else if(mode==='reset'||(mode==='register'&&!result.data.session))setMessage('Consulta tu correo para continuar.');
    }catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  return <main className="auth"><div className="auth-brand"><Leaf size={33}/><h1>Finanzas</h1></div>
    <Card title={recovery?'Nueva contraseña':mode==='register'?'Crear cuenta':mode==='reset'?'Recuperar contraseña':'Inicia sesión'}>
      <form key={mode} onSubmit={submit}>
        {!recovery&&<label>Correo electrónico<input name="email" required type="email" autoComplete="email"/></label>}
        {mode!=='reset'&&<label>Contraseña<input name="password" required minLength={mode==='login'&&!recovery?1:8} type="password" autoComplete={mode==='login'&&!recovery?'current-password':'new-password'}/></label>}
        <button className="primary" disabled={busy}>{busy?'Un momento…':recovery?'Guardar contraseña':mode==='reset'?'Enviar enlace':mode==='register'?'Crear cuenta':'Entrar'}</button>
      </form>
      {message&&<p role="status">{message}</p>}
      {!recovery&&<div className="actions">{mode==='login'?<><button className="link" onClick={()=>{setMode('register');setMessage('');}}>Crear cuenta</button><button className="link" onClick={()=>{setMode('reset');setMessage('');}}>Olvidé mi contraseña</button></>:<button className="link" onClick={()=>{setMode('login');setMessage('');}}>Volver a iniciar sesión</button>}</div>}
    </Card>
  </main>;
}
function App() {
  const [user,setUser]=useState(undefined),[recovery,setRecovery]=useState(false);
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY'||(session && location.pathname===recoveryPath))setRecovery(true);
      setUser(previous=>previous?.id===session?.user.id&&previous!==undefined?previous:session?.user??null);
    });
    return ()=>subscription.unsubscribe();
  },[]);
  if(user===undefined)return <main className="auth" role="status">Preparando Finanzas…</main>;
  if(!user||recovery)return <Auth recovery={Boolean(user&&recovery)} done={()=>{history.replaceState(null,'','/');setRecovery(false);}}/>;
  return <LedgerApp key={user.id} user={user}/>;
}
const tabs=[['Inicio',House],['Inversiones',TrendingUp],['Plan',ChartNoAxesColumn],['Resumen',ChartPie]];
function LedgerApp({user}) {
  const hidden=useSyncExternalStore(subscribePrivacy,isPrivate);
  const owner=normalize(user.id);
  const requestedMonth=new URLSearchParams(location.search).get('resumen');
  const reportMonth=/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth??'')?requestedMonth:null;
  const [state,setState]=useState(null),[status,setStatus]=useState('Descargando tu libro…'),[tab,setTab]=useState(reportMonth?'Resumen':new URLSearchParams(location.search).has('aportaciones')?'Inversiones':'Inicio');
  const [panel,setPanel]=useState(location.pathname===quickPath?{type:'movement',quick:true}:null);
  const [closing,setClosing]=useState(false),[saved,setSaved]=useState('');
  const [notice,setNotice]=useState('');
  const [active,setActive]=useState(0);
  const syncTask=useRef(null), alive=useRef(true),closeTimer=useRef(null),toastTimer=useRef(null);
  useEffect(()=>()=>{clearTimeout(closeTimer.current);clearTimeout(toastTimer.current);},[]);
  const runSync=()=>{
    if(syncTask.current)return syncTask.current;
    const task=(async()=>{
      try{
        let next=await synchronize(owner);
        if(dirty(next)&&!next.conflict)next=await synchronize(owner);
        if(alive.current){setState(next);setStatus(next.conflict?'Conflicto entre dispositivos':dirty(next)?'Cambios pendientes':next.confirmedAt?'Sincronizado':'Libro preparado');}
      }catch{
        if(alive.current)setStatus(navigator.onLine?'No se pudo sincronizar. Toca para reintentar.':'Sin conexión');
      }
    })();
    syncTask.current=task;
    task.finally(()=>{if(syncTask.current===task)syncTask.current=null;});
    return task;
  };
  useEffect(()=>{
    alive.current=true;
    const refresh=()=>readBook(owner).then(value=>{if(alive.current&&value)setState(value);}).catch(()=>{});
    refresh().then(runSync);
    const stop=watchBook(owner,refresh);
    const resume=()=>{if(document.visibilityState==='visible'){setActive(n=>n+1);runSync();}};
    const timer=setInterval(resume,30000);
    window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
    return ()=>{alive.current=false; stop();clearInterval(timer);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
  },[owner]);
  async function commit(change) {
    const next=await editBook(owner,change);
    setState(next);setStatus('Cambios pendientes');
    runSync().then(async()=>{if(dirty(await readBook(owner)))runSync();}).catch(()=>{});
  }
  function open(next) {
    clearTimeout(closeTimer.current);
    setClosing(false);
    setPanel(next);
  }
  function close() {
    if(panel?.returnTo){open(panel.returnTo);return;}
    if(closing)return;
    const finish=()=>{
      if(location.pathname===quickPath)history.replaceState(null,'','/');
      open(null);
    };
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
    setClosing(true);
    closeTimer.current=setTimeout(finish,220);
  }
  function showSaved(message) {
    clearTimeout(toastTimer.current);
    setSaved(message);
    toastTimer.current=setTimeout(()=>setSaved(''),2700);
  }
  async function signOut() {
    if(dirty(await readBook(owner))&&!confirm('Hay cambios pendientes. ¿Conservarlos en este dispositivo y cerrar sesión?'))return;
    await disableMonthlyPush().catch(()=>{});
    const {error}=await supabase.auth.signOut({scope:'local'});
    if(error)setNotice(error.message);
  }
  const ledger=state?.book.ledger;
  const today=useMemo(()=>ledger?bookToday(ledger):null,[ledger,active]);
  const quotes=usePrices(ledger?.investments?.assets??[]);
  useDaily(ledger?.investments,quotes,commit,active,!!state?.conflict);
  const base=useMemo(()=>ledger?balanceSeries(ledger,[today])[0]:null,[ledger,today]);
  const {balances,linkedID}=portfolioBalances(ledger,base,quotes);
  if(!ledger)return <main className="auth"><h1>Finanzas</h1><p role="status">{status}</p><button onClick={runSync}>Reintentar</button><button onClick={signOut}>Cerrar sesión</button></main>;
  if(state.conflict)return <main className="auth"><Card title="El libro cambió en otro dispositivo">
    <p>Exporta tu copia local si quieres conservar ambas versiones.</p><button onClick={()=>download('Finanzas-copia-local.json',JSON.stringify(state.book,null,2),'application/json')}>Exportar copia local</button>
    <div className="actions">{[[true,'Conservar la copia local'],[false,'Usar la copia del servidor']].map(([local,text])=><button key={text} onClick={async()=>{
      if(!confirm(text+' y sustituir la otra versión?'))return;
      try{setState(await resolve(owner,local));runSync();}catch(e){setNotice(e.message);}
    }}>{text}</button>)}</div>{notice&&<p role="alert">{notice}</p>}
  </Card></main>;
  const props={quotes,linkedID,commit,setTab,ledger,today,open,balances,initialMonth:reportMonth?monthStart(reportMonth+'-01'):null};
  const Screen={Inicio:Home,Inversiones:Investments,Cuentas:Accounts,Plan,Resumen:Summary}[tab];
  const titles={movement:panel?.quick?'Nuevo gasto rápido':panel?.item?'Editar movimiento':'Nuevo movimiento',account:panel?.item?'Editar cuenta':'Nueva cuenta',accountDetail:panel?.item?.name,category:panel?.item?'Editar categoría':'Nueva categoría',budget:'Presupuesto mensual',goal:panel?.item?'Editar meta':'Nueva meta',monthlyGoal:'Meta de ahorro mensual',csv:'Importar movimientos CSV',settings:'Ajustes',categories:'Categorías',list:panel?.title??'Movimientos'};
  return <div className="shell">
    <main className="screen" key={tab}>
      <header>{tab==='Cuentas'&&<button onClick={()=>setTab('Inicio')}>‹ Inicio</button>}<h1>{tab}</h1><div className="privacy-actions">
        <button type="button" className="icon" aria-label={hidden?'Mostrar saldos':'Ocultar saldos'} onClick={togglePrivacy}>
          {hidden?<EyeOff size={19}/>:<Eye size={19}/>}
        </button>
        <button className="icon" aria-label="Ajustes" onClick={()=>{setNotice('');open({type:'settings'});}}><Settings/></button></div></header>
      {status!=='Sincronizado'&&status!=='Libro preparado'&&<button className="status" onClick={runSync}>{status}</button>}
      <Screen {...props}/>
    </main>
    <nav aria-label="Pestañas">{tabs.slice(0,2).map(([label,Graphic])=><Tab key={label} {...{label,Graphic,tab,setTab}}/>)}
      <button className="add" aria-label="Nuevo movimiento" onClick={()=>open({type:'movement'})}><Plus size={30}/></button>
      {tabs.slice(2).map(([label,Graphic])=><Tab key={label} {...{label,Graphic,tab,setTab}}/>)}</nav>
    {saved&&<div className="saved-toast" role="status">{saved}</div>}
    {panel&&<Sheet title={titles[panel.type]} {...{close,closing}} movement={panel.type==='movement'}>
      {hidden && (['csv','budget','monthlyGoal'].includes(panel.type) || (panel.item && ['movement','account','goal'].includes(panel.type)))?
       <button className="primary" onClick={togglePrivacy}>Mostrar saldos para continuar</button>:
       panel.type==='settings'?<SettingsBody {...{user,state,runSync,open,signOut,commit,notice,setNotice}}/>:
       panel.type==='categories'?<><button className="primary" onClick={()=>open({type:'category',returnTo:panel})}>Nueva categoría</button>
         {['expense','income'].map(kind=><Card key={kind} title={kind==='expense'?'Gastos':'Ingresos'}>{ledger.categories.filter(c=>c.kind===kind).map(c=><button className="row" key={c.id} onClick={()=>open({type:'category',item:c,returnTo:panel})}><Icon icon={c.icon}/>{c.name}</button>)}</Card>)}</>:
       panel.type==='list'?<MovementList key={panel.category??'all'} {...{panel,ledger,today,open}}/>:
       panel.type==='csv'?<CSVReview {...{ledger,commit,close}}/>:
       <Editor key={panel.type+':'+(panel.item?.id??'new')+':'+(panel.kind??'')} {...{panel,ledger,today,commit,open,close,balances,showSaved,linkedID,setTab}}/>}
    </Sheet>}
  </div>;
}
function Tab({label,Graphic,tab,setTab}){return <button aria-current={(tab==='Cuentas'?'Inicio':tab)===label?'page':undefined} onClick={()=>setTab(label)}><Graphic size={22}/><span>{label}</span></button>;}
function Sheet({title,close,closing,movement,children}) {
  const ref=useRef(null);
  const backdrop=useRef(false);
  useEffect(()=>{
    const dialog=ref.current,trigger=document.activeElement;
    dialog.showModal();
    return()=>{if(dialog.open)dialog.close();trigger?.focus({preventScroll:true});};
  },[]);
  return <dialog ref={ref} className={movement?'movement-sheet':undefined} aria-labelledby="sheet-title" data-closing={closing||undefined}
    onPointerDown={e=>{backdrop.current=e.target===e.currentTarget;}}
    onClick={e=>{if(backdrop.current&&e.target===e.currentTarget)close();}}
    onCancel={e=>{e.preventDefault();close();}}><div className="sheet-header"><h2 id="sheet-title">{title}</h2>
    <button className="icon" aria-label="Cerrar" onClick={close} disabled={closing}><X/></button></div><div className="sheet-body" inert={closing}>{children}</div></dialog>;
}
function MovementList({panel,ledger,today,open}) {
  const [month,setMonth]=useState(panel.month??monthStart(today)),[account,setAccount]=useState(panel.account??''),[category,setCategory]=useState(panel.category??'');
  const [query,setQuery]=useState(panel.query??''),[scope,setScope]=useState(panel.scope??(panel.allMonths?'all':'month')),[limit,setLimit]=useState(25);
  const fixed=Boolean(panel.range||panel.through);
  const history=panel.categoryHistory?months(ledger,monthStart(today)).map(m=>({...m,expense:m.categories.get(normalize(category))??0})):null;
  const searched=Boolean(query.trim());
  const dateTitle=panel.range?dateLabel(panel.range.start)+' – '+dateLabel(panel.range.end.subtract({days:1}))+' '+panel.range.end.subtract({days:1}).year:monthLabel(month,true);
  const entries=ledger.entries.filter(e=>{
    if((panel.expenseOnly&&e.kind!=='expense')||(account&&!same(account,e.accountID)&&!same(account,e.destinationAccountID))||(category&&!same(category,e.categoryID)))return false;
    if(fixed||scope==='month'){
      const date=day(e.date,ledger);
      if(panel.range&&!inRange(date,panel.range))return false;
      if(!panel.range&&(date.year!==month.year||date.month!==month.month||(panel.through&&date.toString()>panel.through.toString())))return false;
    }
    return !searched||matchesMovement(e,query,[find(ledger.accounts,e.accountID)?.name,find(ledger.accounts,e.destinationAccountID)?.name,find(ledger.categories,e.categoryID)?.name].join(' '));
  }).sort((a,b)=>b.date.localeCompare(a.date));
  const changeMonth=value=>{setMonth(value);setLimit(25);};
  return <>
    {history&&<CategoryHistory {...{ledger,history,month,today,category,changeMonth}}/>}
    <label className="movement-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Buscar movimientos" placeholder="Concepto o importe" value={query} onChange={e=>{setQuery(e.target.value);setLimit(25);}}/></label>
    {!fixed&&!history&&<select aria-label="Intervalo de búsqueda" value={scope} onChange={e=>{setScope(e.target.value);setLimit(25);}}><option value="all">Todos los meses</option><option value="month">Mes seleccionado</option></select>}
    {fixed?<small className="muted">{dateTitle}{panel.through?' · hasta el día '+panel.through.day:''}</small>:
      scope==='month'&&<MonthPicker month={month} set={changeMonth}/>}
    {!panel.category&&!fixed&&<div className="filters"><select aria-label="Cuenta" value={account} onChange={e=>{setAccount(e.target.value);setLimit(25);}}><option value="">Todas las cuentas</option>{ledger.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
    <select aria-label="Categoría" value={category} onChange={e=>{setCategory(e.target.value);setLimit(25);}}><option value="">Todas las categorías</option>{ledger.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}
    <small aria-live="polite">{entries.length} {entries.length===1?'movimiento':'movimientos'}</small>
    <div className="rows">{entries.slice(0,limit).map(e=><Row key={e.id} {...{ledger,scope:account}} entry={e} open={item=>open({type:'movement',item,returnTo:{...panel,month,account,category,query,scope}})}/>)}</div>
    {!entries.length&&<p className="muted">Sin movimientos para estos filtros.</p>}
    {entries.length>limit&&<button className="link" onClick={()=>setLimit(value=>value+25)}>Mostrar más movimientos</button>}</>;
}
function CategoryHistory({ledger,history,month,today,category,changeMonth}) {
  const id=normalize(category);
  const current=activity(ledger,month,month.add({months:1})).categories.get(id)??0;
  const prior=history.filter(row=>row.date.toString()<monthStart(today).toString()).slice(-3);
  const average=prior.length?Math.round(prior.reduce((sum,row)=>sum+row.expense,0)/prior.length):null;
  const budget=ledger.budgets.filter(rule=>same(rule.categoryID,id)&&day(rule.month,ledger).toString()<=month.toString()).sort((a,b)=>b.month.localeCompare(a.month))[0]?.amount;
  return <Card title="Histórico de gasto">
    <div className="heading-row"><strong>{euro(current)}</strong><small>{monthLabel(month,true)}</small></div>
    {budget!=null&&<small>{euro(current)} de {euro(budget)} de presupuesto</small>}
    {average!=null&&<small>Media de los últimos {prior.length} meses cerrados · {euro(average)}</small>}
    <Chart rows={history.map(row=>({...row,label:monthLabel(row.date)}))} series={['expense']} label="Gasto mensual de la categoría" variant="monthly"
      selected={history.findIndex(row=>row.date.equals(month))} onSelect={index=>changeMonth(history[index].date)}/>
  </Card>;
}
function download(name,body,type) {
  const url=URL.createObjectURL(new Blob([body],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function csv(ledger) {
  const value=(items,id)=>items.find(x=>same(x.id,id))?.name??'';
  const cell=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
  return ['Fecha;Tipo;Cuenta;Destino;Categoría;Concepto;Importe;Nota',...ledger.entries.map(e=>[
    day(e.date,ledger).toString(),kinds[e.kind],value(ledger.accounts,e.accountID),value(ledger.accounts,e.destinationAccountID),
    value(ledger.categories,e.categoryID),e.concept,String(e.amount/100).replace('.',','),e.note
  ].map(cell).join(';'))].join('\r\n');
}
function SettingsBody({user,state,runSync,open,signOut,commit,notice,setNotice}) {
  const file=useRef(null);
  return <>
    <Card title="Tu cuenta"><p>{user.email}</p><p className="muted">{state.confirmedAt?'Última confirmación · '+new Date(state.confirmedAt).toLocaleString('es-ES'):'Pendiente de primer guardado'}</p>
      <div className="actions"><button onClick={()=>runSync().then(()=>setNotice('Consulta el estado de sincronización en Inicio.'))}>Sincronizar ahora</button><button className="danger" onClick={signOut}>Cerrar sesión</button></div></Card>
    <Card title="Categorías"><button onClick={()=>open({type:'categories',returnTo:{type:'settings'}})}>Gestionar categorías</button></Card>
    <NotificationSettings/>
    <Card title="Datos y copias de seguridad"><div className="actions">
      <button onClick={()=>download('Finanzas.json',JSON.stringify(state.book,null,2),'application/json')}>Exportar JSON</button>
      <button onClick={()=>download('Movimientos.csv','\ufeff'+csv(state.book.ledger),'text/csv;charset=utf-8')}>Exportar CSV</button>
      <button onClick={()=>open({type:'csv',returnTo:{type:'settings'}})}>Importar CSV</button>
      <button onClick={()=>file.current.click()}>Restaurar copia JSON</button>
    </div><input hidden ref={file} type="file" accept=".json,application/json" onChange={async e=>{
      const selected=e.target.files[0];e.target.value='';if(!selected)return;
      try{
        if(selected.size>25_000_000)throw Error('La copia supera el tamaño permitido.');
        const book=validate(JSON.parse(await selected.text()));
        if(confirm('¿Reemplazar el libro de tu cuenta por esta copia?')){await commit(target=>{target.ledger=book.ledger;});setNotice('Copia restaurada.');}
      }catch(error){setNotice(error.message);}
    }}/></Card>
    <ShortcutSettings accounts={state.book.ledger.accounts}/>
    <Card title="Instalar en el iPhone"><p>Abre Finanzas en Safari y elige Compartir → Añadir a pantalla de inicio → Abrir como app web.</p></Card>
    {notice&&<p role="status">{notice}</p>}
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
