import { balance } from './investments.js';
import { lookup } from './market.js';
import { settle, whole } from './portfolio.js';

export function trade(p, a, kind, date, quantity, amount, quotes, priorPaid = 0) {
  if (a.pending) throw Error('Resuelve primero la orden pendiente.');
  if (!['buy', 'sale', 'dividend'].includes(kind) || !(amount > 0) || !date)
    throw Error('Revisa el importe y la fecha.');
  if (
    kind !== 'dividend' &&
    (!(quantity > 0) || !Number.isFinite(quantity) || (whole(a) && !Number.isInteger(quantity)))
  )
    throw Error('Revisa el número de acciones.');
  const latest = [...(p.purchases ?? []), ...(p.payouts ?? [])].some(
    (x) => x.assetID === a.id && x.date > date,
  );
  if (latest) throw Error('Registra las operaciones del activo en orden de fecha.');
  if (kind === 'buy') {
    a.pending = { amount, date };
    settle(p, a.id, date, quantity, amount, false, priorPaid, quotes);
    return p.purchases.at(-1);
  }
  if (!a.units || (kind === 'sale' && quantity > a.units)) throw Error('No hay suficientes unidades.');
  if (p.history.at(-1)?.date > date) throw Error('La fecha es anterior a la última valoración manual.');
  const sold = kind === 'sale' ? quantity : 0;
  const left = Math.round((a.units - sold) * 1e12) / 1e12;
  const basis = a.cost == null ? null : Math.round((a.cost * sold) / a.units);
  const event = {
    independent: a.inPlan === false,
    id: crypto.randomUUID(),
    date,
    assetID: a.id,
    name: a.name,
    code: a.code,
    kind,
    amount,
    quantity: sold,
    basis,
  };
  (p.payouts ??= []).push(event);
  const price = quotes[lookup(a)]?.rows?.at(-1)?.value;
  if (sold) {
    if (basis != null) a.cost -= basis;
    a.value = Math.round(left * (price || a.value / a.units));
    for (const day of p.daily ?? []) {
      if (day.date < date) continue;
      const pos = day.positions.find((x) => x.id === a.id);
      if (!pos || pos.units < sold) throw Error('Revisa las unidades del cierre antes de vender.');
      const prev = pos.value;
      pos.value = Math.round((pos.units - sold) * (pos.price || prev / pos.units));
      pos.units = left;
      day.value += pos.value - prev;
    }
    a.units = left;
  }
  const last = p.history.at(-1);
  const value = p.daily?.find((d) => d.date === date)?.value ?? balance(p);
  if (last?.date === date) last.value = value;
  else p.history.push({ date, paid: last?.paid ?? priorPaid, value, purchase: true });
  return event;
}

// The broker pays sale proceeds and dividends out of the invested portfolio.
// Add them to performance only, never to the market value of remaining holdings.
export function withPayouts(rows, payouts = [], entire = false) {
  if (!payouts.length || !rows.length) return rows;
  const events = payouts
    .filter((e) => entire || e.date > rows[0].date)
    .sort((a, b) => a.date.localeCompare(b.date));
  let i = 0,
    received = 0;
  return rows.map((r) => {
    while (i < events.length && events[i].date <= r.date) received += events[i++].amount;
    return { ...r, value: r.value + received };
  });
}
