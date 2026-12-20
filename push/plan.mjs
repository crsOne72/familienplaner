// Welche Push-Nachrichten sind gerade fällig? Reine Rechenlogik ohne Netz, damit sie sich testen lässt.
// Alle Uhrzeiten im Planer sind deutsche Ortszeit (Europe/Berlin), der Auftrag auf GitHub läuft in UTC.

const TZ = 'Europe/Berlin';
// Wie lange darf eine Nachricht nachträglich noch verschickt werden? GitHub startet zeitgesteuerte
// Aufträge manchmal verspätet oder lässt einen Lauf aus. Was älter ist, wird still übersprungen.
export const NACHHOLEN_MS = 3 * 60 * 60 * 1000;

const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isTime = s => /^\d{1,2}:\d{2}$/.test(s || '');

// "2026-12-09 21:08:00" in deutscher Ortszeit
const berlinStr = t => new Date(t).toLocaleString('sv-SE', { timeZone: TZ });
export const berlinDay = t => berlinStr(t).slice(0, 10);

// Ortszeit (Datum + Uhrzeit in Berlin) -> Zeitpunkt in Millisekunden
export function berlin(date, time = '00:00') {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = t => { const s = berlinStr(t); return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16)) - Math.floor(t / 60000) * 60000; };
  let t = guess - off(guess);
  const o2 = off(t); if (guess - o2 !== t) t = guess - o2;
  return t;
}
const addDays = (date, n) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

// Findet der Termin an diesem Tag statt? (wie occ() in js/app.js, aber nur der Starttag mehrtägiger Termine)
export function beginntAm(e, d) {
  if (!isDate(e.datum) || d < e.datum) return false;
  const w = e.wdh || 'keine';
  if (w === 'keine') return d === e.datum;
  const a = new Date(e.datum + 'T00:00Z'), b = new Date(d + 'T00:00Z');
  if (w === 'woche') return a.getUTCDay() === b.getUTCDay();
  if (w === 'monat') return a.getUTCDate() === b.getUTCDate();
  if (w === 'jahr') return a.getUTCDate() === b.getUTCDate() && a.getUTCMonth() === b.getUTCMonth();
  return false;
}

const wer = w => (Array.isArray(w) ? w : [w]).filter(Boolean);
const vorherText = p => ({ '0': '', '15': 'in 15 Minuten', '30': 'in 30 Minuten', '60': 'in einer Stunde', '120': 'in zwei Stunden' }[p] ?? '');

// Liefert die fälligen Nachrichten: { key, personen[], titel, text, ziel }
// personen leer = an alle Geräte der Familie.
export function faellig({ termine = [], erinnerungen = [], geburtstage = [] }, now = Date.now()) {
  const out = [];
  const heute = berlinDay(now);
  const tage = [addDays(heute, -1), heute, addDays(heute, 1)];

  for (const e of termine) {
    const p = e.push == null ? '' : String(e.push);
    if (!p || !e.titel) continue;
    const ganz = e.ganz || !isTime(e.zeit);
    for (const d of tage) {
      if (!beginntAm(e, d)) continue;
      const beginn = ganz ? berlin(d, '08:00') : berlin(d, e.zeit);
      // Ganztägig: jede Angabe außer „am Vortag“ heißt um 8 Uhr am Tag selbst.
      const senden = p === 'vortag' ? berlin(addDays(d, -1), '18:00') : ganz ? beginn : beginn - (Number(p) || 0) * 60000;
      // Zu spät: Termin hat schon begonnen (ganztägig: Tag vorbei) oder Sendezeit zu lange her
      // Etwas Spielraum nach Beginn, weil der Auftrag nur alle 15 Minuten (und oft verspätet) läuft.
      const schluss = ganz ? berlin(addDays(d, 1), '00:00') : beginn + 30 * 60000;
      if (senden > now || now - senden > NACHHOLEN_MS || now >= schluss) continue;
      const wann = p === 'vortag' ? (ganz ? 'Morgen' : `Morgen um ${e.zeit}`) : ganz ? 'Heute' : (vorherText(p) && now < beginn - 5 * 60000 ? `Heute um ${e.zeit} (${vorherText(p)})` : now < beginn + 60000 ? `Jetzt, ${e.zeit}` : `Heute um ${e.zeit}`);
      out.push({
        key: `t_${e.id}_${d}_${p}`,
        personen: wer(e.wer),
        titel: e.titel,
        text: [wann, e.ort].filter(Boolean).join(' · '),
        ziel: '#monat'
      });
    }
  }

  for (const r of erinnerungen) {
    if (r.erledigt || !isDate(r.faellig) || !r.text) continue;
    const zeit = isTime(r.zeit) ? r.zeit : '08:00';
    const senden = berlin(r.faellig, zeit);
    if (senden > now || now - senden > NACHHOLEN_MS) continue;
    out.push({
      key: `r_${r.id}_${r.faellig}_${zeit}`,
      personen: wer(r.wer),
      titel: 'Erinnerung',
      text: r.text,
      ziel: '#erinnerungen'
    });
  }

  // Geburtstage: an alle, um 8 Uhr am Tag und (wenn gewählt) einige Tage vorher
  const acht = berlin(heute, '08:00');
  if (acht <= now && now - acht <= NACHHOLEN_MS)
    for (const b of geburtstage) {
      const p = b.push == null ? '' : String(b.push);
      if (p === '' || !b.name || !(+b.tag >= 1) || !(+b.monat >= 1)) continue;
      for (const vorher of [...new Set([0, Number(p) || 0])]) {
        const d = addDays(heute, vorher);
        if (gebIn(b, +d.slice(0, 4)) !== d) continue;
        const alter = +b.jahr > 1800 ? +d.slice(0, 4) - +b.jahr : null;
        const besorgt = String(b.besorgt || '') === d.slice(0, 4);
        out.push({
          key: `g_${b.id}_${d}_${vorher}`,
          personen: [],
          titel: vorher ? 'Geburtstag ' + (vorher === 1 ? 'morgen' : `in ${vorher} Tagen`) : 'Heute ist Geburtstag',
          text: vorher
            ? `${b.name}${alter != null ? ` wird ${alter}` : ' hat Geburtstag'} (${kurz(d)})${besorgt ? '' : b.ideen ? ' · Geschenkidee: ' + b.ideen : ' · Geschenk schon besorgt?'}`
            : `${b.name}${alter != null ? ` wird heute ${alter}` : ' hat heute Geburtstag'}. Gratulieren nicht vergessen!`,
          ziel: '#geburtstage'
        });
      }
    }
  return out;
}

// Geburtstag im Jahr y als Datum (29. Februar in anderen Jahren am 28.), wie js/core/geburtstage.js
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function gebIn(b, y) {
  const m = +b.monat, t = +b.tag === 29 && m === 2 && !leap(y) ? 28 : +b.tag;
  return `${y}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
}
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const kurz = d => { const x = new Date(d + 'T12:00Z'); return `${WT[x.getUTCDay()]}, ${x.getUTCDate()}.${x.getUTCMonth() + 1}.`; };
