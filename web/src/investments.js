import { Temporal } from '@js-temporal/polyfill';
export const empty = () => ({ assets: [], history: [], budget: 40000 });
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export const balance = (p) => sum(p.assets.map((a) => a.value));
export function amount(n) {
  if (typeof n === 'string') n = n.trim().replace(',', '.');
  if (n === '' || n == null || !Number.isFinite(+n) || +n < 0 || +n > 1e10)
    throw Error('Revisa los importes y porcentajes.');
  return Math.round(+n * 100);
}
export function check(p) {
  const cents = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e12;
  if (
    !cents(p.budget) ||
    p.assets.some(
      (a) =>
        !a.name?.trim() ||
        !cents(a.value) ||
        (a.units != null && (!Number.isFinite(a.units) || a.units < 0 || a.units > 1e12)) ||
        [a.symbol, a.code].some((c) => c && (typeof c !== 'string' || !/^[a-zA-Z0-9.-]{1,22}$/.test(c))) ||
        !cents(a.target) ||
        a.target > 10000 ||
        !cents(a.reserve) ||
        !cents(a.unitPrice ?? 0) ||
        (a.cost != null && !cents(a.cost)),
    )
  )
    throw Error('Datos de inversión incorrectos.');
  if (new Set(p.assets.map((a) => a.id)).size !== p.assets.length)
    throw Error('Identificador de activo duplicado.');
  let previous = '';
  for (const r of p.history) {
    if (
      !cents(r.value) ||
      !cents(r.paid) ||
      Temporal.PlainDate.from(r.date).toString() !== r.date ||
      r.date <= previous
    )
      throw Error('Revisa las fechas e importes del histórico.');
    previous = r.date;
  }
  return p;
}
// Distribute only positive deficits, assigning rounding remainders deterministically.
export const inPlan = (a) => a.inPlan !== false;
export function distribute(p) {
  if (p.assets.some((a) => !inPlan(a))) {
    const included = p.assets.filter(inPlan);
    const amounts = distribute({ ...p, assets: included });
    let i = 0;
    return amounts && p.assets.map((a) => (inPlan(a) ? amounts[i++] : 0));
  }
  if (sum(p.assets.map((a) => a.target)) !== 10000) return null;
  const future = balance(p) + p.budget;
  const deficits = p.assets.map((a) => Math.max(0, (future * a.target) / 10000 - a.value));
  const total = sum(deficits);
  if (!total) return deficits.map(() => 0);
  const unit = p.budget % 100 ? 1 : 100;
  const exact = deficits.map((n) => (n / total) * (p.budget / unit));
  const result = exact.map(Math.floor);
  const order = exact.map((n, i) => ({ i, f: n - result[i] })).sort((a, b) => b.f - a.f);
  const remaining = p.budget / unit - sum(result);
  for (let i = 0; i < remaining; i++) result[order[i].i]++;
  return result.map((n) => n * unit);
}
export function windowRows(rows, period) {
  if (!rows.length || period === 'Máx') return rows;
  const end = Temporal.PlainDate.from(rows.at(-1).date);
  const start =
    period === 'YTD'
      ? end.with({ month: 1, day: 1 })
      : end.subtract(
          { '1D': { days: 1 }, '1S': { weeks: 1 }, '1M': { months: 1 }, '1A': { years: 1 } }[period],
        );
  return rows.filter((r) => r.date >= start.toString());
}
export function fromOriginal(cells) {
  const p = empty();
  if (cells.A1 !== 'ACTIVO' || cells.M1 !== 'FECHA' || cells.N1 !== 'TOTAL APORTADO')
    throw Error('Se esperaba la hoja de inversiones original con activos en A y fechas en M.');
  p.budget = amount(cells.B10);
  for (let i = 2; i <= 7; i++) {
    const name = cells['A' + i]?.trim();
    if (!name) continue;
    p.assets.push({
      id: crypto.randomUUID(),
      name,
      unitPrice: 0,
      target: amount(cells['B' + i]),
      value: amount(cells['C' + i]),
      cost: null,
      symbol: '',
      units: 0,
      code: '',
      reserve: /^oro$/i.test(name) ? amount(cells.B11 || 0) : 0,
    });
  }
  for (const key of Object.keys(cells).filter((k) => /^M[0-9]+$/.test(k) && k !== 'M1')) {
    const i = key.slice(1),
      d = cells[key];
    if (!d) continue;
    const date = Number.isInteger(Number(d))
      ? Temporal.PlainDate.from('1899-12-30').add({ days: +d }).toString()
      : d.replace(/^(\d\d)[-/](\d\d)[-/](\d{4})$/, '$3-$2-$1');
    p.history.push({ date, paid: amount(cells['N' + i]), value: amount(cells['O' + i]) });
  }
  p.history.sort((a, b) => a.date.localeCompare(b.date));
  if (!p.assets.length || !p.history.length || balance(p) !== p.history.at(-1).value)
    throw Error('El valor de los activos debe coincidir con la última valoración.');
  return check(p);
}

export function reserveForecast(asset, contribution) {
  const available = asset.reserve + contribution;
  if (!asset.unitPrice) return { available };
  return {
    available,
    units: Math.floor(available / asset.unitPrice),
    remaining: available % asset.unitPrice,
  };
}
