// Daten im Speicher der Seite (S) und Schreiben über store.js (lokal oder Firebase).
// S[sammlung] ist immer der aktuelle Stand; put/del ändern ihn sofort und speichern im Hintergrund.
import { COLS } from '../store.js';
import { $, uid } from './util.js';

export const app = { store: null, state: 'lade' }; // Speicher-Schnittstelle und Ladezustand ('lade', 'ok', 'login', 'denied', 'error')
export const S = Object.fromEntries(COLS.map(c => [c, []]));
export function status(t) {
  $('#st').textContent = t;
}
export function fail(e) {
  console.error(e);
  status('Konnte nicht speichern – bitte Verbindung prüfen.');
}
export function setLocal(c, id, b) {
  const a = S[c],
    i = a.findIndex(x => x.id === id);
  if (i >= 0) a[i] = { ...b, id };
  else a.push({ ...b, id });
}
export async function put(c, o, quiet) {
  const id = o.id || uid();
  const b = JSON.parse(JSON.stringify(o));
  delete b.id;
  setLocal(c, id, b);
  if (!app.store) return id;
  try {
    await app.store.put(c, id, b, quiet);
  } catch (e) {
    fail(e);
  }
  return id;
}
export async function del(c, id) {
  S[c] = S[c].filter(x => x.id !== id);
  if (!app.store) return;
  try {
    await app.store.del(c, id);
  } catch (e) {
    fail(e);
  }
}
export const get = (c, id) => S[c].find(x => x.id === id);
/* verzögertes Speichern beim Tippen (Reisen) */
export const pend = {};
export function saveSoon(c, o) {
  setLocal(c, o.id, o);
  const k = c + '/' + o.id;
  clearTimeout(pend[k]);
  pend[k] = setTimeout(async () => {
    const cur = get(c, o.id);
    delete pend[k];
    if (cur) await put(c, cur, true);
  }, 500);
}

// ferienfrei: Person hat in allen NRW-Schulferien frei (z. B. Lehrkraft). Für „frau“ vorbelegt, solange nichts anderes gespeichert ist.
export const loaded = new Set();
