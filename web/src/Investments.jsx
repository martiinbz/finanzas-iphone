import { trade, withPayouts } from './shares';
import { openingDay, carriedReturn, periodBoundary } from './returns';
import { isPrivate, togglePrivacy, mask } from './privacy';
import { proposedOrder, startBatch, transferPurchase } from './orders';
import { Daily } from './Daily';
import { combinedHistory } from './daily';
import { Positions } from './Positions.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { Reserve, OrderFields, PlanFields, ValuationFields } from './OrderPanel';
import { whole, settle, periodResult, performanceCurve, accrue } from './portfolio';
import { X, Plus, Bitcoin, Globe2, Mountain, Coins, ChartColumn, Layers, Settings2 } from 'lucide-react';
import { euro } from './privacy';
import { inPlan, amount, balance, check, distribute, empty, sum, windowRows } from './investments';
import { readOriginal } from './importInvestments';
import { clientId, prepareGoogle, authorize, synchronizeSheet } from './investmentSheets';
import './investments.css';
import { Period, QuoteDetail, MarketResult } from './Prices';
import { lookup, revalue, estimateSeries, series, positionStart, coversInception } from './market';
const colors = ['#8bcaff', '#c8b5ff', '#6ee0bf', '#f5d16e', '#ff9e50', '#fa9db5'];
const pct = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %';
const dateText = (d) => d.split('-').reverse().join('/');
export function Gain({ value, cost, percent = false, label, onPercent }) {
  const [local, toggle] = useState(percent);
  const relative = onPercent ? percent : local;
  if (cost == null) return <small>Falta coste</small>;
  const diff = value - cost;
  const hidden = isPrivate();
  const result = (relative || hidden) && cost ? pct((Math.abs(diff) * 100) / cost) : euro(Math.abs(diff));
  return (
    <button
      className="iv-gain"
      disabled={hidden}
      aria-label={
        hidden
          ? 'Rentabilidad de ' + label + ' ' + (diff < 0 ? 'menos ' : '') + result
          : 'Cambiar resultado de ' + label + ' entre euros y porcentaje'
      }
      style={{ color: diff < 0 ? 'var(--red)' : diff > 0 ? 'var(--green)' : 'var(--muted)' }}
      onClick={() => (onPercent ?? toggle)(!relative)}
    >
      {diff < 0 ? '▼ ' : diff > 0 ? '▲ ' : ''}
      {result}
    </button>
  );
}
export function Graph({ rows, both = false, metric }) {
  const [index, select] = useState(null);
  if (rows.length < 2) return <p className="iv-empty">Faltan valoraciones para trazar este periodo.</p>;
  const keys = both ? ['value', 'paid'] : ['value'],
    values = rows.flatMap((r) => keys.map((k) => r[k]));
  if (metric) values.push(0);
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
        aria-label={both ? 'Valor y aportaciones' : metric || 'Cotización'}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => select(null)}
        onPointerCancel={() => select(null)}
      >
        {!both && (
          <path
            d={'M0 ' + y(metric ? 0 : rows[0].value) + 'h360'}
            stroke="var(--border)"
            strokeDasharray="2 4"
          />
        )}
        {keys.map((k) => (
          <g key={k} style={{ color: k === 'paid' ? 'var(--blue)' : both ? 'var(--green)' : 'var(--ink)' }}>
            <polyline
              fill="none"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth={k === 'paid' ? 2.2 : 2.6}
              strokeLinecap="round"
              strokeDasharray={k === 'paid' ? '0.5 5' : undefined}
              points={rows.map((r) => x(r) + ',' + y(r[k])).join(' ')}
            />
            <circle cx={x(selected)} cy={y(selected[k])} r="4" fill="currentColor" />
          </g>
        ))}
      </svg>
      <div className="iv-flex">
        <small>{dateText(selected.date)}</small>
        <b style={{ color: both ? 'var(--green)' : undefined }}>
          {metric === 'Rentabilidad' ? pct(selected.value) : euro(selected.value)}
        </b>
        {both && <b style={{ color: 'var(--blue)' }}>{euro(selected.paid)}</b>}
      </div>
    </div>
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
    <details
      className="card"
      onToggle={(event) => {
        if (event.currentTarget.open && configured) prepareGoogle().catch((e) => message(e.message));
      }}
    >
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
            Al conectar se sincroniza cada minuto mientras estás en Inversiones. La pestaña Compras · Finanzas
            se genera desde la app. Edita las compras solo en la app.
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
export function Investments({ ledger, commit, today, quotes }) {
  const raw = ledger.investments ?? empty();

  const p = revalue(raw, quotes),
    assets = p.assets,
    rows = combinedHistory(raw),
    first = rows.find((row) => row.paid > 0 || row.value > 0)?.date,
    last = rows.at(-1),
    total = balance(p),
    planned = assets.filter(inPlan),
    planTotal = sum(planned.map((a) => a.value)),
    plan = distribute(p),
    allocations = planned.map((a) => plan?.[assets.indexOf(a)] ?? 0);
  const startFor = (asset) =>
    asset.stock
      ? ((raw.purchases ?? []).find((x) => x.assetID === asset.id)?.date ?? first)
      : positionStart(asset, raw.purchases, first);
  const [second, page] = useState(new URLSearchParams(location.search).has('aportaciones')),
    [period, range] = useState('Máx'),
    [historyPeriod, setHistoryPeriod] = useState('Máx'),
    [percentage, setPercentage] = useState(true),
    [included, include] = useState(true),
    [stock, setStock] = useState(false),
    [edit, setEdit] = useState(null),
    [error, fail] = useState('');
  const dialog = useRef();
  const open = (kind, i) => {
    if (isPrivate() && kind !== 'detail') {
      if (!window.confirm('¿Mostrar los saldos para editar?')) return;
      togglePrivacy();
    }
    fail('');
    if (kind === 'asset' || kind === 'stock') {
      setStock(kind === 'stock' || !!assets[i]?.stock);
      include(kind !== 'stock' && (!assets[i] || inPlan(assets[i])));
      kind = 'asset';
    }
    setEdit({ kind, i, base: JSON.stringify(raw) });
    if (!dialog.current.open) dialog.current.showModal();
  };
  async function save(next, source, payment) {
    check(next);
    await commit((book) => {
      if (JSON.stringify(book.ledger.investments ?? empty()) !== JSON.stringify(raw))
        throw Error('La cartera cambió. Vuelve a abrir la edición.');
      if (source) transferPurchase(book.ledger, payment ?? next.purchases.at(-1), source);
      book.ledger.investments = next;
    });
  }
  const month = today.toString().slice(0, 7);
  const [problem, warn] = useState('');
  const priced = (a) => !lookup(a) || !a.units || (quotes[lookup(a)]?.rows && !quotes[lookup(a)]?.stale);
  const ready = assets.every(priced),
    planReady = planned.every(priced);
  const planPurchases = (raw.purchases ?? []).filter(
    (entry) => !entry.independent && planned.some((a) => a.id === entry.assetID),
  );
  async function patch(i, fields) {
    try {
      const next = structuredClone(raw);
      Object.assign(next.assets[i], fields);
      await save(next);
      warn('');
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    if (!plan || edit || !planReady || !planned.length) return;
    const next = raw.assets.map((a, i) => accrue(a, month, plan[i]));
    if (next.some((a, i) => a !== raw.assets[i]))
      save({ ...raw, assets: next }).catch((e) => warn(e.message));
  }, [month, planReady, raw, edit, plan?.join(',')]);
  useEffect(() => {
    if (!edit) return;
    const view = window.visualViewport;
    const adjust = () => {
      if (!view || !dialog.current) return;
      dialog.current.style.setProperty('--visible', view.height + 'px');
      dialog.current.style.bottom = Math.max(0, window.innerHeight - view.height - view.offsetTop) + 'px';
    };
    adjust();
    view?.addEventListener('resize', adjust);
    view?.addEventListener('scroll', adjust);
    return () => {
      view?.removeEventListener('resize', adjust);
      view?.removeEventListener('scroll', adjust);
    };
  }, [edit]);
  async function submit(e) {
    e.preventDefault();
    try {
      if (edit.base !== JSON.stringify(raw))
        throw Error('Cierra y vuelve a abrir para ver los últimos cambios.');
      const data = new FormData(e.target),
        get = (k) => String(data.get(k) ?? '').trim(),
        n = (k) => amount(get(k));
      const next = structuredClone(raw);
      let source, payment;
      if (['buy', 'sale', 'dividend'].includes(edit.kind)) {
        next.assets.forEach((v, i) => (v.value = assets[i].value));
        source = data.has('move') ? get('source') : '';
        payment = trade(
          next,
          next.assets[edit.i],
          edit.kind,
          get('date'),
          Number(get('quantity')),
          n('cash'),
          quotes,
          last ? 0 : n('priorPaid'),
        );
      } else if (edit.kind === 'batch') {
        startBatch(
          next,
          assets.map((a) => (inPlan(a) ? n('amount' + planned.indexOf(a)) : 0)),
          get('date'),
        );
        next.transferSource = data.has('move') ? get('source') : '';
      } else if (edit.kind === 'order') {
        const target = next.assets[edit.i];
        source = data.has('move') ? get('source') : '';
        next.transferSource = source;
        next.assets.forEach((v, i) => (v.value = assets[i].value));
        settle(
          next,
          target.id,
          get('date'),
          Number(get('quantity')),
          n('spent'),
          data.has('useReserve'),
          last ? 0 : n('priorPaid'),
          quotes,
        );
      } else if (edit.kind === 'plan') {
        next.budget = n('budget');
        next.assets.filter(inPlan).forEach((a, i) => (a.target = n('t' + i)));
        if (!distribute(next)) throw Error('Los objetivos deben sumar el 100 %.');
      } else if (edit.kind === 'record') {
        const date = get('date');
        if (last && date < last.date) throw Error('La fecha debe ser igual o posterior al último registro.');
        next.assets.forEach((a, i) => (a.value = n('v' + i)));
        if (next.history.at(-1)?.date === date) next.history.pop();
        next.history.push({ date, value: balance(next), paid: n('paid') });
      } else {
        const a = {
          ...next.assets[edit.i],
          whole: data.has('whole') || (!assets[edit.i] && whole({ code: get('code'), name: get('name') })),
          id: assets[edit.i]?.id ?? crypto.randomUUID(),
          name: get('name'),
          code: get('code').toUpperCase(),
          symbol: get('symbol').toUpperCase(),
          units: stock && assets[edit.i] ? assets[edit.i].units : get('units') ? Number(get('units')) : 0,
          value: stock && assets[edit.i] ? assets[edit.i].value : n('value'),
          inPlan: included,
          stock,
          target: included ? n('target') : 0,
          cost: stock && assets[edit.i] ? assets[edit.i].cost : get('cost') ? n('cost') : null,
          reserve: stock ? 0 : n('reserve'),
          unitPrice: !stock && get('unit') ? n('unit') : 0,
        };
        if (
          stock &&
          !assets[edit.i] &&
          a.units &&
          last &&
          !data.has('already') &&
          get('date') < next.history.at(-1)?.date
        )
          throw Error(
            'La fecha precede al último registro. Si el histórico ya incluye la compra, marca la casilla correspondiente.',
          );
        if (stock && (!a.code || next.assets.some((v) => v.id !== a.id && v.code?.toUpperCase() === a.code)))
          throw Error('Indica un ticker o ISIN que no esté ya en la cartera.');
        if (stock && a.units && a.cost == null) throw Error('Indica el coste total de las acciones.');
        if (stock && a.units && !a.value) a.value = a.cost;
        if (
          stock &&
          assets[edit.i] &&
          a.code !== assets[edit.i].code &&
          (a.units || next.purchases?.some((p) => p.assetID === a.id))
        )
          throw Error('Con operaciones registradas solo puedes cambiar el símbolo alternativo.');
        if (stock && !a.units && (a.value || a.cost)) throw Error('Indica cuántas acciones tienes.');
        if (!a.whole || !included || stock) a.autoReserve = false;
        if (a.pending && !included) throw Error('Resuelve primero la orden pendiente.');
        if (whole(a) && !Number.isInteger(a.units)) throw Error('Este activo solo admite unidades enteras.');
        if (
          a.pending &&
          (a.units !== (next.assets[edit.i].units || 0) ||
            a.code !== (next.assets[edit.i].code || lookup(next.assets[edit.i])))
        )
          throw Error('Resuelve primero la orden pendiente.');
        next.assets[edit.i] = a;
        if (stock && !assets[edit.i] && a.units && data.has('already') && !last)
          throw Error('No hay histórico previo. Registra la compra inicial.');
        if (stock && !assets[edit.i] && a.units && !data.has('already')) {
          const qty = a.units,
            cost = a.cost;
          a.units = 0;
          a.cost = 0;
          a.value = 0;
          next.assets.forEach((v, i) => {
            if (assets[i]) v.value = assets[i].value;
          });
          source = data.has('move') ? get('source') : '';
          payment = trade(next, a, 'buy', get('date'), qty, cost, quotes, last ? 0 : n('priorPaid'));
          a.value = n('value') || cost;
          if (next.history.at(-1)?.date === get('date')) next.history.at(-1).value = balance(next);
        }
      }
      await save(next, source, payment);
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
  const end = today.toString();
  const entire = coversInception(period, first, end);
  const boundary = periodBoundary(period, end);
  const carried = !entire && boundary >= openingDay;
  const recorded = carried
    ? plotted.filter((row) => row.date >= boundary)
    : entire
      ? plotted.filter((row) => first && row.date >= first)
      : period === '1D'
        ? windowRows(plotted, period)
        : series(plotted, period, end);
  const simulated =
    !carried && !entire && (recorded.length < 2 || (period === '1D' && live && recorded.at(-1)?.date !== end))
      ? estimateSeries(
          assets.filter((a) => a.units || a.value),
          quotes,
          period,
        ).filter((row) => !first || row.date >= first)
      : [];
  const chartRows = simulated.length >= 2 ? simulated : withPayouts(recorded, raw.payouts, entire);
  const result = carried
    ? ready && recorded.at(-1)?.date === end
      ? carriedReturn(chartRows, boundary, raw)
      : null
    : entire && (!last || (different && !live))
      ? null
      : periodResult(chartRows, entire ? 'Máx' : period, chartRows.at(-1)?.value);
  const percent = isPrivate() || percentage;
  const metric = percent ? 'Rentabilidad' : 'Beneficio acumulado';
  const curve = performanceCurve(chartRows, result, { entire, carried, percent });
  const historical = series(plotted, historyPeriod, end);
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
      {problem && <p role="alert">{problem}</p>}
      {assets.some((a) => quotes[lookup(a)]?.stale || quotes[lookup(a)]?.error) && (
        <small>Algunos precios no se han actualizado. Se conserva el último valor disponible.</small>
      )}
      {!assets.length && (
        <div className="card">
          <h2>Tu primera inversión</h2>
          <p>Importa tu hoja original o empieza con un activo.</p>
          <button className="primary" onClick={() => open('asset', 0)}>
            Añadir activo
          </button>
          <button onClick={() => open('stock', 0)}>Añadir acción</button>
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
                {result ? (
                  <Gain {...result} label="la cartera" percent={percentage} onPercent={setPercentage} />
                ) : (
                  <small>Sin datos</small>
                )}
              </div>
              <small>
                {!result
                  ? 'Faltan datos del periodo'
                  : carried
                    ? 'Sobre el cierre del ' + dateText(boundary) + ' y las aportaciones posteriores'
                    : entire
                      ? 'Sobre lo aportado desde el ' + dateText(first)
                      : simulated.length >= 2
                        ? period + ' · Posiciones actuales'
                        : 'Desde el ' + dateText(chartRows[0].date) + ' · Dietz modificado'}
              </small>
            </div>
            <Period period={period} change={range} />
            <Graph key={period + metric} rows={curve} metric={metric} />
            {simulated.length >= 2 && (
              <small>
                Simulación con las unidades actuales durante todo el periodo. El histórico registrado se
                conserva aparte.
              </small>
            )}
            {[false, true].map((shares) => (
              <div key={String(shares)}>
                <div className="iv-flex">
                  {(shares || assets.some((a) => !a.stock)) && <h2>{shares ? 'Acciones' : 'Inversiones'}</h2>}
                  {shares && (
                    <button className="link" onClick={() => open('stock', assets.length)}>
                      + Añadir acción
                    </button>
                  )}
                </div>
                {assets.map(
                  (a, i) =>
                    !!a.stock === shares && (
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
                          end={end}
                          portfolio={raw}
                          period={period}
                        />
                      </div>
                    ),
                )}
              </div>
            ))}
            <button onClick={() => open('record')}>Registrar valoración</button>
            <div>
              <h2>Evolución histórica</h2>
              <div className="iv-key">
                <span>Cartera</span> <span>Aportaciones</span>
              </div>
              <Period history period={historyPeriod} change={setHistoryPeriod} />
              <Graph key={historyPeriod} rows={historical} both />
              <Daily daily={raw.daily} />
            </div>
          </>
        ) : (
          <>
            {!planned.length ? (
              <p className="iv-empty">No tienes activos en el plan mensual.</p>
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
                {planTotal > 0 && (
                  <div
                    className="iv-ring"
                    style={{
                      background:
                        'conic-gradient(' +
                        planned
                          .map(
                            (a, i) =>
                              colors[i % colors.length] +
                              ' ' +
                              (sum(planned.slice(0, i).map((a) => a.value)) * 100) / planTotal +
                              '% ' +
                              (sum(planned.slice(0, i + 1).map((a) => a.value)) * 100) / planTotal +
                              '%',
                          )
                          .join(',') +
                        ')',
                    }}
                  >
                    <div>
                      <small>Distribución</small>
                      <b>{euro(planTotal)}</b>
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
                  {planned.map((a, i) => (
                    <button className="iv-grid" key={a.id} onClick={() => open('asset', assets.indexOf(a))}>
                      <span style={{ borderColor: colors[i % colors.length] }}>{a.name}</span>
                      <span>{isPrivate() ? mask : planTotal ? pct((a.value * 100) / planTotal) : '—'}</span>
                      <span>{isPrivate() ? mask : pct(a.target / 100)}</span>
                      <b>{plan ? euro(allocations[i]) : '—'}</b>
                    </button>
                  ))}
                </div>
                <section className="card">
                  <h2>Compras</h2>
                  {planned.some((a) => a.pending) ? (
                    <>
                      <small>Confirma cada compra cuando el bróker te indique las participaciones.</small>
                      {planned.map(
                        (a, i) =>
                          a.pending && (
                            <div className="iv-flex" key={a.id}>
                              <div>
                                {a.name}
                                <small style={{ display: 'block' }}>
                                  Pendiente · {euro(a.pending.amount)}
                                </small>
                              </div>
                              <button onClick={() => open('order', assets.indexOf(a))}>
                                Confirmar compra
                              </button>
                            </div>
                          ),
                      )}
                    </>
                  ) : (
                    <>
                      <small>Una orden para todos los activos. Revisa los importes antes de anotarla.</small>
                      <button className="primary" onClick={() => open('batch')}>
                        Anotar orden
                      </button>
                    </>
                  )}
                </section>
              </>
            )}
            {!isPrivate() && !!planPurchases.length && (
              <details className="card">
                <summary>Compras confirmadas ({planPurchases.length})</summary>
                {[...planPurchases].reverse().map((entry, i) => (
                  <div key={i}>
                    <b>
                      {assets.find((a) => a.id === entry.assetID)?.name ?? 'Activo'} · {euro(entry.spent)}
                    </b>
                    <p>
                      <small>
                        {dateText(entry.date)} ·{' '}
                        {entry.quantity.toLocaleString('es-ES', { maximumFractionDigits: 12 })} uds. ·{' '}
                        {(entry.spent / 100 / entry.quantity).toLocaleString('es-ES', {
                          maximumFractionDigits: 8,
                        })}{' '}
                        €/ud.
                      </small>
                    </p>
                  </div>
                ))}
              </details>
            )}
            {assets.map(
              (a, i) =>
                inPlan(a) &&
                !a.stock &&
                (whole(a) || a.reserve > 0) && (
                  <Reserve
                    key={a.id}
                    asset={a}
                    month={month}
                    amount={plan?.[i]}
                    quotes={quotes}
                    change={(autoReserve) => patch(i, { autoReserve })}
                    edit={() => open('asset', i)}
                  />
                ),
            )}
          </>
        ))}
      {!isPrivate() && !!assets.length && <Positions portfolio={raw} save={save} />}
      {!!assets.length && <SheetLink p={raw} save={save} />}
      <dialog
        ref={dialog}
        aria-label="Inversiones"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        onClose={() => {
          setEdit(null);
          fail('');
        }}
      >
        {edit?.kind === 'detail' && a && (
          <QuoteDetail
            asset={a}
            quote={quotes[lookup(a)]}
            end={end}
            start={startFor(a)}
            portfolio={raw}
            transaction={(kind) => open(kind, edit.i)}
            initial={period}
            close={() => dialog.current.close()}
            edit={() => open('asset', edit.i)}
          />
        )}
        {edit && edit.kind !== 'detail' && (
          <form key={edit.kind} onSubmit={submit}>
            <div className="sheet-header">
              <h2>
                {
                  {
                    buy: 'Registrar compra',
                    sale: 'Registrar venta',
                    dividend: 'Registrar dividendo',
                    batch: 'Anotar orden',
                    order: 'Confirmar compra',
                    plan: 'Plan mensual',
                    record: 'Actualizar cartera',
                    asset: stock
                      ? a
                        ? 'Editar acción'
                        : 'Nueva acción'
                      : a
                        ? 'Editar activo'
                        : 'Nuevo activo',
                  }[edit.kind]
                }
              </h2>
              <button
                type="button"
                className="icon"
                aria-label="Cerrar"
                onClick={() => dialog.current.close()}
              >
                <X />
              </button>
            </div>
            <div className="sheet-body">
              {['buy', 'sale', 'dividend'].includes(edit.kind) ? (
                <>
                  <b>{a.name}</b>
                  <label>
                    Fecha de ejecución
                    <input type="date" name="date" max={end} defaultValue={end} required />
                  </label>
                  {edit.kind !== 'dividend' && (
                    <label>
                      Acciones
                      <input
                        type="number"
                        step={whole(a) ? 1 : 'any'}
                        inputMode="decimal"
                        min="0"
                        name="quantity"
                        required
                      />
                    </label>
                  )}
                  {input(
                    'cash',
                    edit.kind === 'buy' ? 'Total pagado con comisiones (€)' : 'Importe neto recibido (€)',
                    null,
                  )}
                  {!last && input('priorPaid', 'Aportado antes de esta operación (€)', 0)}
                  <Funding ledger={ledger} incoming={edit.kind !== 'buy'} />
                </>
              ) : edit.kind === 'batch' ? (
                <>
                  <label>
                    Fecha de la orden
                    <input
                      type="date"
                      name="date"
                      required
                      max={today.toString()}
                      defaultValue={today.toString()}
                    />
                  </label>
                  <small>
                    Deja a cero los activos que no compras. Solo se registra la orden, sin enviar nada al
                    bróker.
                  </small>
                  <BatchAmounts assets={planned} plan={allocations} quotes={quotes} />
                  <Funding ledger={ledger} />
                </>
              ) : edit.kind === 'order' ? (
                <>
                  <OrderFields asset={a} today={today.toString()} last={last} input={input} />
                  <Funding ledger={ledger} />
                  {a.pending && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (confirm('¿Quitar la orden sin cambiar la posición?')) {
                          await patch(edit.i, { pending: null });
                          dialog.current.close();
                        }
                      }}
                    >
                      Descartar orden
                    </button>
                  )}
                </>
              ) : edit.kind === 'plan' ? (
                <PlanFields assets={planned} budget={p.budget} input={input} />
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
                    last?.paid ??
                      (assets.every((a) => a.cost != null) ? sum(assets.map((a) => a.cost)) : null),
                  )}
                  <ValuationFields assets={assets} input={input} />
                </>
              ) : (
                <>
                  {!a && (
                    <div className="iv-period">
                      {[false, true].map((v) => (
                        <button
                          type="button"
                          key={String(v)}
                          aria-pressed={stock === v}
                          onClick={() => {
                            setStock(v);
                            include(!v);
                          }}
                        >
                          {v ? 'Acción' : 'Otro activo'}
                        </button>
                      ))}
                    </div>
                  )}
                  <label>
                    Nombre
                    <input name="name" maxLength="70" required defaultValue={a?.name} />
                  </label>
                  <label>
                    {stock ? 'Ticker o ISIN' : 'ISIN o símbolo (opcional)'}
                    <input
                      name="code"
                      required={stock}
                      placeholder={stock ? 'Ej. AAPL' : ''}
                      maxLength="22"
                      defaultValue={a?.code || (a ? lookup(a) : '')}
                    />
                  </label>
                  <label>
                    Símbolo de mercado alternativo (opcional)
                    <input name="symbol" maxLength="22" placeholder="Ej. VWCE.DE" defaultValue={a?.symbol} />
                  </label>
                  {stock && a ? (
                    <small>Registra compras y ventas desde el detalle de la acción.</small>
                  ) : (
                    <>
                      <label>
                        {stock ? 'Número de acciones' : 'Participaciones o unidades (opcional)'}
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
                        {stock
                          ? 'Comprueba el símbolo en el detalle. Las cotizaciones en USD se convierten a EUR. Deja las unidades vacías para registrar compras más adelante.'
                          : 'Con unidades y cotización en euros, el valor se estima automáticamente.'}
                      </small>
                      {input('value', 'Valor actual (€)', a?.value ?? 0)}
                      {input(
                        'cost',
                        stock ? 'Coste total de compra (€)' : 'Coste de compra acumulado (€), opcional',
                        a?.cost,
                        true,
                      )}

                      {stock && <InitialStock ledger={ledger} end={end} last={last} input={input} />}
                    </>
                  )}
                  <label className="iv-check">
                    <input
                      name="included"
                      type="checkbox"
                      checked={included}
                      onChange={(e) => include(e.target.checked)}
                    />{' '}
                    Incluir en el plan de aportaciones
                  </label>
                  {included && input('target', 'Objetivo (%)', a?.target ?? (planned.length ? 0 : 10000))}
                  <label className="iv-check">
                    <input name="whole" type="checkbox" defaultChecked={a ? whole(a) : false} />
                    Solo unidades enteras
                  </label>
                  {!stock && (
                    <>
                      {input('reserve', 'Reserva sin invertir (€)', a?.reserve ?? 0)}
                      {input('unit', 'Precio por unidad completa (€), opcional', a?.unitPrice || null, true)}
                    </>
                  )}
                </>
              )}
            </div>
            <footer>
              {error && <p role="alert">{error}</p>}
              <button type="button" onClick={() => dialog.current.close()}>
                Cancelar
              </button>
              <button className="primary">
                {{ order: 'Confirmar', batch: 'Anotar orden', record: 'Guardar valoración' }[edit.kind] ||
                  'Guardar'}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </section>
  );
}

