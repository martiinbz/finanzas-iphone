import { decimalInput, unitsInput, decimalValue, previewCents } from './decimalInput';
import { isPrivate } from './privacy';
import React, { useState } from 'react';
import { lookup } from './market';
import { euro } from './privacy';
import { unitPrice, whole } from './portfolio';

export function Reserve({ asset: a, amount, month, quotes, change, edit }) {
  const price = unitPrice(a, quotes);
  const done = a.reserveMonth === month;
  const available = a.reserve;
  const units = price ? Math.floor(available / price) : 0;
  return (
    <section className="card iv-reserve">
      <div className="iv-flex">
        <h2>{a.name}</h2>
        <button className="link" onClick={edit}>
          Editar
        </button>
      </div>
      <small>Reserva sin invertir</small>
      <strong>{euro(available)}</strong>
      {isPrivate() ? null : price ? (
        <>
          <progress max={price} value={units ? price : available} />
          <b>
            {units
              ? 'Puedes comprar ' + units + (units === 1 ? ' unidad' : ' unidades')
              : 'Faltan ' + euro(price - available) + ' para una unidad'}
          </b>
          <small>
            {euro(price)} por unidad · {quotes[lookup(a)]?.rows ? 'Última cotización' : 'Precio orientativo'}
            {units ? ' · Quedarían ' + euro(available % price) : ''}
          </small>
        </>
      ) : (
        <small>Introduce el precio por unidad o vincula un ISIN.</small>
      )}
      <p>
        {done
          ? 'Ya reservado este mes · ' + euro(a.reserveAdded || 0)
          : 'Propuesta del mes · ' + euro(amount || 0)}
      </p>
      {whole(a) && (
        <button onClick={() => change(!a.autoReserve)}>
          {a.autoReserve ? 'Pausar reserva mensual' : 'Activar reserva mensual'}
        </button>
      )}
      <small>
        Al activarla, la propuesta se anota una vez al mes al abrir Inversiones. No mueve dinero ni envía
        órdenes.
      </small>
    </section>
  );
}
export function OrderFields({ asset: a, today, input, last }) {
  const [quantity, setQuantity] = useState(''),
    [paid, setPaid] = useState(String((a.pending?.amount ?? 0) / 100).replace('.', ','));
  if (!a.pending) return null;
  return (
    <>
      <b>
        {a.name} · {euro(a.pending.amount)} solicitados
      </b>
      <label>
        Fecha de ejecución
        <input type="date" name="date" min={a.pending.date} max={today} required defaultValue={today} />
      </label>
      <label>
        Unidades recibidas
        <input
          required
          {...unitsInput(whole(a))}
          name="quantity"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </label>
      <label>
        Total cobrado con comisiones (€)
        <input
          required
          {...decimalInput}
          name="spent"
          value={paid}
          onChange={(e) => setPaid(e.target.value)}
        />
      </label>
      {decimalValue(quantity) > 0 && decimalValue(paid) > 0 && (
        <b>
          Coste por unidad ·{' '}
          {(decimalValue(paid) / decimalValue(quantity)).toLocaleString('es-ES', {
            maximumFractionDigits: 6,
          })}{' '}
          €
        </b>
      )}
      {a.reserve > 0 && (
        <label className="iv-check">
          <input name="useReserve" type="checkbox" defaultChecked={a.reserve >= a.pending.amount} />
          Usar reserva ({euro(a.reserve)})
        </label>
      )}
      {!last && input('priorPaid', 'Capital aportado antes de esta compra (€)', null)}
      <small>
        Se sumará el importe al capital aportado y las unidades a tu posición. No vuelvas a registrarlo como
        aportación en el histórico.
      </small>
    </>
  );
}
export function PlanFields({ assets, budget, input }) {
  const [total, set] = useState(assets.reduce((n, a) => n + a.target, 0));
  return (
    <>
      {input('budget', 'Presupuesto mensual (€)', budget)}
      <div className="iv-flex">
        <b>Objetivos</b>
        <b style={{ color: total === 10000 ? 'var(--green)' : 'var(--red)' }}>
          {(total / 100).toLocaleString('es-ES')} / 100 %
        </b>
      </div>
      <div
        className="iv-inputs"
        onChange={(e) =>
          set([...e.currentTarget.querySelectorAll('input')].reduce((n, i) => n + previewCents(i.value), 0))
        }
      >
        {assets.map((a, i) => input('t' + i, a.name + ' (%)', a.target))}
      </div>
    </>
  );
}
export function ValuationFields({ assets, input }) {
  const [value, setValue] = useState(assets.reduce((n, a) => n + a.value, 0));
  return (
    <>
      <div className="iv-flex">
        <b>Valor actualizado</b>
        <strong>{euro(value)}</strong>
      </div>
      <small>Los precios ya están cargados. Corrige solo los importes que difieran de tu bróker.</small>
      <div
        className="iv-inputs"
        onChange={(e) =>
          setValue(
            [...e.currentTarget.querySelectorAll('input')].reduce((n, i) => n + previewCents(i.value), 0),
          )
        }
      >
        {assets.map((a, i) => input('v' + i, a.name + ' (€)', a.value))}
      </div>
    </>
  );
}
