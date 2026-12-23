// Public market data only. No account IDs, positions or access tokens.
const known = new Map([
  ['BTC', 'BTC-EUR'],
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
export async function quote(code, signal) {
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
  for (const symbol of candidates.slice(0, 4)) {
    const end = Math.floor(Date.now() / 1000);
    const data = await yahoo(
      'v8/finance/chart/' + symbol + '?period1=0&period2=' + end + '&interval=1d',
      signal,
    ).catch(() => null);
    const item = data?.chart?.result?.[0];
    if (item?.meta?.currency !== 'EUR') continue;
    const prices = item.indicators?.quote?.[0]?.close ?? [];
    const daily = new Map();
    const format = new Intl.DateTimeFormat('sv-SE', { timeZone: item.meta.exchangeTimezoneName || 'UTC' });
    for (const [i, t] of (item.timestamp ?? []).entries()) {
      const price = prices[i];
      if (Number.isFinite(price) && price > 0)
        daily.set(format.format(t * 1000), Math.round(price * 1e6) / 1e4);
    }
    if (daily.size)
      return {
        symbol,
        name: item.meta.longName || item.meta.shortName || symbol,
        currency: 'EUR',
        rows: [...daily].map(([date, value]) => ({ date, value })),
      };
  }
  return null;
}
export default async function handler(req, res) {
  const code = req.query?.code;
  if (req.method !== 'GET' || typeof code !== 'string' || !valid.test(code))
    return res.status(400).json({ error: 'ISIN o símbolo no válido.' });
  try {
    const result = await quote(code, AbortSignal.timeout(8500));
    if (!result)
      return res
        .status(404)
        .json({ error: 'Sin cotización en EUR. Revisa el ISIN o indica el símbolo de mercado.' });
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(result);
  } catch {
    return res.status(503).json({ error: 'Cotización temporalmente no disponible.' });
  }
}
