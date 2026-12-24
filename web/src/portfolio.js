import { balance } from './investments.js';
import { lookup, revalue } from './market.js';

export const virtualID = 'portfolio-live';
export function portfolioBalances(ledger, base, quotes) {
  const balances = new Map(base);
  if (!ledger?.investments?.assets?.length) return { balances };
  const accounts = ledger.accounts.filter((a) => a.type === 'investment' && !a.isArchived);
  const account = accounts.find((a) => a.id === ledger.portfolioAccountID) ?? accounts[0];
  const linkedID = account?.id ?? virtualID;
  const value = balance(revalue(ledger.investments, quotes));
  balances.set(linkedID.toLowerCase(), value);
  return { balances, linkedID };
}
export function periodResult(rows, period, current) {
  if (!rows.length) return null;
  if (period === 'Máx') return { value: current, cost: rows.at(-1).paid };
  if (rows.length < 2) return null;
  const first = rows[0],
    last = rows.at(-1);
  const net = (last.paid ?? 0) - (first.paid ?? 0);
  // Modified Dietz: weight deposits by the fraction of the interval still invested.
  const end = Date.parse(last.date),
    span = end - Date.parse(first.date);
  const cost = Math.round(
    rows
      .slice(1)
      .reduce(
        (s, r, i) => s + (((r.paid ?? 0) - (rows[i].paid ?? 0)) * (end - Date.parse(r.date))) / span,
        first.value,
      ),
  );
  if (cost <= 0) return null;
  return { value: cost + last.value - first.value - net, cost };
}
export function whole(a) {
  return (
    a.whole ??
    (/^(IE00B4ND3602|PPFB\.DE)$/i.test(a.code) || /\b(oro|physical gold)\b/i.test(a.name) || a.unitPrice > 0)
  );
}
export function unitPrice(a, quotes) {
  return Math.round(quotes[lookup(a)]?.rows?.at(-1)?.value || a.unitPrice || 0);
}
export function accrue(a, month, amount) {
  if (a.inPlan === false || !whole(a) || !a.autoReserve || a.reserveMonth >= month || !amount) return a;
  return { ...a, reserve: a.reserve + amount, reserveMonth: month, reserveAdded: amount };
}
export function settle(p, id, date, quantity, spent, fromReserve, priorPaid = 0, quotes = {}) {
  const a = p.assets.find((a) => a.id === id);
  if (!a?.pending) throw Error('Esta orden ya no está pendiente.');
  if (!Number.isFinite(quantity) || quantity <= 0 || (whole(a) && !Number.isInteger(quantity)) || !spent)
    throw Error('Revisa la cantidad y el importe ejecutado.');
  const last = p.history.at(-1);
  if (p.history.length && date < p.history[0].date && !p.purchases?.length)
    throw Error('La ejecución es anterior al inicio del historial.');
  if (date < a.pending.date) throw Error('La ejecución debe ser posterior o igual a la orden.');
  if (fromReserve && spent > a.reserve)
    throw Error('El importe supera la reserva. Revisa el importe o actualiza la reserva.');
  if (!a.units && a.value > 0)
    throw Error('Antes de confirmar, indica las unidades anteriores en Editar activo.');
  if (fromReserve) a.reserve -= spent;
  if (a.cost != null || a.value === 0) a.cost = (a.cost ?? 0) + spent;
  a.units = Math.round(((a.units || 0) + quantity) * 1e12) / 1e12;
  const prices = quotes[lookup(a)]?.rows;
  const currentPrice = prices?.at(-1)?.value;
  a.value = currentPrice ? Math.round(a.units * currentPrice) : a.value + spent;
  p.purchases ??= [];
  p.purchases.push({
    assetID: id,
    independent: a.inPlan === false,
    name: a.name,
    code: a.code || '',
    order: a.pending,
    date,
    quantity,
    spent,
    price: spent / quantity,
    fromReserve,
  });
  delete a.pending;
  // Brokers can settle orders out of sequence. Preserve later explicit valuations.
  const prior = p.history.findLast((r) => r.date <= date);
  const existing = p.history.find((r) => r.date === date);
  const paid = prior?.paid ?? priorPaid;
  const addedValue = (day) => {
    const price = prices?.findLast((r) => r.date <= day)?.value;
    return price ? Math.round(quantity * price) : spent;
  };
  for (const row of p.history) {
    if (row.date < date) continue;
    row.paid += spent;
    if (row.date > date && row.purchase) row.value += addedValue(row.date);
  }
  const daily = p.daily?.find((r) => r.date === date);
  const value =
    last?.date > date || p.daily?.at(-1)?.date > date
      ? (existing?.value ?? daily?.value ?? prior?.value ?? 0) + addedValue(date)
      : balance(p);
  if (existing) existing.value = value;
  else p.history.push({ date, value, paid: paid + spent, purchase: true });
  p.history.sort((x, y) => x.date.localeCompare(y.date));
  for (const row of p.daily ?? []) {
    if (row.date < date) continue;
    row.paid += spent;
    const pos = row.positions?.find((v) => v.id === id);
    if (!pos) {
      row.value += spent;
      continue;
    }
    const before = pos.value;
    pos.units += quantity;
    pos.value = pos.price ? Math.round(pos.units * pos.price) : before + spent;
    row.value += pos.value - before;
  }
}

// Each point uses the same contribution basis as the headline at that date.
export function performanceCurve(rows, result, { entire, carried, percent }) {
  if (!result || !rows.length) return [];
  const last = rows.at(-1);
  const points = [];
  for (const [i, row] of rows.entries()) {
    let point;
    if (row === last) point = result;
    else if (entire) point = { value: row.value, cost: row.paid };
    else if (!i) point = { value: row.value, cost: row.value };
    else if (carried) point = { value: row.value, cost: result.cost - (last.paid - row.paid) };
    else point = periodResult(rows.slice(0, i + 1), 'interval', row.value);
    if (!point || (percent && !(point.cost > 0))) continue;
    const gain = point.value - point.cost;
    points.push({ date: row.date, value: percent ? (100 * gain) / point.cost : gain });
  }
  return points;
}
