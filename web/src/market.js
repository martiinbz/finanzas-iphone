import { Temporal } from '@js-temporal/polyfill';
export function lookup(a) {
  const code =
    a.symbol ||
    a.code ||
    (/^(BTC|Bitcoin)$/i.test(a.name)
      ? 'BTC'
      : /^(VWCE|EMIM)(\s|$)/i.test(a.name)
        ? a.name.split(' ')[0]
        : '');
  return code.trim().toUpperCase();
}
// A window that includes the initial deposit must also include its first recorded gain.
export function coversInception(period, start, end) {
  if (period === 'Máx') return true;
  if (!start || !end || start > end) return false;
  const last = Temporal.PlainDate.from(end);
  if (period === 'YTD') return start >= last.with({month:1,day:1}).toString();
  const duration = {'1D':{days:1},'1S':{weeks:1},'1M':{months:1},'1A':{years:1}}[period];
  return start >= last.subtract(duration).toString();
}
export function series(rows, period, end = rows.at(-1)?.date) {
  if (!rows.length || !end) return [];
  const points = rows.filter((r) => r.date <= end);
  if (period === 'Máx') return points;
  const cutoff = Temporal.PlainDate.from(end);
  const start =
    period === 'YTD'
      ? cutoff.with({ month: 1, day: 1 }).subtract({ days: 1 })
      : cutoff.subtract(
          { '1D': { days: 1 }, '1S': { days: 7 }, '1M': { months: 1 }, '3M': { months: 3 }, '1A': { years: 1 } }[period],
        );
  const i = points.findLastIndex((r) => r.date <= start.toString());
  if (i < 0) return points;
  // Use the preceding available close over weekends and holidays.
  if (start.since(Temporal.PlainDate.from(points[i].date)).days > 7) return points.slice(i + 1);
  return points.slice(i);
}
// Imported positions can predate the first order logged in the app.
export function positionStart(asset, purchases = [], portfolioStart) {
  const orders = purchases.filter(p => p.assetID === asset.id);
  const bought = orders.reduce((n, p) => n + p.quantity, 0);
  if (orders.length && Math.abs(bought - asset.units) < 1e-10)
    return orders.map(p => p.date).sort()[0];
  return portfolioStart;
}
export function positionSeries(rows, period, start, end) {
  if (period === 'Máx' && !start) return [];
  const points = series(rows, period, end);
  return start ? points.filter(r => r.date >= start) : points;
}
export function performance(asset, rows, period, end, start) {
  if (coversInception(period, start, end ?? rows.at(-1)?.date) && asset.cost != null) return { value: asset.value, cost: asset.cost };
  const points = positionSeries(rows, period, start, end);
  if (points.length < 2) return null;
  const first = points[0].value,
    last = points.at(-1).value;
  const quantity = asset.units || asset.value / last;
  return { value: Math.round(last * quantity), cost: Math.round(first * quantity) };
}
export function revalue(p, quotes) {
  return {
    ...p,
    assets: p.assets.map((a) => {
      const price = quotes[lookup(a)]?.rows?.at(-1)?.value;
      if (!price || !a.units) return a;
      const value = Math.round(price * a.units);
      return value <= 1e12 ? { ...a, value } : a;
    }),
  };
}
// Fixed quantities are a simulation, never stored as actual historical holdings.
export function estimateSeries(assets, quotes, period) {
  if (!assets.length || !assets.every((a) => a.units > 0 && quotes[lookup(a)]?.rows?.length)) return [];
  const seriesList = assets.map((a) => quotes[lookup(a)].rows);
  const commonStart = seriesList
    .map((s) => s[0].date)
    .sort()
    .at(-1);
  const dates = [...new Set(seriesList.flatMap((rows) => rows.map((r) => r.date)))]
    .filter((d) => d >= commonStart)
    .sort();
  const at = assets.map(() => 0);
  const prices = dates
    .map((date) => {
      let value = 0;
      for (const [i, rows] of seriesList.entries()) {
        while (rows[at[i] + 1]?.date <= date) at[i]++;
        const r = rows[at[i]];
        if (Date.parse(date) - Date.parse(r.date) > 7 * 86400000) return null;
        value += Math.round(assets[i].units * r.value);
      }
      return { date, value };
    })
    .filter(Boolean);
  return series(prices, period);
}
