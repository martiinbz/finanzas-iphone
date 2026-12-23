// Fixed mappings checked against the EUR share classes in the FT fund summaries.
const funds = new Map([
  ['IE00BYX5NX33', '667887206'],
  ['IE00B42W4L06', '53050769'],
  ['IE000QAZP7L2', '1009291676'],
]);
const today = () => new Date().toISOString().slice(0, 10);
function point(date, price, provider) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today() || !Number.isFinite(price) || price <= 0)
    return null;
  return { date, value: Math.round(price * 1e6) / 1e4, provider };
}
export function ftRows(data, code) {
  const item = data.Elements?.[0];
  if (!funds.has(code) || item?.Symbol !== funds.get(code) || item.Currency !== 'EUR' || item.Status !== 1)
    return [];
  const closes = item.ComponentSeries.find((s) => s.Type === 'Close')?.Values;
  if (!closes || closes.length !== data.Dates.length) return [];
  return data.Dates.map((serial, i) =>
    point(new Date((serial - 25569) * 86400000).toISOString().slice(0, 10), closes[i], 'FT'),
  ).filter(Boolean);
}
async function financialTimes(code, signal) {
  const res = await fetch('https://markets.ft.com/data/chartapi/series', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      days: 10,
      dataPeriod: 'Day',
      dataInterval: 1,
      bars: 10,
      startOffsetDays: 0,
      elements: [{ Label: 'a', Type: 'price', Symbol: funds.get(code), DataParams: {} }],
    }),
  });
  return res.ok ? ftRows(await res.json(), code) : [];
}
export function finectRows(html, code) {
  const offer = html.match(/"offers":\{"@type":"Offer","price":"([\d.]+)","priceCurrency":"EUR"/);
  const date = html.match(/Datos a <time dateTime="(\d{4}-\d\d-\d\d)T/);
  if (!offer || !date || !html.includes('"name":"' + code + ' - ')) return [];
  return [point(date[1], Number(offer[1]), 'Finect')].filter(Boolean);
}
async function finect(code, signal) {
  const res = await fetch('https://www.finect.com/fondos-inversion/' + code, { signal });
  return res.ok ? finectRows(await res.text(), code) : [];
}
async function bitcoin(signal) {
  const res = await fetch('https://api.exchange.coinbase.com/products/BTC-EUR/ticker', { signal });
  const data = await res.json();
  if (!res.ok || !(Math.abs(Date.parse(data.time) - Date.now()) < 300000)) return [];
  return [point(data.time.slice(0, 10), Number(data.price), 'Coinbase')].filter(Boolean);
}
export function combine(history, extra, code) {
  if (!extra.length) return history;
  const rows = new Map(history?.rows.map((r) => [r.date, r]) ?? []);
  for (const row of extra) {
    const old = rows.get(row.date);
    if (!old || row.provider === 'Coinbase' || row.provider === 'FT') rows.set(row.date, row);
  }
  return {
    ...(history ?? { name: code, symbol: code, currency: 'EUR' }),
    rows: [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
export async function additional(code, signal) {
  if (code === 'BTC' || code === 'BTC-EUR') return bitcoin(signal).catch(() => []);
  if (!funds.has(code)) return [];
  const [ft, fine] = await Promise.all([
    financialTimes(code, signal).catch(() => []),
    finect(code, signal).catch(() => []),
  ]);
  return [...ft, ...fine];
}
