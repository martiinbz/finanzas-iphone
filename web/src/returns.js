import { Temporal } from '@js-temporal/polyfill';
import { lookup, performance } from './market.js';

// Before this boundary the spreadsheet records only portfolio totals.
export const openingDay = '2026-12-31';
export function periodBoundary(period, end) {
  const d = Temporal.PlainDate.from(end);
  if (period === 'Máx') return openingDay;
  const start =
    period === 'YTD'
      ? d.with({ month: 1, day: 1 }).subtract({ days: 1 })
      : d.subtract(
          { '1D': { days: 1 }, '1S': { weeks: 1 }, '1M': { months: 1 }, '1A': { years: 1 } }[period],
        );
  return start.toString();
}
export function baseDay(period, end) {
  const day = periodBoundary(period, end);
  return day < openingDay ? openingDay : day;
}
export function marketOnly(period, end) {
  return end <= openingDay && ['1D', '1S', '1M'].includes(period);
}
export function positionReturn(portfolio, asset, quote, period, end) {
  const payouts = (portfolio.payouts ?? []).filter((x) => x.assetID === asset.id && x.date <= end);
  if (end <= openingDay) {
    if (quote?.stale || quote?.error) return { reason: 'Sin cotización' };
    if (marketOnly(period, end)) {
      const rows = (quote?.rows ?? []).filter((r) => r.date <= end);
      return performance(asset, rows, period) ?? { reason: 'Sin datos' };
    }
    if (payouts.length && asset.cost != null && payouts.every((x) => x.basis != null)) {
      const cost = payouts.reduce((sum, x) => sum + x.basis, asset.cost);
      const value = payouts.reduce((sum, x) => sum + x.amount, asset.value);
      return cost ? { cost, value } : { reason: 'Falta coste' };
    }
    if (!(asset.cost > 0)) return { reason: 'Falta coste' };
    if (asset.units && lookup(asset) && !quote?.rows?.length) return { reason: 'Sin cotización' };
    return { value: asset.value, cost: asset.cost };
  }
  const base = baseDay(period, end);
  const close = portfolio.daily?.find((row) => row.date === base && row.source === 'scheduled');
  const initial = close?.positions.find((p) => p.id === asset.id);
  const price = quote?.rows?.findLast((r) => r.date <= end);
  const paidOut = payouts.filter((x) => x.date > base);
  if (asset.units && (!price?.value || quote.stale || quote.error)) return { reason: 'Sin cotización' };
  const orders = (portfolio.purchases ?? []).filter(
    (p) => p.assetID === asset.id && p.date > base && p.date <= end,
  );
  const units =
    orders.reduce((sum, p) => sum + p.quantity, initial?.units ?? 0) -
    paidOut.reduce((n, x) => n + x.quantity, 0);
  if (!initial && !orders.length) return { reason: 'Falta cierre' };
  if (
    initial?.units &&
    (!initial.price || !initial.asOf || initial.asOf > base || (asset.units && price.date < initial.asOf))
  )
    return { reason: 'Falta precio' };
  const code = (asset.code || lookup(asset)).toUpperCase();
  if (
    (initial?.code && initial.code.toUpperCase() !== code) ||
    orders.some((p) => p.code && p.code.toUpperCase() !== code) ||
    Math.abs(units - asset.units) > 1e-10
  )
    return { reason: close ? 'Revisar unidades' : 'Falta cierre' };
  // Opening value already includes every gain or loss through the preceding close.
  const cost = orders.reduce((sum, p) => sum + p.spent, initial?.value ?? 0);
  if (!(cost > 0)) return { reason: 'Falta coste' };
  return {
    value: Math.round(asset.units * (price?.value ?? 0)) + paidOut.reduce((n, x) => n + x.amount, 0),
    cost,
  };
}

// Total paid in the sheet is cumulative. Only its change is a new contribution.
export function carriedReturn(rows, base, portfolio) {
  const close = portfolio.daily?.find((row) => row.date === base);
  const manual = portfolio.history.find((row) => row.date === base && !row.purchase);
  if (!manual && (close?.source !== 'scheduled' || close.positions.some((p) => p.units > 0 && !p.price)))
    return null;
  const first = manual ?? close;
  const last = rows.at(-1);
  if (!first || !last || last.date <= base || last.paid < first.paid) return null;
  const cost = first.value + (last.paid - first.paid);
  return cost > 0 ? { cost, value: last.value } : null;
}
