const endpoint = 'https://oflerogsjjpjputcspcc.supabase.co/rest/v1/rpc/finance_expense_shortcut';
const publishableKey = 'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const monthNumbers = new Map();
for (const names of [
  ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],
  ['january','february','march','april','may','june','july','august','september','october','november','december']
]) {
  names.forEach((name,index)=>{
    for(let length=3;length<=name.length;length++)monthNumbers.set(name.slice(0,length),index+1);
  });
}

export function centsFromInput(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const text = String(raw).trim();
  const grouped = /^\d{1,3}(?:[. \u00a0\u202f]\d{3})+,\d{1,2}$/.test(text)
    ? text.replace(/[. \u00a0\u202f]/g, '')
    : text;
  const value = grouped.replace(',', '.');
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return cents > 0 && cents <= 1_000_000_000_000 ? cents : null;
}

export function dateFromInput(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().replace(/[\u200e\u200f\u061c]/g, '');
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2}))?$/.exec(text);
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+\d{1,2}:\d{2}(?::\d{2})?)?$/.exec(text);
  const written = /^(?:[a-záéíóú]+,\s*)?(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?\s+(?:de[l]?\s+)?(\d{4})(?:[ ,]+(?:(?:at|a las)\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s+[ap]m)?)?$/i.exec(text);
  const writtenMonth = written && monthNumbers.get(written[2].toLowerCase());
  if (!iso && !local && !writtenMonth) return null;
  const [year, month, day] = iso ? iso.slice(1) : local
    ? [local[3],local[2],local[1]]
    : [written[3],String(writtenMonth),written[1]];
  const canonical = year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  const parsed = new Date(canonical+'T00:00:00Z');
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10) === canonical ? canonical : null;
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
    if (!cents) return fail('El importe debe ser positivo y tener como máximo dos decimales.');
    if (typeof category !== 'string' || !uuid.test(category.trim())) return fail('Atajos no envió la categoría elegida. Selecciónala de nuevo.');
    if (concept != null && (typeof concept !== 'string' || concept.trim().length > 300)) return fail('El concepto admite hasta 300 caracteres.');
    const day = dateFromInput(date) ?? dateFromInput(body.calendarDate);
    if (!day) {
      const received = [body.calendarDate,date].find(value => typeof value === 'string' && value.trim());
      const sample = received?.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0,80);
      return fail(sample
        ? 'Finanzas no pudo leer la fecha que envió Atajos: «'+sample+'». No se guardó el gasto.'
        : 'Atajos envió la fecha vacía. No se guardó el gasto.');
    }
    if (typeof requestId !== 'string' || !uuid.test(requestId.trim())) return fail('Atajos no envió el identificador de guardado. Vuelve a ejecutar el atajo.');
    Object.assign(args,{p_category:category.trim(),p_amount:cents,p_concept:concept?.trim() || 'Gasto',p_day:day,p_request:requestId.trim()});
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
