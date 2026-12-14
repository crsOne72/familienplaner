// Familienmitglieder (familie/personen), Farben, Auswahlfelder und „Wer bin ich?“ (Erkennung über die Google-Adresse).
import { pushSync } from '../features/push.js';
import { app, get, put } from './data.js';
import { ferRow, workDays } from './kalender.js';
import { col, esc, ls, today } from './util.js';

export const SHARED = '#111111'; // gemeinsame Termine: schwarz
const DEFP = [
  { k: 'christian', name: 'Christian', col: '#2f6fdd' },
  { k: 'frau', name: 'Ehefrau', col: '#12a594', ferienfrei: true },
  { k: 'tochter', name: 'Tochter', col: '#8a5cf0' }
];
export const PAL = ['#2f6fdd', '#12a594', '#8a5cf0', '#d9480f', '#c2255c', '#5c7cfa'];
// Arbeitstage einer Person: ohne Schulferien, wenn sie dann ohnehin frei hat
export const ffrei = k => !!(pers().find(p => p.k === k) || {}).ferienfrei;
export const workDaysFor = (k, a, b) => workDays(a, b).filter(d => !(ffrei(k) && ferRow(d)));
// ferienfrei: Person hat in allen NRW-Schulferien frei (z. B. Lehrkraft). Für „frau“ vorbelegt, solange nichts anderes gespeichert ist.
export const pers = () => {
  const d = get('familie', 'personen'),
    l = d && Array.isArray(d.list) && d.list.length ? d.list : DEFP;
  return l.map(p => (p.ferienfrei === undefined && p.k === 'frau' ? { ...p, ferienfrei: true } : p));
};
export const pOf = k => pers().find(p => p.k === k);
export const pName = k => (pOf(k) || {}).name || '';
export const pCol = k => col((pOf(k) || {}).col);
export const chips = w =>
  (w || [])
    .map(k => {
      const p = pOf(k);
      return p ? `<span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span>` : '';
    })
    .join('');
export const evCol = e => ((e.wer || []).length > 1 ? SHARED : pCol((e.wer || [])[0]));
export const picks = (sel, name = 'wer') =>
  `<div class="pick">${pers()
    .map(
      p =>
        `<label class="pk" style="--c:${col(p.col)}"><input type="checkbox" name="${name}" value="${esc(p.k)}" ${sel.includes(p.k) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`
    )
    .join('')}</div>`;
export const persOpts = (v, none = 'Alle / niemand') =>
  (none ? `<option value="">${none}</option>` : '') +
  pers()
    .map(p => `<option value="${esc(p.k)}" ${v === p.k ? 'selected' : ''}>${esc(p.name)}</option>`)
    .join('');

// Jedes Google-Konto wird einmal einer Person zugeordnet. Die Zuordnung liegt in Firestore unter
// familie/konto-<uid> und gilt damit auf allen Geräten dieses Kontos. Ohne Anmeldung (nur lokal)
// merkt sich der Browser die Person. E-Mail-Adressen werden dafür nirgends gespeichert.
// Das Fenster erscheint einmal pro Tag und Gerät und nur, wenn für die Person heute etwas ansteht.
const ME_KEY = 'familienplaner-ich';
const kontoId = () =>
  app.store && app.store.mode === 'firebase' && app.store.user && app.store.user.uid
    ? 'konto-' + app.store.user.uid
    : null;
// Erkennung über die Login-Adresse: Unter „Familie“ steht bei jeder Person ihre Google-Adresse (nur in Firestore,
// nicht im Code). gmail.com und googlemail.com gelten als dieselbe Adresse, Punkte vor dem @ zählen bei Gmail nicht.
const normMail = m => {
  m = String(m || '')
    .trim()
    .toLowerCase()
    .replace(/@googlemail\.com$/, '@gmail.com');
  const [a, d] = m.split('@');
  return d === 'gmail.com' ? a.replace(/\./g, '') + '@' + d : m;
};
const mailsOf = p =>
  String((p && p.mail) || '')
    .split(/[\s,;]+/)
    .map(normMail)
    .filter(x => x.includes('@'));
export const userMail = () =>
  app.store && app.store.mode === 'firebase' && app.store.user && app.store.user.email
    ? normMail(app.store.user.email)
    : '';
export function me() {
  const u = userMail(),
    pm = u && pers().find(p => mailsOf(p).includes(u));
  if (pm) return pm.k;
  const id = kontoId(),
    d = id && get('familie', id),
    k = id ? d && d.person : ls(ME_KEY);
  return k && pOf(k) ? k : '';
}
// Mit Anmeldung: Die Adresse wird bei der gewählten Person eingetragen (und bei allen anderen entfernt).
export function setMe(k) {
  setTimeout(pushSync, 0);
  const raw = app.store && app.store.user && app.store.user.email,
    u = userMail();
  if (!u) {
    ls(ME_KEY, k);
    return;
  }
  const list = pers().map(p => {
    const own = String(p.mail || '')
      .split(/[\s,;]+/)
      .filter(x => x && normMail(x) !== u);
    if (p.k === k) own.push(raw);
    return { ...p, mail: own.join(', ') };
  });
  put('familie', { id: 'personen', list });
  // Zusätzlich eigenes Dokument pro Konto: Falls zwei gleichzeitig wählen und sich die Personenliste gegenseitig überschreibt, bleibt die Zuordnung erhalten.
  const id = kontoId();
  if (id) put('familie', { id, person: k, seit: today() });
}
// Relevant: der Person zugeordnet, oder niemandem zugeordnet (gilt dann für alle).
export const forMe = (w, k) => {
  w = (Array.isArray(w) ? w : [w]).filter(Boolean);
  return !w.length || w.includes(k);
};
