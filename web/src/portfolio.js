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
  if (!whole(a) || !a.autoReserve || a.reserveMonth >= month || !amount) return a;
  return { ...a, reserve: a.reserve + amount, reserveMonth: month, reserveAdded: amount };
}
export function settle(p, id, date, quantity, spent, fromReserve, priorPaid = 0) {
  const a = p.assets.find((a) => a.id === id);
  if (!a?.pending) throw Error('Esta orden ya no está pendiente.');
  if (!Number.isFinite(quantity) || quantity <= 0 || (whole(a) && !Number.isInteger(quantity)) || !spent)
    throw Error('Revisa la cantidad y el importe ejecutado.');
  const last = p.history.at(-1);
  if (date < a.pending.date || date < last?.date)
    throw Error('La ejecución debe ser posterior o igual a la orden y a la última valoración.');
  if (fromReserve && spent > a.reserve)
    throw Error('El importe supera la reserva. Revisa el importe o actualiza la reserva.');
  if (!a.units && a.value > 0)
    throw Error('Antes de confirmar, indica las unidades anteriores en Editar activo.');
  if (fromReserve) a.reserve -= spent;
  if (a.cost != null || a.value === 0) a.cost = (a.cost ?? 0) + spent;
  a.units = Math.round(((a.units || 0) + quantity) * 1e12) / 1e12;
  a.value += spent;
  p.purchases ??= [];
  p.purchases.push({ assetID: id, order: a.pending, date, quantity, spent, fromReserve });
  delete a.pending;
  if (last?.date === date) p.history.pop();
  p.history.push({ date, value: balance(p), paid: (last?.paid ?? priorPaid) + spent });
}
