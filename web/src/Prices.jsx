import { isPrivate, mask } from './privacy';
import { unitPrice } from './Daily';
import { supabase } from './sync';
import React, { useEffect, useState } from 'react';
import { positionReturn, marketOnly } from './returns';
import { lookup, positionSeries } from './market';
import { Graph, Gain } from './Investments';
import { euro } from './privacy';
import { Copy, X } from 'lucide-react';
export function usePrices(assets) {
  const [quotes, set] = useState({});
  const keys = JSON.stringify([...new Set(assets.map(lookup).filter(Boolean))]);
  useEffect(() => {
    const controller = new AbortController();
    const checked = new Map();
    let last = 0,
      busy = false;
    const codes = JSON.parse(keys);
    let cached = {};
    const refresh = async (event) => {
      if (document.hidden || !navigator.onLine || busy || Date.now() - last < (event ? 10000 : 55000)) return;
      last = Date.now();
      busy = true;
      if (codes.length && !checked.size) {
        const { data } = await Promise.resolve(
          supabase.rpc('finance_market_prices').abortSignal(AbortSignal.timeout(3500)),
        ).catch(() => ({}));
        cached = data ?? {};
      }
      for (let i = 0; i < codes.length; i += 5) {
        await Promise.all(
          codes.slice(i, i + 5).map(async (code) => {
            const interval = /^BTC(-EUR)?$/.test(code)
              ? 1
              : ['IE00B4ND3602', 'PPFB.DE'].includes(code)
                ? 5
                : 30;
            if (!event && Date.now() - (checked.get(code) || 0) < interval * 60000 - 5000) return;
            if (controller.signal.aborted) return;
            let quote;
            try {
              const res = await fetch('/api/cotizacion?code=' + encodeURIComponent(code), {
                signal: AbortSignal.any
                  ? AbortSignal.any([controller.signal, AbortSignal.timeout(14000)])
                  : controller.signal,
              });
              quote = await res.json();
              if (!res.ok || !quote.rows?.length) throw Error(quote.error || 'Sin cotización');
              checked.set(code, Date.now());
            } catch (err) {
              if (controller.signal.aborted) return;
              quote = { error: 'Sin precio en EUR. Revisa el identificador o el símbolo de mercado.' };
            }
            if (controller.signal.aborted) return;
            set((old) => {
              const prior = old[code];
              const backup = cached[code];
              let next = quote.error && prior?.rows ? { ...prior, stale: true } : quote;
              if (prior?.rows && quote.rows && prior.rows[0].date < quote.rows[0].date) {
                next = {
                  ...quote,
                  rows: [...prior.rows.filter((r) => r.date < quote.rows[0].date), ...quote.rows],
                };
              }
              const previous = prior?.rows?.at(-1);
              const best = backup && (!previous || backup.date > previous.date) ? backup : previous;
              if (best && (!next.rows?.length || best.date > next.rows.at(-1).date)) {
                next = { ...next, rows: [...(next.rows ?? []), best], stale: true };
              }
              return { ...old, [code]: next };
            });
          }),
        );
      }
      busy = false;
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', refresh);
      clearInterval(timer);
      controller.abort();
    };
  }, [keys]);
  return quotes;
}
export function Period({ period, change, history = false }) {
  const options = history ? ['1S', '1M', '3M', '1A', 'YTD', 'Máx'] : ['1D', '1S', '1M', '1A', 'YTD', 'Máx'];
  return (
    <div
      className="iv-period"
      role="group"
      aria-label={history ? 'Periodo del histórico' : 'Periodo del gráfico'}
    >
      {options.map((s) => (
        <button type="button" key={s} aria-pressed={period === s} onClick={() => change(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}
export function MarketResult({ asset, quote, period, end, portfolio }) {
  const result = positionReturn(portfolio, asset, quote, period, end);
  if (result.reason) return <small title={result.reason}>—</small>;
  return (
    <div className="iv-result">
      <Gain {...result} label={asset.name} percent />
    </div>
  );
}
export function QuoteDetail({ asset, quote, initial, start, end, close, edit, portfolio, transaction }) {
  const [period, change] = useState(initial),
    [copied, mark] = useState('');
  const result = positionReturn(portfolio, asset, quote, period, end);
  const rows = positionSeries(
    quote?.rows ?? [],
    period,
    asset.stock && !asset.units ? quote?.rows?.[0]?.date : start,
    end,
  );
  const transactions = [...(portfolio.purchases ?? []), ...(portfolio.payouts ?? [])]
    .filter((x) => x.assetID === asset.id)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
  const last = rows.at(-1),
    code = asset.code || lookup(asset);
  return (
    <div className="iv-detail">
      <div className="iv-flex">
        <h2>Cotización de mercado</h2>
        <button aria-label="Cerrar cotización" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {last && (
        <div className="iv-flex iv-total">
          <strong>{unitPrice(last.value)}</strong>
          {rows.length > 1 && <Gain value={last.value} cost={rows[0].value} label="la cotización" percent />}
        </div>
      )}
      <Period period={period} change={change} />
      {quote?.rows ? (
        <Graph key={period} rows={rows} />
      ) : (
        <p className="iv-empty">
          {!lookup(asset)
            ? 'Añade el ISIN o símbolo para consultar el gráfico.'
            : quote?.error || 'Consultando la cotización…'}
        </p>
      )}
      <div>
        <h2>{asset.name}</h2>
        {code && (
          <button
            className="iv-copy"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                mark('Copiado');
              } catch {
                mark('Selecciona el código para copiarlo');
              }
            }}
          >
            {code} <Copy size={14} /> {copied}
          </button>
        )}
        {quote?.rows && (
          <p>
            <small>
              {quote.name} · {quote.symbol} · EUR · {last?.provider || 'Yahoo Finance'} · {last?.date}
            </small>
          </p>
        )}
      </div>
      <div className="iv-flex">
        <small>Valor de la posición</small>
        <b>{euro(asset.value)}</b>
      </div>
      {asset.units > 0 && (
        <div className="iv-flex">
          <small>Unidades</small>
          {isPrivate() ? mask : asset.units}
        </div>
      )}
      {!marketOnly(period, end) && (
        <div className="iv-flex">
          <small>Tu rentabilidad · {period}</small>
          {result.reason ? <small>{result.reason}</small> : <Gain {...result} label="la posición" percent />}
        </div>
      )}
      {(asset.stock || asset.inPlan === false) && (
        <>
          {asset.units > 0 && asset.cost != null && (
            <div className="iv-flex">
              <small>Precio medio de compra</small>
              <b>{unitPrice(asset.cost / asset.units)}</b>
            </div>
          )}
          {quote?.originalCurrency === 'USD' && <small>Cotización convertida de USD a EUR</small>}
          <div className="iv-trades">
            <button type="button" className="primary" onClick={() => transaction('buy')}>
              Comprar
            </button>
            <button type="button" disabled={!asset.units} onClick={() => transaction('sale')}>
              Vender
            </button>
            <button type="button" disabled={!asset.units} onClick={() => transaction('dividend')}>
              Dividendo
            </button>
          </div>
          {!!transactions.length && (
            <details>
              <summary>Operaciones ({transactions.length})</summary>
              {transactions.map((t, i) => (
                <div className="iv-flex" key={t.id ?? i}>
                  <div>
                    {t.kind === 'sale' ? 'Venta' : t.kind === 'dividend' ? 'Dividendo' : 'Compra'}
                    <small style={{ display: 'block' }}>
                      {t.date.split('-').reverse().join('/')}
                      {!isPrivate() && t.quantity
                        ? ' · ' + t.quantity.toLocaleString('es-ES', { maximumFractionDigits: 12 }) + ' uds.'
                        : ''}
                    </small>
                  </div>
                  <b>{euro(t.amount ?? t.spent)}</b>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      <button onClick={edit}>Editar activo</button>
    </div>
  );
}
