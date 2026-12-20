// Geburtstage: Rechenhilfen (nächster Termin, Alter, runde Geburtstage) für Woche, Monat, „Mein Tag“ und den Bereich.
// Sammlung „geburtstage“: {name, tag, monat (1–12), jahr (leer = unbekannt), gruppe, ideen, notiz, push, besorgt}
// besorgt = Jahr, für das das Geschenk schon besorgt ist (z. B. "2027"). push: '' | '0' (am Tag) | Tage vorher.
import { S } from './data.js';
import { MON, WD, dayDiff, ds, pd } from './util.js';

const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// Datum des Geburtstags in Jahr y. 29. Februar feiern wir in anderen Jahren am 28. Februar.
export function bdIn(b, y) {
  const m = +b.monat,
    d = +b.tag === 29 && m === 2 && !leap(y) ? 28 : +b.tag;
  return ds(new Date(y, m - 1, d));
}
export const bdOk = b => b && b.name && +b.tag >= 1 && +b.tag <= 31 && +b.monat >= 1 && +b.monat <= 12;
// Nächster Geburtstag ab Tag t (heute zählt mit)
export function bdNext(b, t) {
  const y = +t.slice(0, 4),
    d = bdIn(b, y);
  return d >= t ? d : bdIn(b, y + 1);
}
// Alter am Geburtstag d (leer, wenn das Geburtsjahr fehlt)
export const bdAge = (b, d) => (+b.jahr > 1800 ? +d.slice(0, 4) - +b.jahr : null);
export const bdRound = a => a != null && a > 0 && (a % 10 === 0 || a === 18 || a === 25 || a === 75);
export const bdOn = d => S.geburtstage.filter(b => bdOk(b) && bdIn(b, +d.slice(0, 4)) === d);
// Alle Geburtstage, sortiert nach dem nächsten Termin: [{b, d (Datum), n (Tage bis dahin), a (Alter)}]
export function bdUpcoming(t, days = 366) {
  return S.geburtstage
    .filter(bdOk)
    .map(b => {
      const d = bdNext(b, t);
      return { b, d, n: dayDiff(t, d), a: bdAge(b, d) };
    })
    .filter(x => x.n < days)
    .sort((x, y) => x.n - y.n || x.b.name.localeCompare(y.b.name, 'de'));
}
// „wird 80“ / „hat Geburtstag“
export const bdWird = (a, heute) => (a == null ? 'hat Geburtstag' : heute ? `wird heute ${a}` : `wird ${a}`);
export const bdWann = n => (n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`);
export const bdKurz = d => {
  const x = pd(d);
  return `${WD[x.getDay()]}, ${x.getDate()}. ${MON[x.getMonth()]}`;
};
// Kurzer Text für Kalender und Wochentafel: „Oma Gisela (80)“
export const bdLabel = (b, d) => {
  const a = bdAge(b, d);
  return b.name + (a != null ? ` (${a})` : '');
};
