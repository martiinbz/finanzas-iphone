import {Positions} from './Positions.jsx'
import React, { useEffect, useRef, useState } from 'react';
import { Plus, Bitcoin, Globe2, Mountain, Coins, ChartColumn, Layers, Settings2 } from 'lucide-react';
import { euro } from './core';
import { amount, balance, check, distribute, empty, sum, reserveForecast, windowRows } from './investments';
import { readOriginal } from './importInvestments';
import { clientId, prepareGoogle, authorize, synchronizeSheet } from './investmentSheets';
import './investments.css';
import { usePrices, Period, QuoteDetail, MarketResult } from './Prices';
import { lookup, revalue, estimateSeries } from './market';
const colors = ['#8bcaff', '#c8b5ff', '#6ee0bf', '#f5d16e', '#ff9e50', '#fa9db5'];
const pct = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %';
const dateText = (d) => d.split('-').reverse().join('/');
export function Gain({ value, cost, percent = false, label }) {
  const [relative, toggle] = useState(percent);
  if (cost == null) return <small>Falta coste</small>;
  const diff = value - cost;
  return (
    <button
      className="iv-gain"
      aria-label={'Cambiar resultado de ' + label + ' entre euros y porcentaje'}
      style={{ color: diff < 0 ? 'var(--red)' : diff > 0 ? 'var(--green)' : 'var(--muted)' }}
      onClick={() => toggle(!relative)}
    >
      {diff < 0 ? '▼ ' : diff > 0 ? '▲ ' : ''}
      {relative && cost ? pct((Math.abs(diff) * 100) / cost) : euro(Math.abs(diff))}
    </button>
  );
}
export function Graph({ rows, both = false }) {
  const [index, select] = useState(null);
  if (rows.length < 2) return <p className="iv-empty">Faltan valoraciones para trazar este periodo.</p>;
  const keys = both ? ['value', 'paid'] : ['value'],
    values = rows.flatMap((r) => keys.map((k) => r[k]));
  const min = Math.min(...values),
    range = Math.max(...values) - min;
  const time = (r) => Date.parse(r.date),
    start = time(rows[0]),
    end = time(rows.at(-1));
  const x = (r) => 6 + (348 * (time(r) - start)) / (end - start),
    y = (n) => (range ? 147 - ((n - min) * 132) / range : 82);
  const selected = rows[index] ?? rows.at(-1);
  function move(e) {
    const b = e.currentTarget.getBoundingClientRect(),
      at = ((e.clientX - b.left) * 360) / b.width;
    select(rows.reduce((best, r, i) => (Math.abs(x(r) - at) < Math.abs(x(rows[best]) - at) ? i : best), 0));
  }
  return (
    <div className="iv-graph">
      <svg
        viewBox="0 0 360 160"
        aria-label={both ? 'Valor y aportaciones' : 'Valor de cartera'}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => select(null)}
        onPointerCancel={() => select(null)}
      >
        <path d={'M0 ' + y(rows[0].value) + 'h360'} stroke="var(--border)" strokeDasharray="2 4" />
        {keys
          .slice()
          .reverse()
          .map((k) => (
            <g key={k} style={{ color: k === 'paid' ? 'var(--blue)' : both ? 'var(--green)' : 'var(--ink)' }}>
              <polyline
                fill="none"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth="2.6"
                points={rows.map((r) => x(r) + ',' + y(r[k])).join(' ')}
              />
              <circle cx={x(selected)} cy={y(selected[k])} r="4" fill="currentColor" />
            </g>
          ))}
      </svg>
      <div className="iv-flex">
        <small>{dateText(selected.date)}</small>
        <b style={{ color: both ? 'var(--green)' : undefined }}>{euro(selected.value)}</b>
        {both && <b style={{ color: 'var(--blue)' }}>{euro(selected.paid)}</b>}
      </div>
    </div>
  );
}
function Forecast({ asset, contribution }) {
  const { units, remaining } = reserveForecast(asset, contribution);
  if (units == null) return <small>Introduce el precio por unidad para calcular la compra.</small>;
  return (
    <>
      <progress aria-label="Reserva para la siguiente unidad" value={remaining} max={asset.unitPrice} />
      <p>
        {units} uds. a {euro(asset.unitPrice)} · Sobrante {euro(remaining)}
      </p>
      <small>Faltan {euro(asset.unitPrice - remaining)} para otra unidad.</small>
    </>
  );
}
function Badge({ a, i }) {
  const Logo = /btc|bitcoin/i.test(a.name)
    ? Bitcoin
    : /oro|gold/i.test(a.name)
      ? Coins
      : /world|mundo/i.test(a.name)
        ? Globe2
        : /small/i.test(a.name)
          ? ChartColumn
          : /emim/i.test(a.name)
            ? Mountain
            : Layers;
  return (
    <span className="iv-badge" style={{ color: colors[i % colors.length] }}>
      <Logo size={21} />
    </span>
  );
}
function SheetLink({ p, save }) {
  const [customId, configure] = useState(() => localStorage.getItem('finanzas-google-client') || '');
  const configured = clientId || customId;
  const [token, setToken] = useState(''),
    [msg, message] = useState(''),
    busy = useRef(false);
  async function run(key) {
    if (busy.current) return;
    busy.current = true;
    try {
      const next = await synchronizeSheet(p, key);
      if (next !== p) await save(next);
      message('Sincronizado · ' + new Date().toLocaleTimeString('es-ES'));
    } catch (e) {
      setToken('');
      message(e.message);
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!token) return;
    const sync = () => {
      if (!document.hidden) run(token);
    };
    const first = setTimeout(sync, 1300),
      timer = setInterval(sync, 60000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [p, token]);
  return (
    <details className="card" onToggle={event => {
      if (event.currentTarget.open && configured) prepareGoogle().catch(e => message(e.message));
    }}>
      <summary>Google Sheets</summary>
      {p.sheet && (
        <a
          target="_blank"
          rel="noreferrer"
          href={'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(p.sheet.id)}
        >
          Abrir hoja vinculada
        </a>
      )}
      {configured ? (
        <>
          <p>
            Al conectar se sincroniza cada minuto mientras estás en Inversiones. Solo edita los valores de la
            hoja de Finanzas.
          </p>
          <button
            onClick={async () => {
              try {
                if (token) return run(token);
                const key = await authorize(configured);
                setToken(key);
                await run(key);
              } catch (e) {
                message(e.message);
              }
            }}
          >
            {token ? 'Sincronizar ahora' : p.sheet ? 'Reconectar' : 'Crear y vincular hoja nueva'}
          </button>
          {token && (
            <button
              onClick={() => {
                setToken('');
                message('Pausado');
              }}
            >
              Pausar
            </button>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const id = e.target.elements.oauth.value.trim();
            localStorage.setItem('finanzas-google-client', id);
            configure(id);
          }}
        >
          <p>
            En Google Cloud activa Google Sheets API, crea un cliente OAuth web y añade este origen
            autorizado:
          </p>
          <code>{location.origin}</code>
          <label>
            ID público de cliente Google
            <input
              name="oauth"
              required
              pattern="[0-9]+[a-zA-Z0-9\-]*\.apps\.googleusercontent\.com"
              placeholder="…apps.googleusercontent.com"
            />
          </label>
          <button>Guardar en este dispositivo</button>
        </form>
      )}
      {!clientId && customId && !token && (
        <button
          onClick={() => {
            localStorage.removeItem('finanzas-google-client');
            configure('');
          }}
        >
          Cambiar ID de Google
        </button>
      )}
      <p role="status">{msg}</p>
    </details>
  );
}
export function Investments({ ledger, commit, today }) {
  const raw = ledger.investments ?? empty();
  const quotes = usePrices(raw.assets);
  const p = revalue(raw, quotes),
    assets = p.assets,
    rows = raw.history,
    last = rows.at(-1),
    total = balance(p),
    plan = distribute(p);
  const [second, page] = useState(false),
    [period, range] = useState('Máx'),
    [edit, setEdit] = useState(null),
    [error, fail] = useState('');
  const dialog = useRef();
  const open = (kind, i) => {
    fail('');
    setEdit({ kind, i, base: JSON.stringify(raw) });
    if (!dialog.current.open) dialog.current.showModal();
  };
  async function save(next) {
    check(next);
    await commit((book) => {
      if (JSON.stringify(book.ledger.investments ?? empty()) !== JSON.stringify(raw))
        throw Error('La cartera cambió. Vuelve a abrir la edición.');
      book.ledger.investments = next;
    });
  }
  async function submit(e) {
    e.preventDefault();
    try {
      if (edit.base !== JSON.stringify(raw))
        throw Error('Cierra y vuelve a abrir para ver los últimos cambios.');
      const data = new FormData(e.target),
        get = (k) => String(data.get(k) ?? '').trim(),
        n = (k) => amount(get(k));
      const next = structuredClone(raw);
      if (edit.kind === 'plan') {
        next.budget = n('budget');
        next.assets.forEach((a, i) => (a.target = n('t' + i)));
        if (!distribute(next)) throw Error('Los objetivos deben sumar el 100 %.');
      } else if (edit.kind === 'record') {
        const date = get('date');
        if (last && date < last.date) throw Error('La fecha debe ser igual o posterior al último registro.');
        next.assets.forEach((a, i) => (a.value = n('v' + i)));
        if (last?.date === date) next.history.pop();
        next.history.push({ date, value: balance(next), paid: n('paid') });
      } else {
        const a = {
          id: assets[edit.i]?.id ?? crypto.randomUUID(),
          name: get('name'),
          code: get('code').toUpperCase(),
          symbol: get('symbol').toUpperCase(),
          units: get('units') ? Number(get('units')) : 0,
          value: n('value'),
          target: n('target'),
          cost: get('cost') ? n('cost') : null,
          reserve: n('reserve'),
          unitPrice: get('unit') ? n('unit') : 0,
        };
        next.assets[edit.i] = a;
      }
      await save(next);
      dialog.current.close();
    } catch (err) {
      fail(err.message);
    }
  }
  const a = assets[edit?.i],
    different = last && last.value !== total;
  const live = assets.some((a) => a.units && quotes[lookup(a)]?.rows);
  const plotted =
    live && last && today.toString() >= last.date
      ? [
          ...rows.filter((r) => r.date !== today.toString()),
          { date: today.toString(), paid: last.paid, value: total },
        ]
      : rows;
  const recorded = windowRows(plotted, period);
  const simulated = recorded.length < 2 && period !== 'Máx' ? estimateSeries(assets, quotes, period) : [];
  const input = (key, label, value, optional = false) => (
    <label key={key}>
      {label}
      <input
        type="number"
        step="0.01"
        min="0"
        inputMode="decimal"
        name={key}
        required={!optional}
        defaultValue={value == null ? '' : value / 100}
      />
    </label>
  );
  return (
    <section className="iv">
      <div className="iv-flex iv-top">
        <button aria-pressed={!second} onClick={() => page(false)}>
          Cartera
        </button>
        <button aria-pressed={second} onClick={() => page(true)}>
          Aportaciones
        </button>
        <button className="icon" aria-label="Añadir activo" onClick={() => open('asset', assets.length)}>
          <Plus />
        </button>
      </div>
      {!assets.length && (
        <div className="card">
          <h2>Tu primera inversión</h2>
          <p>Importa tu hoja original o empieza con un activo.</p>
          <button className="primary" onClick={() => open('asset', 0)}>
            Añadir activo
          </button>
          <label>
            Importar INVERSIONES.xlsx
            <input
              type="file"
              accept=".xlsx"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const imported = await readOriginal(file);
                  if (
                    confirm(
                      'Importar ' +
                        imported.assets.length +
                        ' activos y ' +
                        imported.history.length +
                        ' valoraciones por ' +
                        euro(balance(imported)) +
                        ' en tu libro privado?',
                    )
                  ) {
                    await save(imported);
                    fail('');
                  }
                } catch (err) {
                  fail(err.message);
                }
              }}
            />
          </label>
          {!edit && error && <p role="alert">{error}</p>}
        </div>
      )}
      {!!assets.length &&
        (!second ? (
          <>
            <div>
              <small>Valor de la cartera</small>
              <div className="iv-flex iv-total">
                <strong>{euro(total)}</strong>
                {last && (!different || live) && <Gain value={total} cost={last.paid} label="la cartera" />}
              </div>
              <small>
                {live
                  ? 'Estimación · Últimas cotizaciones y valores manuales'
                  : different
                    ? 'Pendiente de registrar valoración'
                    : last
                      ? 'Sobre lo aportado · ' + dateText(last.date)
                      : 'Registra tu primera valoración'}
              </small>
            </div>
            <Period period={period} change={range} />
            <Graph key={period} rows={simulated.length >= 2 ? simulated : recorded} />
            {simulated.length >= 2 && (
              <small>
                Simulación con las unidades actuales durante todo el periodo. El histórico registrado se
                conserva aparte.
              </small>
            )}
            <div>
              <div className="iv-flex">
                <h2>Inversiones</h2>
                <small>{period === 'Máx' ? 'Desde la compra¹' : 'Mercado · ' + period}</small>
              </div>
              {assets.map((a, i) => (
                <div className="iv-row" key={a.id}>
                  <button onClick={() => open('detail', i)}>
                    <Badge a={a} i={i} />
                    <span>
                      {a.name}
                      <small>{euro(a.value)}</small>
                    </span>
                  </button>{' '}
                  <MarketResult
                    asset={a}
                    quote={quotes[lookup(a)]}
                    period={period}
                    edit={() => open('asset', i)}
                  />
                </div>
              ))}
            </div>
            <small>
              {period === 'Máx'
                ? '¹ Sin coste, Mercado muestra el cambio de cotización desde el primer dato disponible.'
                : 'Variación del precio en el periodo. En euros se aplica a la cantidad actual o estimada. No incluye operaciones ni dividendos.'}
            </small>
            <button onClick={() => open('record')}>Registrar valoración</button>
            <div>
              <h2>Evolución histórica</h2>
              <div className="iv-key">
                <span>● Cartera</span> <span>● Aportaciones</span>
              </div>
              <Graph rows={rows} both />
            </div>
          </>
        ) : (
          <>
            <div className="iv-flex">
              <div>
                <small>Aportación mensual</small>
                <div className="iv-total">
                  <strong>{euro(p.budget)}</strong>
                </div>
              </div>
              <button onClick={() => open('plan')}>
                <Settings2 size={16} /> Ajustar
              </button>
            </div>
            {total > 0 && (
              <div
                className="iv-ring"
                style={{
                  background:
                    'conic-gradient(' +
                    assets
                      .map(
                        (a, i) =>
                          colors[i % colors.length] +
                          ' ' +
                          (sum(assets.slice(0, i).map((a) => a.value)) * 100) / total +
                          '% ' +
                          (sum(assets.slice(0, i + 1).map((a) => a.value)) * 100) / total +
                          '%',
                      )
                      .join(',') +
                    ')',
                }}
              >
                <div>
                  <small>Distribución</small>
                  <b>{euro(total)}</b>
                </div>
              </div>
            )}
            {!plan && <p role="alert">Ajusta los objetivos para que sumen el 100 %.</p>}
            <div>
              <div className="iv-grid">
                <small>Activo</small>
                <small>Actual</small>
                <small>Objetivo</small>
                <small>Aportar</small>
              </div>
              {assets.map((a, i) => (
                <button className="iv-grid" key={a.id} onClick={() => open('asset', i)}>
                  <span style={{ borderColor: colors[i % colors.length] }}>{a.name}</span>
                  <span>{total ? pct((a.value * 100) / total) : '—'}</span>
                  <span>{pct(a.target / 100)}</span>
                  <b>{plan ? euro(plan[i]) : '—'}</b>
                </button>
              ))}
            </div>
            {assets.map(
              (a, i) =>
                (a.reserve > 0 || a.unitPrice > 0 || /oro|gold/i.test(a.name)) && (
                  <div key={a.id} className="card">
                    <h2>Reserva · {a.name}</h2>
                    <p>
                      Guardado {euro(a.reserve)} · Con este mes {euro(a.reserve + (plan?.[i] ?? 0))}
                    </p>
                    <Forecast asset={a} contribution={plan?.[i] ?? 0} />
                    <small>
                      Fuera del valor invertido. Actualiza la reserva al apartar dinero o comprar una unidad.
                    </small>
                    <button onClick={() => open('asset', i)}>Editar reserva</button>
                  </div>
                ),
            )}
          </>
        ))}
      {!!assets.length && <Positions portfolio={raw} save={save}/>}
      {!!assets.length && <SheetLink p={raw} save={save} />}
      <dialog
        ref={dialog}
        onClose={() => {
          setEdit(null);
          fail('');
        }}
      >
        {edit?.kind === 'detail' && a && (
          <QuoteDetail
            asset={a}
            quote={quotes[lookup(a)]}
            initial={period}
            close={() => dialog.current.close()}
            edit={() => open('asset', edit.i)}
          />
        )}
        {edit && edit.kind !== 'detail' && (
          <form onSubmit={submit}>
            <h2>
              {edit.kind === 'plan'
                ? 'Plan mensual'
                : edit.kind === 'record'
                  ? 'Valoración de cartera'
                  : a
                    ? 'Editar activo'
                    : 'Nuevo activo'}
            </h2>
            {edit.kind === 'plan' ? (
              <>
                {input('budget', 'Presupuesto (€)', p.budget)}
                {assets.map((a, i) => input('t' + i, a.name + ' (%)', a.target))}
              </>
            ) : edit.kind === 'record' ? (
              <>
                <label>
                  Fecha
                  <input
                    type="date"
                    name="date"
                    required
                    min={last?.date}
                    defaultValue={last && last.date > today.toString() ? last.date : today.toString()}
                  />
                </label>
                <small>Si la fecha ya existe se actualizará ese registro.</small>
                {input(
                  'paid',
                  'Total aportado acumulado (€)',
                  last?.paid ?? (assets.every((a) => a.cost != null) ? sum(assets.map((a) => a.cost)) : null),
                )}
                {assets.map((a, i) => input('v' + i, a.name + ' (€)', a.value))}
              </>
            ) : (
              <>
                <label>
                  Nombre
                  <input name="name" maxLength="70" required defaultValue={a?.name} />
                </label>
                <label>
                  ISIN o símbolo (opcional)
                  <input name="code" maxLength="22" defaultValue={a?.code || (a ? lookup(a) : '')} />
                </label>
                <label>
                  Símbolo de mercado alternativo (opcional)
                  <input name="symbol" maxLength="22" placeholder="Ej. VWCE.DE" defaultValue={a?.symbol} />
                </label>
                <label>
                  Participaciones o unidades (opcional)
                  <input
                    name="units"
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    defaultValue={a?.units || ''}
                  />
                </label>
                <small>
                  Con unidades y cotización en euros, el valor se estima automáticamente. Comprueba el
                  producto en el gráfico antes de registrar una valoración.
                </small>
                {input('value', 'Valor actual (€)', a?.value ?? 0)}
                {input('cost', 'Coste de compra acumulado (€), opcional', a?.cost, true)}
                {input('target', 'Objetivo (%)', a?.target ?? (assets.length ? 0 : 10000))}
                {input('reserve', 'Reserva sin invertir (€)', a?.reserve ?? 0)}
                {input('unit', 'Precio por unidad completa (€), opcional', a?.unitPrice || null, true)}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary">Guardar</button>
            <button type="button" onClick={() => dialog.current.close()}>
              Cancelar
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
