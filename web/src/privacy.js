import { euro as currency, signed as delta, number as decimal } from './core.js';

const key = 'finanzas-hide-balances';
export const mask = '••••';
export const hiddenMoney = mask + ' €';
function read() {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}
let hidden = read();
const listeners = new Set();
export const isPrivate = () => hidden;
function update(value) {
  hidden = value;
  listeners.forEach(fn => fn());
}
export function togglePrivacy() {
  update(!hidden);
  try { localStorage.setItem(key, hidden ? '1' : '0'); } catch { /* Session only */ }
}
export function subscribePrivacy(fn) {
  listeners.add(fn);
  const onStorage = event => { if (event.key === key || event.key === null) update(read()); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}
// Apply only at display time. Exports, storage and calculations keep their original values.
export const euro = value => hidden ? hiddenMoney : currency(value);
export const signed = value => hidden ? hiddenMoney : delta(value);
export const number = value => hidden ? mask : decimal(value);
