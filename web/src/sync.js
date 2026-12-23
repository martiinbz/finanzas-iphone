import {createClient} from '@supabase/supabase-js';
import {get, set, update} from 'idb-keyval';
import {emptyBook, validate, normalize} from './core.js';

const url=import.meta.env.VITE_SUPABASE_URL ?? 'https://oflerogsjjpjputcspcc.supabase.co';
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
export const supabase=createClient(url,key,{auth:{flowType:'pkce'}});
const cacheKey=owner=>`finanzas-book:${url}:${owner}`;
const channel=typeof BroadcastChannel==='function' ? new BroadcastChannel('finanzas-ledger') : null;
const locks=new Map();
function locked(owner, action) {
  if(navigator.locks) return navigator.locks.request(cacheKey(owner),action);
  const task=(locks.get(owner)??Promise.resolve()).catch(()=>{}).then(action);
  locks.set(owner,task);
  return task.finally(()=>{if(locks.get(owner)===task)locks.delete(owner);});
}
export const watchBook=(owner,refresh)=>{
  const listener=event=>{if(event.data===cacheKey(owner))refresh();};
  channel?.addEventListener('message',listener);
  return ()=>channel?.removeEventListener('message',listener);
};
const notify=owner=>channel?.postMessage(cacheKey(owner));
export const readBook=owner=>get(cacheKey(owner));
export function dirty(state) {return Boolean(state && (state.pending || state.generation>state.ack));}
async function headers(owner) {
  const {data,error}=await supabase.auth.getSession();
  if(error || normalize(data.session?.user.id)!==owner) throw Error('Inicia sesión para sincronizar.');
  return {apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'};
}
async function request(owner,path,body) {
  const response=await fetch(url+'/rest/v1/'+path,{
    method:body?'POST':'GET',headers:await headers(owner),body:body?JSON.stringify(body):undefined,
    cache:'no-store',signal:AbortSignal.timeout(15000)
  });
  const data=await response.json();
  if(!response.ok) throw Object.assign(Error('No se pudo sincronizar con Supabase.'),{code:data.code});
  if(!Array.isArray(data) || data.length>1 || (body && !data.length)) throw Error('Respuesta del libro inválida.');
  const row=data[0];
  if(!row) return null;
  if(normalize(row.user_id)!==owner || !Number.isSafeInteger(row.revision) || row.revision<1) throw Error('El servidor devolvió un libro inválido.');
  return {book:validate(row.payload),revision:row.revision,confirmedAt:row.updated_at};
}
const remote=owner=>request(owner,'finance_snapshots?select=user_id,payload,revision,updated_at&user_id=eq.'+encodeURIComponent(owner)+'&limit=2');
export async function editBook(owner,mutate) {
  let result;
  await update(cacheKey(owner),state=>{
    if(!state || state.conflict) throw Error('El libro no está disponible para editar.');
    const book=structuredClone(state.book);
    mutate(book);
    validate(book);
    if(new Blob([JSON.stringify(book)]).size>25_000_000) throw Error('El libro supera el tamaño permitido.');
    result={...state,book,generation:state.generation+1};
    return result;
  });
  notify(owner);
  return result;
}
export const synchronize=owner=>locked(owner,async()=>{
  const local=await readBook(owner);
  if(local?.conflict) return local;
  if(!local || !dirty(local)) {
    const row=await remote(owner);
    if(local?.revision && (!row || row.revision<local.revision)) throw Error('El servidor no confirmó la revisión guardada.');
    await update(cacheKey(owner),current=>{
      if(dirty(current) || current?.conflict) return current;
      return {...(row??{book:emptyBook(),revision:0,confirmedAt:null}),generation:0,ack:0};
    });
    const current=await readBook(owner);
    if(!dirty(current)) return current;
  }
  let pending;
  await update(cacheKey(owner),state=>{
    pending=state.pending??{book:state.book,revision:state.revision,generation:state.generation,id:crypto.randomUUID()};
    return {...state,pending};
  });
  try {
    const row=await request(owner,'rpc/put_finance_snapshot',{
      p_user_id:owner,p_payload:pending.book,p_expected_revision:pending.revision,p_request_id:pending.id
    });
    await update(cacheKey(owner),state=>state.pending?.id!==pending.id?state:{
      ...state,revision:row.revision,confirmedAt:row.confirmedAt,ack:pending.generation,pending:null
    });
  } catch(error) {
    if(error.code!=='40001') throw error;
    const row=await remote(owner);
    if(!row || row.revision<=pending.revision) throw error;
    await update(cacheKey(owner),state=>state.pending?.id!==pending.id?state:{...state,pending:null,conflict:row});
  }
  notify(owner);
  return readBook(owner);
});
export const resolve=async(owner,useLocal)=>locked(owner,async()=>{
  await update(cacheKey(owner),state=>{
    if(!state.conflict)return state;
    const row=state.conflict;
    return {book:useLocal?state.book:row.book,revision:row.revision,confirmedAt:row.confirmedAt,
      generation:useLocal?1:0,ack:0,pending:null,conflict:null};
  });
  notify(owner);
  return readBook(owner);
});
