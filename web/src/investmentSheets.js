import { combinedHistory } from './daily.js';
import { amount, check } from './investments.js';
const tabs = ['Activos', 'Historial', 'Plan'];
const headers = [
  [
    'Activo',
    'Objetivo (0-100)',
    'Valor EUR',
    'Coste EUR',
    'ISIN o símbolo',
    'Reserva EUR',
    'Unidad EUR',
    'Símbolo alternativo',
    'Unidades',
    'ID',
  ],
  ['Fecha AAAA-MM-DD', 'Aportado EUR', 'Valor EUR'],
  ['Presupuesto EUR'],
];
export function tables(p) {
  return [
    [
      headers[0],
      ...p.assets.map((a) => [
        a.name,
        a.inPlan === false ? (a.stock ? 'Acción independiente' : 'Fuera del plan') : a.target / 100,
        a.value / 100,
        a.cost == null ? '' : a.cost / 100,
        a.code,
        a.reserve / 100,
        (a.unitPrice ?? 0) / 100,
        a.symbol || '',
        a.units || 0,
        a.id,
      ]),
    ],
    [headers[1], ...combinedHistory(p).map((r) => [r.date, r.paid / 100, r.value / 100])],
    [headers[2], [p.budget / 100]],
  ];
}
export function parseTables(data) {
  const rows = data.map(([head, ...rest], i) => {
    if (JSON.stringify(head) !== JSON.stringify(headers[i]))
      throw Error('No cambies los encabezados de la hoja.');
    return rest.filter((r) => r.some((v) => v !== '' && v != null));
  });
  const assets = rows[0].map(([name, target, value, cost, code, reserve, unitPrice, symbol, units, id]) => ({
    symbol: String(symbol || ''),
    units: Number(units || 0),
    name: String(name || '').trim(),
    ...(['Acción independiente', 'Fuera del plan'].includes(target)
      ? { inPlan: false, stock: target === 'Acción independiente', target: 0 }
      : { target: amount(target) }),
    value: amount(value),
    cost: cost == null || cost === '' ? null : amount(cost),
    code: String(code || ''),
    reserve: amount(reserve || 0),
    unitPrice: amount(unitPrice || 0),
    id: String(id || crypto.randomUUID()),
  }));
  const history = rows[1]
    .map(([date, paid, value]) => ({
      date: typeof date === 'number' ? new Date((date - 25569) * 86400000).toISOString().slice(0, 10) : date,
      paid: amount(paid),
      value: amount(value),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return check({ assets, history, budget: amount(rows[2][0]?.[0]) });
}
// Public OAuth client registered for this deployment only.
export const clientId =
  import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
  (globalThis.location?.origin === 'https://finanzas-martiinbz.vercel.app'
    ? '527182319670-fd84e8h0ult04hhfa76b4tdl1hs0m1jr.apps.googleusercontent.com'
    : '');
let loading;
export function prepareGoogle() {
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = 'https://accounts.google.com/gsi/client';
      el.onload = resolve;
      el.onerror = () => {
        loading = null;
        reject(Error('Google no está disponible.'));
      };
      document.head.append(el);
    });
  return loading;
}
export function authorize(publicId = clientId) {
  return prepareGoogle().then(
    () =>
      new Promise((resolve, reject) => {
        const fail = () => reject(Error('No se pudo autorizar Google Sheets.'));
        window.google.accounts.oauth2
          .initTokenClient({
            client_id: publicId,
            scope: 'https://www.googleapis.com/auth/drive.file',
            error_callback: fail,
            callback: (r) => (r.access_token ? resolve(r.access_token) : fail()),
          })
          .requestAccessToken();
      }),
  );
}
export async function fingerprint(data) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)))),
  ).join('.');
}
export async function synchronizeSheet(p, token) {
  async function api(path, body) {
    const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw Error('Google Sheets (' + res.status + '). Revisa el acceso y vuelve a conectar.');
    return res.json();
  }
  const local = tables(p),
    hash = await fingerprint(local),
    baseHash = await fingerprint(tables({ ...p, daily: [] }));
  const purchases = (p.purchases ?? []).map((x) => [
    x.date,
    x.name || p.assets.find((a) => a.id === x.assetID)?.name || x.assetID,
    x.code || '',
    x.spent / 100,
    x.quantity,
    x.spent / 100 / x.quantity,
    x.order.date,
    x.transferID ? 'Sí' : 'No',
    'Compra',
    x.independent ? 'Fuera del plan' : 'Plan',
  ]);
  for (const x of p.payouts ?? [])
    purchases.push([
      x.date,
      x.name,
      x.code || '',
      x.amount / 100,
      x.quantity || '',
      x.quantity ? x.amount / 100 / x.quantity : '',
      '',
      x.transferID ? 'Sí' : 'No',
      x.kind === 'sale' ? 'Venta' : 'Dividendo',
      x.independent ? 'Fuera del plan' : 'Plan',
    ]);
  purchases.sort((a, b) => a[0].localeCompare(b[0]));
  const purchaseHash = purchases.length ? await fingerprint(purchases) : undefined;
  let purchaseTab = p.sheet?.purchaseTab;
  let id = p.sheet?.id;
  if (!id) {
    const created = await api('', {
      properties: { title: 'Finanzas · Inversiones', locale: 'es_ES' },
      sheets: tabs.map((title, i) => ({
        properties: {
          sheetId: i,
          title,
          gridProperties: {
            frozenRowCount: 1,
            rowCount: Math.max(1000, local[i].length + 100),
            columnCount: 12,
          },
        },
      })),
    });
    id = created.spreadsheetId;
  } else {
    if (!/^[\w-]+$/.test(id)) throw Error('ID de hoja inválido.');
    const ranges = ['Activos!A:J', 'Historial!A:C', 'Plan!A:A'];
    const read = async () =>
      (
        await api(
          '/' +
            id +
            '/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' +
            ranges.map((r) => 'ranges=' + encodeURIComponent(r)).join('&'),
        )
      ).valueRanges.map((r) => r.values || []);
    const remote = await read(),
      remoteHash = await fingerprint(remote);
    if (remoteHash !== p.sheet.hash) {
      if (hash !== p.sheet.hash && hash !== remoteHash && baseHash !== (p.sheet.baseHash ?? p.sheet.hash))
        throw Error(
          'Ambas copias cambiaron. Revisa las diferencias antes de sincronizar. No se ha sobrescrito nada.',
        );
      const next = parseTables(remote);
      // Preserve source metadata. A changed row in Sheets is an explicit manual correction.
      const generated = new Map((p.daily ?? []).map((r) => [r.date, r]));
      const manual = new Map(p.history.map((r) => [r.date, r]));
      next.history = next.history.filter((r) => {
        const saved = manual.get(r.date);
        if (
          saved?.purchase &&
          (saved.value === r.value || generated.get(r.date)?.value === r.value) &&
          saved.paid === r.paid
        )
          r.purchase = true;
        const old = generated.get(r.date);
        return !old || manual.has(r.date) || old.value !== r.value || old.paid !== r.paid;
      });
      // A sheet edit must not erase app-only order state or reserve scheduling.
      for (const a of next.assets) {
        const previous = p.assets.find((old) => old.id === a.id);
        if (previous) {
          if (previous.inPlan === false && a.inPlan == null) a.inPlan = true;
          Object.assign(a, { ...previous, ...a });
        }
      }
      if (
        p.assets.some(
          (a) =>
            a.pending && !next.assets.some((n) => n.id === a.id && n.code === a.code && n.units === a.units),
        )
      )
        throw Error('Resuelve primero la orden pendiente en la app antes de cambiar sus unidades en Sheets.');
      return {
        ...p,
        ...next,
        sheet: { ...p.sheet, id, hash: remoteHash, baseHash: await fingerprint(tables(next)) },
      };
    }
    if (hash === remoteHash && purchaseHash === p.sheet.purchaseHash) return p;
  }
  // A single atomic batch expands the grid and only writes the managed columns.
  const metadata = await api('/' + id + '?fields=sheets(properties(sheetId,title,gridProperties(rowCount)))');
  const requests = [];
  const properties = metadata.sheets.map((s) => s.properties);
  if (purchases.length) {
    // Separate output-only tab. Never adopt an existing user sheet by title.
    let tab = properties.find((s) => s.sheetId === purchaseTab && s.title === 'Compras · Finanzas');
    if (!tab) {
      if (properties.some((s) => s.title === 'Compras · Finanzas'))
        throw Error('Ya existe una pestaña Compras · Finanzas. Renómbrala para conservarla.');
      purchaseTab = 1;
      while (properties.some((s) => s.sheetId === purchaseTab)) purchaseTab++;
      tab = {
        sheetId: purchaseTab,
        title: 'Compras · Finanzas',
        gridProperties: {
          rowCount: Math.max(1000, purchases.length + 20),
          columnCount: 10,
          frozenRowCount: 1,
        },
      };
      requests.push({ addSheet: { properties: tab } });
    }
    properties.push(tab);
    local.push([
      [
        'Ejecución',
        'Activo',
        'ISIN o símbolo',
        'Importe EUR',
        'Unidades',
        'Precio EUR',
        'Orden',
        'Transferencia',
        'Operación',
        'Plan',
      ],
      ...purchases,
    ]);
  }
  local.forEach((rows, i) => {
    const { sheetId, gridProperties } = properties.find((s) =>
      i === 3 ? s.sheetId === purchaseTab : s.title === tabs[i],
    );
    const size = Math.max(gridProperties.rowCount, rows.length + 10);
    if (size > gridProperties.rowCount)
      requests.push({
        appendDimension: { sheetId, dimension: 'ROWS', length: size - gridProperties.rowCount },
      });
    requests.push({
      updateCells: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: size,
          startColumnIndex: 0,
          endColumnIndex: rows[0].length,
        },
        fields: 'userEnteredValue',
        rows: rows.map((row) => ({
          values: row.map((v) => ({
            userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: v },
          })),
        })),
      },
    });
  });
  await api('/' + id + ':batchUpdate', { requests });
  return { ...p, sheet: { id, hash, baseHash, ...(purchases.length ? { purchaseTab, purchaseHash } : {}) } };
}
