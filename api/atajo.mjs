const endpoint = 'https://oflerogsjjpjputcspcc.supabase.co/rest/v1/rpc/finance_expense_shortcut';
const publishableKey = 'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function centsFromInput(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const value = String(raw).trim().replace(',', '.');
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return cents > 0 && cents <= 1_000_000_000_000 ? cents : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // A stable JSON response lets Atajos display application errors as a notification.
  const fail = message => res.status(200).json({ok:false,status:'error',message});
  if (req.method !== 'POST') return res.status(405).json({ok:false,message:'Usa POST.'});
  const authorization = String(req.headers.authorization ?? '').trim();
  const token = /^Bearer ([a-f0-9]{64})$/.exec(authorization)?.[1];
  if (!token) return fail('Pega la clave de Finanzas en la primera acción del atajo.');
  let body = req.body;
  if (typeof body === 'string' && body.length <= 8192) {
    try { body = JSON.parse(body); } catch { return fail('Petición no válida.'); }
  }
  const {action,category,amount,concept,date,requestId} = body ?? {};
  if (action !== 'options' && action !== 'register') return fail('Acción no válida.');
  const args = {p_token:token,p_action:action};
  if (action === 'register') {
    const cents = centsFromInput(amount);
    if (!cents || (concept != null && (typeof concept !== 'string' || concept.trim().length > 300)) ||
        typeof category !== 'string' || !uuid.test(category) || typeof requestId !== 'string' || !uuid.test(requestId) ||
        typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return fail('Revisa el importe, la categoría, el concepto y la fecha.');
    }
    Object.assign(args,{p_category:category,p_amount:cents,p_concept:concept?.trim() || 'Gasto',p_day:date,p_request:requestId});
  }
  try {
    const response = await fetch(endpoint,{
      method:'POST',headers:{apikey:publishableKey,'Content-Type':'application/json'},
      body:JSON.stringify(args),signal:AbortSignal.timeout(10000)
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403 || result.code === '42501') return fail('Clave inválida o revocada. Vincula el atajo de nuevo en Finanzas.');
      if (result.code === '22023') return fail(result.message);
      return fail('Finanzas no pudo completar la operación. Revisa la fecha y la cuenta.');
    }
    if (action === 'options') {
      const counts = new Map();
      for (const category of result.categories) counts.set(category.name,(counts.get(category.name) ?? 0)+1);
      const options = Object.create(null);
      for (const category of result.categories) {
        let label = counts.get(category.name)>1 ? category.name+' · '+category.id.slice(0,8) : category.name;
        while (Object.hasOwn(options,label)) label += ' ·';
        options[label] = category.id;
      }
      if (!Object.keys(options).length) return fail('Crea al menos una categoría de gasto en Finanzas.');
      return res.status(200).json({ok:true,status:'ready',options,requestId:result.requestId,today:result.today});
    }
    return res.status(200).json({ok:true,status:'saved',message:'Gasto registrado en Finanzas.'});
  } catch {
    return fail('No se pudo confirmar el gasto. Revisa Finanzas antes de repetirlo.');
  }
}
