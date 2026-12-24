import { inPlan } from './investments.js';
import { instant } from './core.js';
import { unitPrice, whole } from './portfolio.js';

export function proposedOrder(a, plan, quotes) {
  if (!inPlan(a)) return 0;
  if (!whole(a)) return plan || 0;
  const price = unitPrice(a, quotes);
  const funds = a.autoReserve ? a.reserve : a.reserve + (plan || 0);
  return price ? Math.floor(funds / price) * price : 0;
}

export function startBatch(p, amounts, date) {
  if (p.assets.some((a) => a.pending)) throw Error('Resuelve primero la orden pendiente.');
  if (!amounts.some((x, i) => x > 0 && inPlan(p.assets[i]))) throw Error('Indica al menos un importe.');
  const batch = crypto.randomUUID();
  p.assets.forEach((a, i) => {
    if (inPlan(a) && amounts[i] > 0) a.pending = { amount: amounts[i], date, batch };
  });
}

// Mutate the same draft as the purchase. The live portfolio replaces the destination balance.
export function transferPurchase(ledger, purchase, source) {
  if (!source) return;
  if (purchase.transferID) throw Error('Compra ya transferida.');
  const active = ledger.accounts.filter((a) => !a.isArchived);
  if (!active.some((a) => a.type === 'bank' && a.id === source))
    throw Error('Selecciona una cuenta bancaria activa.');
  const accounts = active.filter((a) => a.type === 'investment');
  let target = accounts.find((a) => a.id === ledger.portfolioAccountID) ?? accounts[0];
  const date = instant(purchase.date, ledger);
  if (!target) {
    target = {
      id: crypto.randomUUID(),
      name: 'Inversiones',
      type: 'investment',
      initialBalance: 0,
      openingDate: date,
      isArchived: false,
    };
    ledger.accounts.push(target);
    ledger.portfolioAccountID = target.id;
  }
  purchase.transferID = crypto.randomUUID();
  const payout = purchase.kind === 'sale' || purchase.kind === 'dividend';
  ledger.entries.push({
    id: purchase.transferID,
    kind: 'transfer',
    date,
    amount: payout ? purchase.amount : purchase.spent,
    accountID: payout ? target.id : source,
    destinationAccountID: payout ? source : target.id,
    concept:
      (purchase.kind === 'sale' ? 'Venta' : purchase.kind === 'dividend' ? 'Dividendo' : 'Compra') +
      ' · ' +
      purchase.name,
    note: '',
  });
}
