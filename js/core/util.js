// Kleine Hilfsfunktionen ohne Abhängigkeiten: Datum, Formatierung, HTML-Schutz, lokaler Speicher.

export const $ = s => document.querySelector(s);
export const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export const pad = n => String(n).padStart(2, '0');
export const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pd = s => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addD = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const today = () => ds(new Date());
export const monday = d => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addD(x, -((x.getDay() + 6) % 7));
};
export const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MON = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];
export const fmt = s => {
  const d = pd(s);
  return `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
};
export const fmtL = s => {
  const d = pd(s);
  return `${WDL[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtK = s => {
  const d = pd(s);
  return `${d.getDate()}.${d.getMonth() + 1}.${String(d.getFullYear()).slice(2)}`;
};
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
export const endOf = o => (isDate(o.bis) && o.bis >= o.von ? o.bis : o.von);
export const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
export function isoWeek(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3);
  const y = t.getFullYear(),
    f = new Date(y, 0, 4);
  return { y, w: 1 + Math.round(((t - f) / 864e5 - 3 + ((f.getDay() + 6) % 7)) / 7) };
}
export const wkId = d => {
  const k = isoWeek(d);
  return `${k.y}-W${pad(k.w)}`;
};
export const col = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#8a94a3');
export const euro = n => (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const now = new Date();
export const ls = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k) || '';
    localStorage.setItem(k, v);
  } catch (_) {
    return '';
  }
};
