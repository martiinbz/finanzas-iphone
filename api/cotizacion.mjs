import { additional, combine } from '../web/server/liveQuotes.js';
// Public market data only. No account IDs, positions or access tokens.
const known = new Map([
  ['BTC', 'BTC-EUR'],
  ['IE00BYX5NX33', '0P0001CLDK.F'],
  ['IE00B42W4L06', '0P0000XR9M.F'],
  ['IE000QAZP7L2', '0P0001XF3Z.F'],
  ['IE00B4ND3602', 'PPFB.DE'],
  ['VWCE', 'VWCE.DE'],
  ['IE00BK5BQT80', 'VWCE.DE'],
  ['EMIM', 'IS3N.DE'],
  ['IE00BKM4GZ66', 'IS3N.DE'],
]);
const valid = /^[A-Z0-9][A-Z0-9.-]{0,21}$/;
async function yahoo(path, signal) {
  const res = await fetch('https://query1.finance.yahoo.com/' + path, {
    signal,
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
  });
  if (!res.ok) throw Error('Datos de mercado no disponibles');
  return res.json();
}
async function history(code, signal, short) {
  let candidates = [known.get(code) ?? code];
  if (!known.has(code) && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(code)) {
    const data = await yahoo('v1/finance/search?q=' + code + '&quotesCount=20&newsCount=0', signal);
    candidates = (data.quotes ?? [])
      .filter(
        (q) =>
          q.isYahooFinance && valid.test(q.symbol) && ['ETF', 'MUTUALFUND', 'EQUITY'].includes(q.quoteType),
      )
      .map((q) => q.symbol);
    candidates.sort(
      (a, b) => Number(/\.(DE|F|AS|MI|PA|MC)$/.test(b)) - Number(/\.(DE|F|AS|MI|PA|MC)$/.test(a)),
    );
  }
  let usd;
  for (const symbol of candidates.slice(0, 4)) {
    const end = Math.floor(Date.now() / 1000);
    const data = await yahoo(
      'v8/finance/chart/' +
        symbol +
        (short
          ? '?range=5d&interval=1d'
          : !known.has(code)
            ? '?range=5y&interval=1d'
            : '?period1=0&period2=' + end + '&interval=1d'),
      signal,
    ).catch(() => null);
    const item = data?.chart?.result?.[0];
    if (!['EUR', 'USD'].includes(item?.meta?.currency)) continue;
    const prices = item.indicators?.quote?.[0]?.close ?? [];
    const daily = new Map();
    const format = new Intl.DateTimeFormat('sv-SE', { timeZone: item.meta.exchangeTimezoneName || 'UTC' });
    for (const [i, t] of (item.timestamp ?? []).entries()) {
      const price = prices[i];
      if (Number.isFinite(price) && price > 0)
        daily.set(format.format(t * 1000), Math.round(price * 1e6) / 1e4);
    }
    if (!daily.size) continue;
    if (item.meta.currency === 'USD') {
      usd ??= { symbol, name: item.meta.longName || item.meta.shortName || symbol, daily };
      continue;
    }
    return {
      symbol,
      name: item.meta.longName || item.meta.shortName || symbol,
      currency: 'EUR',
      rows: [...daily].map(([date, value]) => ({ date, value })),
    };
  }
  if (!usd) return null;
  const fx = await yahoo(
    'v8/finance/chart/EURUSD=X?' + (short ? 'range=1mo' : 'range=5y') + '&interval=1d',
    signal,
  );
  const rates = fx?.chart?.result?.[0];
  if (rates?.meta?.currency !== 'USD') return null;
  const values = rates.indicators?.quote?.[0]?.close ?? [];
  const dates = new Intl.DateTimeFormat('sv-SE', { timeZone: rates.meta.exchangeTimezoneName || 'UTC' });
  const validRates = (rates.timestamp ?? []).flatMap((t, i) =>
    Number.isFinite(values[i]) && values[i] > 0 ? [{ date: dates.format(t * 1000), rate: values[i] }] : [],
  );
  const rows = [];
  let i = -1;
  for (const [date, price] of usd.daily) {
    while (i + 1 < validRates.length && validRates[i + 1].date <= date) i++;
    if (i < 0 || Date.parse(date) - Date.parse(validRates[i].date) > 7 * 86400000) continue;
    rows.push({ date, value: Math.round((price / validRates[i].rate) * 1e4) / 1e4 });
  }
  return rows.at(-1)?.date === [...usd.daily.keys()].at(-1)
    ? { symbol: usd.symbol, name: usd.name, currency: 'EUR', originalCurrency: 'USD', rows }
    : null;
}
export async function quote(code, signal, short = false) {
  const [base, extra] = await Promise.all([
    history(code, signal, short).catch(() => null),
    additional(code, signal),
  ]);
  return combine(base, extra, code);
}
export default async function handler(req, res) {
  const code = req.query?.code;
  if (req.method !== 'GET' || typeof code !== 'string' || !valid.test(code))
    return res.status(400).json({ error: 'ISIN o símbolo no válido.' });
  try {
    const short = req.query.latest === '1';
    const result = await quote(code, AbortSignal.timeout(8500), short);
    if (!result)
      return res
        .status(404)
        .json({ error: 'Sin cotización en EUR. Revisa el ISIN o indica el símbolo de mercado.' });
    const ttl = code.startsWith('BTC') ? 45 : code === 'IE00B4ND3602' || code === 'PPFB.DE' ? 240 : 1500;
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + ttl);
    if (short) return res.status(200).json({ code, currency: result.currency, ...result.rows.at(-1) });
    return res.status(200).json(result);
  } catch {
    return res.status(503).json({ error: 'Cotización temporalmente no disponible.' });
  }
}
