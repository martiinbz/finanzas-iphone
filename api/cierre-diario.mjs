import { timingSafeEqual } from 'node:crypto';
import { quote } from './cotizacion.mjs';
import { lookup } from '../web/src/market.js';
import { dailyUpdates, madridDay } from '../web/src/daily.js';

export async function dispatchDaily(rpc, load, day) {
  const cache = new Map();
  let cursor = null,
    saved = 0,
    failed = 0;
  for (;;) {
    const books = await rpc({ p_after: cursor });
    if (!books.length) return { saved, failed };
    for (const book of books) {
      cursor = book.id;
      try {
        const p = book.portfolio;
        const quotes = {};
        const codes = [...new Set(p.assets.map(lookup).filter((c) => /^[A-Z0-9][A-Z0-9.-]{0,21}$/.test(c)))];
        for (let i = 0; i < codes.length; i += 5)
          await Promise.all(
            codes.slice(i, i + 5).map(async (code) => {
              if (!cache.has(code))
                cache.set(
                  code,
                  load(code).catch(() => null),
                );
              quotes[code] = await cache.get(code);
            }),
          );
        const updates = dailyUpdates(p, quotes, day, true);
        if (!updates.length) continue;
        if (await rpc({ p_owner: book.id, p_revision: book.revision, p_rows: updates })) saved++;
        else failed++;
      } catch {
        failed++;
      }
    }
  }
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET?.trim();
  if (req.method !== 'GET' || !secret || secret.length !== 64) return res.status(403).end();
  const supplied = Buffer.from(req.headers.authorization ?? ''),
    expected = Buffer.from('Bearer ' + secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return res.status(401).end();
  const url = process.env.SUPABASE_URL ?? 'https://oflerogsjjpjputcspcc.supabase.co';
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
  async function rpc(args) {
    const response = await fetch(url + '/rest/v1/rpc/finance_daily_job', {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: secret, ...args }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw Error('Cierre no disponible');
    return response.json();
  }
  try {
    const result = await dispatchDaily(rpc, (c) => quote(c, AbortSignal.timeout(9000)), madridDay());
    return res.status(result.failed ? 503 : 200).json(result);
  } catch {
    return res.status(503).json({ error: 'Cierre no disponible' });
  }
}
