import { lookup } from './market.js';

export const madridDay = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(now);
const following = (date) => new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
export function combinedHistory(p) {
  const rows = new Map((p.daily ?? []).map(({ date, value, paid }) => [date, { date, value, paid }]));
  // An explicit broker valuation always wins over an estimate for the same day.
  const closed = new Set((p.daily ?? []).filter(r => r.source === 'scheduled').map(r => r.date));
  for (const row of p.history) {
    // A trade records cash flow at execution, not the closing market price.
    if (row.purchase && closed.has(row.date)) {
      rows.get(row.date).paid = row.paid;
    } else rows.set(row.date, row);
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function dailySnapshot(p, quotes, date, source) {
  const paid = p.history.findLast((r) => r.date <= date)?.paid;
  if (paid == null || !p.assets.length) return null;
  const positions = p.assets.map((a) => {
    const code = lookup(a),
      q = quotes[code],
      r = q?.rows?.findLast((row) => row.date <= date);
    const priced = !!(r && a.units > 0 && r.value > 0);
    const value = priced ? Math.round(a.units * r.value) : a.value;
    return {
      id: a.id,
      name: a.name,
      code: a.code || code,
      symbol: q?.symbol || code,
      units: a.units || 0,
      price: priced ? r.value : null,
      asOf: priced ? r.date : null,
      value,
    };
  });
  const value = positions.reduce((n, a) => n + a.value, 0);
  if (!Number.isSafeInteger(value) || value < 0 || value > 1e12) return null;
  return { date, paid, value, positions, source };
}
export function dailyUpdates(p, quotes, today, server = false) {
  const last = p.daily?.at(-1);
  if (!p.assets.length || !p.history.length || last?.date > today) return [];
  if (last && last.date === today && (!server || last.source === 'scheduled')) return [];
  const result = [];
  // Fill gaps only after the first observed position and while units are unchanged.
  if (
    last &&
    last.date < today &&
    last.positions.length === p.assets.length &&
    p.assets.every((a) =>
      last.positions.some(
        (x) => x.id === a.id && x.units === (a.units || 0) && x.code === (a.code || lookup(a)),
      ),
    )
  ) {
    for (let date = following(last.date); date < today; date = following(date)) {
      if (result.length >= 366) break;
      const row = dailySnapshot(p, quotes, date, 'reconstructed');
      if (row && row.positions.every((x) => x.asOf)) result.push(row);
    }
  }
  const current = dailySnapshot(p, quotes, today, server ? 'scheduled' : 'observed');
  if (current) result.push(current);
  return result;
}
export function mergeDaily(p, updates) {
  const map = new Map((p.daily ?? []).map((r) => [r.date, r]));
  for (const row of updates) if (map.get(row.date)?.source !== 'scheduled') map.set(row.date, row);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
