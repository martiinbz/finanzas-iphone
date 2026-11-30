import React, {useEffect,useState} from 'react';
import {supabase} from './sync';
import {Card} from './screens';

export function ShortcutSettings({accounts}) {
  const active=accounts.filter(account=>!account.isArchived);
  const [account,setAccount]=useState('');
  const [linked,setLinked]=useState(null);
  const [token,setToken]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    let mounted=true;
    supabase.rpc('finance_expense_key',{p_action:'status'}).then(({data,error})=>{
      if(!mounted)return;
      if(error){setNotice('No se pudo consultar el estado del atajo.');return;}
      setLinked(data.account);
    });
    return ()=>{mounted=false;};
  },[]);
  async function change(action) {
    if(action==='create' && linked && !confirm('¿Sustituir la clave anterior de este atajo?'))return;
    setBusy(true);
    setNotice('');
    try {
      const {data,error}=await supabase.rpc('finance_expense_key',{
        p_action:action,p_account:action==='create'?(account||active[0]?.id):null
      });
      if(error)throw error;
      setLinked(data.account);
      setToken(data.token??'');
      setNotice(action==='revoke'?'Clave revocada.':'Copia la clave para instalar el atajo.');
    } catch(error) {
      setNotice(error.message);
    } finally {setBusy(false);}
  }
  return <Card title="Doble toque con Atajos">
    <p>Registra gastos desde Atajos con conexión. Puedes elegir la cuenta donde se guardarán.</p>
    {linked&&<p className="muted">Cuenta vinculada · {accounts.find(a=>a.id.toLowerCase()===linked)?.name??'Cuenta no disponible'}</p>}
    {active.length>0&&<label>Cuenta del atajo<select value={account||active[0].id} onChange={e=>setAccount(e.target.value)}>
      {active.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
    </select></label>}
    <div className="actions">
      <button disabled={busy||!active.length} onClick={()=>change('create')}>{linked?'Generar otra clave':'Generar clave'}</button>
      {linked&&<button disabled={busy} className="danger" onClick={()=>change('revoke')}>Revocar clave</button>}
    </div>
    {token&&<>
      <label>Clave de instalación<input readOnly type="password" value={token} onFocus={event=>event.currentTarget.select()}/></label>
      <button onClick={async()=>{try{await navigator.clipboard.writeText(token);setNotice('Clave copiada. Pégala en Atajos.');}catch{setNotice('Selecciona y copia la clave.');}}}>Copiar clave</button>
    </>}
    <a href="/atajos.html">Instalar y configurar el doble toque</a>
    {notice&&<p role="status">{notice}</p>}
  </Card>;
}
