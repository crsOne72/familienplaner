// Schulferien und Feiertage NRW, Arbeitstage.
// Neue Ferien (ab Sommer 2028) unten in FERIEN nachtragen, Quelle: Ferienordnung des Schulministeriums NRW.

// Quelle: Ferienordnung NRW, Schulministerium NRW (letzter Ferientag jeweils eingeschlossen)
import { addD, ds, isDate, pd } from './util.js';

export const FERIEN = [
  ['Weihnachtsferien', '2025-12-22', '2026-01-06'],
  ['Osterferien', '2026-03-30', '2026-04-11'],
  ['Pfingstferien', '2026-05-26', '2026-05-26'],
  ['Sommerferien', '2026-07-20', '2026-09-01'],
  ['Herbstferien', '2026-10-17', '2026-10-31'],
  ['Weihnachtsferien', '2026-12-23', '2027-01-06'],
  ['Osterferien', '2027-03-22', '2027-04-03'],
  ['Pfingstferien', '2027-05-18', '2027-05-18'],
  ['Sommerferien', '2027-07-19', '2027-08-31'],
  ['Herbstferien', '2027-10-23', '2027-11-06'],
  ['Weihnachtsferien', '2027-12-24', '2028-01-08'],
  ['Osterferien', '2028-04-10', '2028-04-22']
];
export const ferRow = d => FERIEN.find(f => d >= f[1] && d <= f[2]);
export const ferOn = d => {
  const f = ferRow(d);
  return f ? f[0] : '';
};
function easter(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const HC = {};
export function hols(y) {
  if (HC[y]) return HC[y];
  const E = easter(y),
    o = {},
    a = (d, n) => {
      o[ds(d)] = n;
    };
  a(new Date(y, 0, 1), 'Neujahr');
  a(addD(E, -2), 'Karfreitag');
  a(addD(E, 1), 'Ostermontag');
  a(new Date(y, 4, 1), 'Tag der Arbeit');
  a(addD(E, 39), 'Christi Himmelfahrt');
  a(addD(E, 50), 'Pfingstmontag');
  a(addD(E, 60), 'Fronleichnam');
  a(new Date(y, 9, 3), 'Tag der Deutschen Einheit');
  a(new Date(y, 10, 1), 'Allerheiligen');
  a(new Date(y, 11, 25), '1. Weihnachtstag');
  a(new Date(y, 11, 26), '2. Weihnachtstag');
  return (HC[y] = Object.fromEntries(Object.entries(o).sort()));
}
export const holOn = d => hols(+d.slice(0, 4))[d] || '';
const isWork = d => {
  const w = pd(d).getDay();
  return w > 0 && w < 6 && !holOn(d);
};
// Arbeitstage einer Person: ohne Schulferien, wenn sie dann ohnehin frei hat
export function workDays(a, b) {
  if (!isDate(a)) return [];
  b = isDate(b) && b >= a ? b : a;
  const out = [];
  let x = pd(a);
  for (let i = 0; i < 400 && ds(x) <= b; i++, x = addD(x, 1)) {
    const s = ds(x);
    if (isWork(s)) out.push(s);
  }
  return out;
}

export const nextFer = t => FERIEN.find(f => f[2] >= t);
