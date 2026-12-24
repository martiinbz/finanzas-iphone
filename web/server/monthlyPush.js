import { madridDay } from '../src/daily.js';
import { randomUUID } from 'node:crypto';
import { sendNotification } from 'web-push';
import { instant } from '../src/core.js';
import { closedMonthReport } from '../src/monthlySavings.js';

function reminderDay(day) {
  return (
    day.endsWith('-26') || new Date(Date.parse(day) + 86400000).toISOString().slice(0, 7) !== day.slice(0, 7)
  );
}
export function reminder(day, portfolio) {
  const month = day.slice(0, 7);
  const last = !day.endsWith('-26');
  if (!portfolio?.assets?.some((a) => a.inPlan !== false) || !reminderDay(day)) return null;
  const thisMonth = (date) => date?.slice(0, 7) === month;
  if (
    portfolio.assets.some((a) => thisMonth(a.pending?.date)) ||
    portfolio.purchases?.some((p) => !p.independent && (thisMonth(p.date) || thisMonth(p.order?.date)))
  )
    return null;
  return {
    invest: true,
    month,
    title: last ? 'Último día del mes' : 'Hora de invertir',
    body: 'Revisa tu reparto y anota la orden de este mes en Aportaciones.',
  };
}
export function notificationConfig() {
  const [secret, publicKey, privateKey] = [
    'CRON_SECRET',
    'FINANZAS_VAPID_PUBLIC',
    'FINANZAS_VAPID_PRIVATE',
  ].map((name) => (process.env[name] ?? '').trim());
  if (!/^[a-f0-9]{64}$/.test(secret) || !/^[\w-]{87}$/.test(publicKey) || !/^[\w-]{43}$/.test(privateKey))
    return null;
  return { secret, publicKey, privateKey };
}

function jobClient(secret, invest) {
  const url = process.env.SUPABASE_URL ?? 'https://oflerogsjjpjputcspcc.supabase.co';
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE';
  return async (action, args = {}) => {
    const response = await fetch(
      url + '/rest/v1/rpc/' + (invest ? 'finance_investment_push_job' : 'finance_monthly_push_job'),
      {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_secret: secret, p_action: action, ...args }),
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!response.ok) throw Error('Error al procesar el aviso.');
    return response.json();
  };
}

export async function dispatchMonthly(
  config,
  {
    now = new Date().toISOString(),
    invest = false,
    job = jobClient(config.secret, invest),
    send = sendNotification,
  } = {},
) {
  const result = { sent: 0, failed: 0, expired: 0 };
  const day = madridDay(new Date(now));
  if (invest && !reminderDay(day)) return result;
  let cursor = null;
  for (;;) {
    const rows = await job('list', { p_id: cursor });
    if (!rows.length) return result;
    // Limit concurrent requests to avoid overloading the providers.
    for (let index = 0; index < rows.length; index += 5) {
      await Promise.all(
        rows.slice(index, index + 5).map(async (row) => {
          try {
            let message, month, end;
            if (invest) {
              month = day;
              message = reminder(day, row.portfolio);
              if (!message || row.investment_sent >= day) return;
            } else {
              const report = closedMonthReport(row.ledger, now);
              end = instant(report.end, row.ledger);
              month = report.id + '-01';
              if (row.sent_month >= month || Date.parse(row.created_at) >= Date.parse(end)) return;
              message = { title: report.title, body: report.body, month: report.id };
            }
            const key = { p_id: row.id, p_month: month, p_claim: randomUUID() };
            const subscription = await job('claim', { ...key, p_cutoff: end });
            if (!subscription) return;
            try {
              await send(subscription, JSON.stringify(message), {
                timeout: 9000,
                TTL: invest ? 3600 : 2 * 24 * 60 * 60,
                topic: (invest ? 'invertir-' : 'finanzas-') + message.month,
                vapidDetails: {
                  subject: 'https://finanzas-martiinbz.vercel.app',
                  publicKey: config.publicKey,
                  privateKey: config.privateKey,
                },
              });
            } catch (error) {
              const expired = [404, 410].includes(error.statusCode);
              await job(expired ? 'expired' : 'retry', key);
              result[expired ? 'expired' : 'failed']++;
              return;
            }
            await job('sent', key);
            result.sent++;
          } catch {
            result.failed++;
          }
        }),
      );
    }
    cursor = rows.at(-1).id;
  }
}
