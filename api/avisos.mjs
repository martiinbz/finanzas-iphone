import {notificationConfig} from '../web/server/monthlyPush.js';

export default function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'Usa GET.'});
  const config=notificationConfig();
  return res.status(config?200:503).json({publicKey:config?.publicKey??null});
}