function InitialStock({ ledger, end, last, input }) {
  const [already, set] = useState(false);
  return (
    <>
      <label className="iv-check">
        <input type="checkbox" name="already" checked={already} onChange={(e) => set(e.target.checked)} />
        Compra ya incluida en el histórico de aportaciones
      </label>
      {!already && (
        <>
          <label>
            Fecha de compra
            <input type="date" name="date" max={end} defaultValue={end} required />
          </label>
          {!last && input('priorPaid', 'Aportado anteriormente (€)', 0)}
          <Funding ledger={ledger} />
        </>
      )}
    </>
  );
}
function Funding({ ledger, incoming = false }) {
  const banks = ledger.accounts.filter((a) => a.type === 'bank' && !a.isArchived);
  const saved = ledger.investments?.transferSource;
  const [move, setMove] = useState(!incoming && !!saved);
  return (
    <>
      <label className="iv-check">
        <input type="checkbox" name="move" checked={move} onChange={(e) => setMove(e.target.checked)} />
        {incoming ? 'Abonar en mi cuenta al confirmar' : 'Descontar de mi cuenta al confirmar'}
      </label>
      {move && (
        <label>
          {incoming ? 'Cuenta de destino' : 'Cuenta de origen'}
          <select
            name="source"
            required
            defaultValue={banks.some((a) => a.id === saved) ? saved : banks.length === 1 ? banks[0].id : ''}
          >
            <option value="">Selecciona una cuenta</option>
            {banks.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <small>
        {move
          ? banks.length
            ? 'Se registrará una transferencia interna, sin gasto mensual. No se envía dinero al banco.'
            : 'Añade una cuenta bancaria en Cuentas o desmarca la opción.'
          : 'Solo se actualizará la inversión. Tu saldo bancario no cambiará.'}
      </small>
    </>
  );
}

function BatchAmounts({ assets, plan, quotes }) {
  const [values, setValues] = useState(() =>
    assets.map((a, i) => String(proposedOrder(a, plan?.[i], quotes) / 100)),
  );
  return (
    <div className="iv-inputs">
      {assets.map((a, i) => (
        <label key={a.id}>
          {a.name} (€)
          <input
            type="number"
            step=".01"
            inputMode="decimal"
            min="0"
            required
            name={'amount' + i}
            value={values[i]}
            onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </label>
      ))}
      <div className="iv-flex">
        <b>Total solicitado</b>
        <b>{euro(sum(values.map((v) => Math.round(Number(v) * 100))))}</b>
      </div>
    </div>
  );
}
