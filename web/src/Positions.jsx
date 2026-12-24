import { euro } from './privacy';
import React, { useState } from 'react';
import { updatePositions } from './positions';
export function Positions({ portfolio, save }) {
  const [text, set] = useState(''),
    [preview, show] = useState(null),
    [notice, status] = useState(''),
    [busy, wait] = useState(false);
  async function apply(e) {
    e.preventDefault();
    status('');
    try {
      if (!preview) {
        show({ ...updatePositions(portfolio, text), base: JSON.stringify(portfolio) });
        return;
      }
      if (preview.base !== JSON.stringify(portfolio))
        throw Error('La cartera cambió. Vuelve a revisar las posiciones.');
      wait(true);
      await save(preview.next);
      set('');
      show(null);
      status('Posiciones guardadas. Se conservan tus objetivos y valoraciones.');
    } catch (err) {
      show(null);
      status(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="card">
      <summary>Importar participaciones</summary>
      <form onSubmit={apply}>
        <label>
          Una línea por activo
          <textarea
            rows="6"
            placeholder="ISIN o símbolo; unidades; nombre actual; nombre nuevo"
            value={text}
            onChange={(e) => {
              set(e.target.value);
              show(null);
              status('');
            }}
            required
          />
        </label>
        <small>
          Si ya hay un ISIN guardado, basta con el código y las unidades. Para vincularlo por primera vez,
          añade el nombre actual de tu hoja. El nuevo nombre es opcional. Para completar un coste vacío usa
          ISIN;unidades;COSTE;importe total en euros.
        </small>
        {preview?.changes.map((c) => (
          <div key={c.id}>
            <b>{c.cost ? c.name + ' · Coste ' + euro(c.cost) : c.previous + ' → ' + c.name}</b>
            <br />
            <small>
              {c.code} · {c.units.toLocaleString('es-ES', { maximumFractionDigits: 12 })} unidades
            </small>
          </div>
        ))}
        <button className="primary" disabled={busy}>
          {preview ? 'Confirmar participaciones' : 'Revisar posiciones'}
        </button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
