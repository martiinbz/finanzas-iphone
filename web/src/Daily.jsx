import React, { useEffect, useState } from 'react';
import { dailyUpdates, madridDay, mergeDaily } from './daily';
import { lookup } from './market';
import { euro } from './core';

export function useDaily(p, quotes, commit, active, blocked) {
  const day = madridDay();
  useEffect(() => {
    if (blocked || !p?.history?.length || !p.assets.length || p.daily?.at(-1)?.date >= day) return;
    if (p.assets.some((a) => a.units && lookup(a) && (!quotes[lookup(a)]?.rows || quotes[lookup(a)].stale)))
      return;
    const id = setTimeout(() => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      const updates = dailyUpdates(p, quotes, day);
      if (!updates.length) return;
      commit((book) => {
        const current = book.ledger.investments;
        if (JSON.stringify(current) !== JSON.stringify(p)) throw Error('Datos actualizados en otra sesión');
        current.daily = mergeDaily(current, updates);
      }).catch(() => {}); // Re-evaluate on the next sync rather than overwrite newer changes.
    }, 1200);
    return () => clearTimeout(id);
  }, [p, quotes, active, day, blocked]);
}
const unitPrice = (n) =>
  (n / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 });
const label = (d) => d.split('-').reverse().join('/');
export function PriceStamp({ asset, quote }) {
  const row = quote?.rows?.at(-1);
  if (!row || !asset.units) return <small>Valor manual</small>;
  return (
    <small>
      {label(row.date)} · {unitPrice(row.value)}/ud.
    </small>
  );
}
export function Daily({ daily = [] }) {
  const [date, set] = useState('');
  const d = daily.find((r) => r.date === date) ?? daily.at(-1);
  if (!d) return null;
  return (
    <details className="card">
      <summary>Valoraciones diarias · {label(d.date)}</summary>
      <label>
        Fecha
        <select value={d.date} onChange={(e) => set(e.target.value)}>
          {[...daily].reverse().map((r) => (
            <option key={r.date} value={r.date}>
              {label(r.date)}
            </option>
          ))}
        </select>
      </label>
      <div className="iv-flex">
        <small>
          {
            {
              observed: 'Al abrir la app',
              scheduled: 'Cierre programado',
              reconstructed: 'Estimación retrospectiva',
            }[d.source]
          }
        </small>
        <b>{euro(d.value)}</b>
      </div>
      {d.positions.map((a) => (
        <div key={a.id}>
          <div className="iv-flex">
            <b>{a.name}</b>
            {euro(a.value)}
          </div>
          <small>
            {a.price
              ? a.units.toLocaleString('es-ES', { maximumFractionDigits: 12 }) +
                ' × ' +
                unitPrice(a.price) +
                ' · ' +
                label(a.asOf)
              : 'Valor manual guardado'}
          </small>
        </div>
      ))}
      <small>
        La fecha de cada precio es la de la fuente. El gráfico da prioridad a tus registros manuales.
      </small>
    </details>
  );
}
