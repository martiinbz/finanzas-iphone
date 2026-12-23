import {randomUUID} from 'node:crypto';
import {sendNotification} from 'web-push';
import {instant} from '../src/core.js';
import {closedMonthReport} from '../src/monthlySavings.js';

export function notificationConfig() {
  const [secret,publicKey,privateKey]=['CRON_SECRET','FINANZAS_VAPID_PUBLIC','FINANZAS_VAPID_PRIVATE']
    .map(name=>(process.env[name]??'').trim());
  if(!/^[a-f0-9]{64}$/.test(secret)||!/^[\w-]{87}$/.test(publicKey)||!/^[\w-]{43}$/.test(privateKey))return null;
  return {secret,publicKey,privateKey};
}

function jobClient(secret) {
  const url=process.env.SUPABASE_URL??'https://oflerogsjjpjputcspcc.supabase.co';
  const key=process.env.SUPABASE_PUBLISHABLE_KEY??'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
  return async (action,args={})=>{
    const response=await fetch(url+'/rest/v1/rpc/finance_monthly_push_job',{
      method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({p_secret:secret,p_action:action,...args}),signal:AbortSignal.timeout(9000)
    });
    if(!response.ok)throw Error('Error al procesar el aviso.');
    return response.json();
  };
}

export async function dispatchMonthly(config,{now=new Date().toISOString(),job=jobClient(config.secret),send=sendNotification}={}) {
  const result={sent:0,failed:0,expired:0};
  let cursor=null;
  for(;;){
    const rows=await job('list',{p_id:cursor});
    if(!rows.length)return result;
    // Limit concurrent requests to avoid overloading the providers.
    for(let index=0;index<rows.length;index+=5) {
      await Promise.all(rows.slice(index,index+5).map(async row=>{
        try {
          const report=closedMonthReport(row.ledger,now);
          const end=instant(report.end,row.ledger);
          const month=report.id+'-01';
          if(row.sent_month>=month||Date.parse(row.created_at)>=Date.parse(end))return;
          const key={p_id:row.id,p_month:month,p_claim:randomUUID()};
          const subscription=await job('claim',{...key,p_cutoff:end});
          if(!subscription)return;
          try{
            await send(subscription,JSON.stringify({title:report.title,body:report.body,month:report.id}),{
              timeout:9000,TTL:2*24*60*60,topic:'finanzas-'+report.id,
              vapidDetails:{subject:'https://finanzas-martiinbz.vercel.app',publicKey:config.publicKey,privateKey:config.privateKey}
            });
          }catch(error){
            const expired=[404,410].includes(error.statusCode);
            await job(expired?'expired':'retry',key);
            result[expired?'expired':'failed']++;
            return;
          }
          await job('sent',key);
          result.sent++;
        }catch{
          result.failed++;
        }
      }));
    }
    cursor=rows.at(-1).id;
  }
}
