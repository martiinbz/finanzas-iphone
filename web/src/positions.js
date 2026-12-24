// Each line identifies the existing asset explicitly. Never infer identity from row order.
export function updatePositions(portfolio, text) {
  const clean = (value) =>
    String(value || '')
      .trim()
      .toUpperCase();
  const next = structuredClone(portfolio);
  const seen = new Set();
  const changes = [];
  const lines = text.split(/\r?\n/).filter((s) => s.trim());
  if (!lines.length) throw Error('Pega al menos una posición.');
  for (const [i, line] of lines.entries()) {
    const [identifier, quantity, previous, title, ...extra] = line.split(';').map((s) => s.trim());
    const code = clean(identifier);
    const units = Number(quantity?.replace(',', '.'));
    if (
      !/^[A-Z0-9][A-Z0-9.-]{0,21}$/.test(code) ||
      !/^\d+([.,]\d+)?$/.test(quantity) ||
      !(units > 0 && units <= 1e12) ||
      extra.length ||
      title?.length > 70 ||
      seen.has(code)
    )
      throw Error('Revisa la línea ' + (i + 1) + ' y los códigos repetidos.');
    const matches = next.assets.filter(
      (a) => clean(a.code) === code || (previous && clean(a.name) === clean(previous)),
    );
    if (matches.length !== 1 || changes.some((c) => c.id === matches[0]?.id))
      throw Error(
        'No hay una coincidencia única para ' +
          code +
          '. Revisa el nombre actual en la línea ' +
          (i + 1) +
          '.',
      );
    const a = matches[0];
    if (a.pending) throw Error('Confirma o descarta la orden pendiente de ' + a.name + ' antes de importar.');
    const oldCode = clean(a.code);
    if (
      oldCode &&
      oldCode !== code &&
      !(['VWCE', 'EMIM'].includes(oldCode) && oldCode === clean(a.name.split(' ')[0]))
    )
      throw Error(a.name + ' ya tiene otro código. Revísalo en Editar activo.');
    if (clean(previous) === 'COSTE') {
      if (oldCode !== code || a.units !== units || !/^\d+([.,]\d{1,2})?$/.test(title ?? ''))
        throw Error('Revisa el código, unidades y coste total de ' + code + '.');
      const cost = Math.round(Number(title.replace(',', '.')) * 100);
      if (!(cost > 0 && cost <= 1e12) || (a.cost != null && a.cost !== cost))
        throw Error('Revisa el coste de ' + code + ' en Editar activo.');
      changes.push({ id: a.id, previous: a.name, name: a.name, code, units, cost });
      a.cost = cost;
      seen.add(code);
      continue;
    }
    const name = title || a.name;
    changes.push({ id: a.id, previous: a.name, name, code, units });
    if (oldCode !== code) a.symbol = '';
    Object.assign(a, { name, code, units });
    seen.add(code);
  }
  return { next, changes };
}
