import {timingSafeEqual} from 'node:crypto';
import {dispatchMonthly,notificationConfig} from '../web/server/monthlyPush.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'Usa GET.'});
  const config=notificationConfig();
  if(!config)return res.status(503).json({error:'Avisos sin configurar.'});
  const supplied=Buffer.from(req.headers.authorization??'');
  const expected=Buffer.from('Bearer '+config.secret);
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
    return res.status(401).json({error:'No autorizado.'});
  }
  try {
    const result=await dispatchMonthly(config);
    const reminders=await dispatchMonthly(config,{invest:true});
    return res.status(result.failed||reminders.failed?503:200).json({...result,reminders});
  } catch {
    return res.status(503).json({error:'No se pudo procesar el resumen mensual.'});
  }
}
