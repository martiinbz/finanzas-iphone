import React,{useEffect,useState} from 'react';
import {Card} from './screens';
import {supabase} from './sync';

async function preference(subscription,action) {
  const {keys}=subscription.toJSON();
  const {data,error}=await supabase.rpc('finance_monthly_push_preference',{
    p_endpoint:subscription.endpoint,p_action:action,
    ...(action==='enable'?{p_p256dh:keys.p256dh,p_auth:keys.auth}:{})
  }).abortSignal(AbortSignal.timeout(6000));
  if(error)throw Error('No se pudo actualizar el aviso. Inténtalo con conexión.');
  return data;
}

export async function disableMonthlyPush(subscription) {
  const active=subscription??await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
  if(!active)return;
  try {
    await preference(active,'disable');
  } finally {
    // Invalidating the device subscription also stops deliveries when the server is offline.
    await active.unsubscribe();
  }
}

export function NotificationSettings(){
  const supported='PushManager' in window&&'Notification' in window&&'serviceWorker' in navigator;
  const [ready,setReady]=useState(null),[active,setActive]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    if(!supported)return;
    let mounted=true;
    (async()=>{
      try {
        const response=await fetch('/api/avisos',{signal:AbortSignal.timeout(8000)});
        const {publicKey}=await response.json();
        if(!response.ok||!publicKey)throw Error();
        const registration=await navigator.serviceWorker.getRegistration();
        if(!registration?.active)throw Error();
        const subscription=await registration.pushManager.getSubscription();
        const enabled=subscription?await preference(subscription,'status'):false;
        const applicationServerKey=Uint8Array.from(atob(publicKey.replaceAll('-','+').replaceAll('_','/')+'='),char=>char.charCodeAt(0));
        if(mounted){setReady({registration,applicationServerKey,subscription});setActive(enabled);}
      }catch{
        if(mounted)setError('Los avisos no están disponibles en este momento.');
      }
    })();
    return ()=>{mounted=false;};
  },[supported]);
  async function toggle(){
    if(!ready||busy)return;
    setBusy(true);setError('');
    let subscription=ready.subscription;
    try{
      if(active){
        await disableMonthlyPush(subscription);
        setReady({...ready,subscription:null});setActive(false);
      }else{
        // Call subscribe directly in the click handler so Safari can ask for permission.
        subscription??=await ready.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:ready.applicationServerKey});
        await preference(subscription,'enable');
        setReady({...ready,subscription});setActive(true);
      }
    }catch{
      setError(Notification.permission==='denied'?'Permite las notificaciones de Finanzas en los ajustes del dispositivo.':'No se pudo cambiar el aviso. Inténtalo de nuevo.');
      const current=await ready.registration.pushManager.getSubscription().catch(()=>null);
      setReady({...ready,subscription:current});
      if(!current)setActive(false);
    }finally{
      setBusy(false);
    }
  }
  return <Card title="Avisos mensuales">
    <p className="muted">Recibe el gasto, el ahorro y el resultado de tu meta al cerrar el mes. Si tienes cartera, te recordaremos invertir el día 26 y el último día del mes salvo que ya hayas anotado una orden o compra ese mes.</p>
    {!supported?<p className="muted caption">En iPhone, abre Finanzas desde su icono en la pantalla de inicio para activar el aviso.</p>:
      <button disabled={!ready||busy} onClick={toggle}>{active?'Desactivar aviso mensual':'Activar aviso mensual'}</button>}
    {active&&<small role="status">Activado en este dispositivo</small>}
    {error&&<p role="status" className="muted caption">{error}</p>}
  </Card>;
}
