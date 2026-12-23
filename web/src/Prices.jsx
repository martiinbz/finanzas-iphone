import React, { useEffect, useState } from 'react';
import { lookup, series, performance } from './market';
import { Graph, Gain } from './Investments';
import { euro } from './core';
import { Copy, X } from 'lucide-react';
export function usePrices(assets) {
  const [quotes, set] = useState({});
  const keys = JSON.stringify([...new Set(assets.map(lookup).filter(Boolean))]);
  useEffect(() => {
    const controller = new AbortController();
    let last = 0,
      busy = false;
    const refresh = async () => {
      if (document.hidden || !navigator.onLine || busy || Date.now() - last < 60000) return;
      last = Date.now();
      busy = true;
      for (const code of JSON.parse(keys)) {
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
        } catch (err) {
          if (controller.signal.aborted) return;
          quote = { error: 'Sin precio en EUR. Revisa el identificador o el símbolo de mercado.' };
        }
        if (!controller.signal.aborted)
          set((old) => ({
            ...old,
            [code]: quote.error && old[code]?.rows ? { ...old[code], stale: true } : quote,
          }));
      }
      busy = false;
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', refresh);
    const timer = setInterval(refresh, 5 * 60 * 1000);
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
export function Period({ period, change }) {
  return (
    <div className="iv-period">
      {['1D', '1S', '1M', '1A', 'YTD', 'Máx'].map((s) => (
        <button type="button" key={s} aria-pressed={period === s} onClick={() => change(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}
export function MarketResult({ asset, quote, period, edit }) {
  const result = performance(asset, quote?.rows ?? [], period);
  if (!result)
    return (
      <button className="iv-cost" onClick={edit}>
        {!lookup(asset)
          ? 'Añadir ISIN'
          : quote?.error
            ? 'Revisar código'
            : period === 'Máx'
              ? 'Añadir coste'
              : 'Sin datos'}
      </button>
    );
  return (
    <div className="iv-result">
      <Gain {...result} label={asset.name} percent />
      {period === 'Máx' && asset.cost == null && <small>Mercado</small>}
    </div>
  );
}
export function QuoteDetail({ asset, quote, initial, close, edit }) {
  const [period, change] = useState(initial),
    [copied, mark] = useState('');
  const rows = series(quote?.rows ?? [], period);
  const last = rows.at(-1),
    code = asset.code || lookup(asset);
  return (
    <div className="iv-detail">
      <div className="iv-flex">
        <h2>Cotización</h2>
        <button aria-label="Cerrar cotización" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {last && (
        <div className="iv-flex iv-total">
          <strong>{euro(last.value)}</strong>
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
              {quote.name} · {quote.symbol} · EUR · Yahoo Finance · {last?.date}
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
          {asset.units}
        </div>
      )}
      {asset.cost != null && (
        <div className="iv-flex">
          <small>Desde la compra</small>
          <Gain value={asset.value} cost={asset.cost} label="la posición" />
        </div>
      )}
      <button onClick={edit}>Editar activo</button>
    </div>
  );
}
