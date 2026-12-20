// Termine, Reisen und Urlaub beim Arbeitgeber an einem Tag finden und als Listeneintrag zeigen; Dialog „Termin“.
import { pushOk } from '../features/push.js';
import { S, del, get, put } from './data.js';
import { fld, g, inp, modal } from './dialog.js';
import { actions } from './events.js';
import { bdLabel, bdOn } from './geburtstage.js';
import { ferOn, holOn } from './kalender.js';
import { chips, evCol, pCol, pName, pers, picks, workDaysFor } from './personen.js';
import { ui } from './ui.js';
import { col, endOf, esc, fmtK, isDate, pd } from './util.js';

export const TRIPCOL = ['#0b6e7f', '#e2542f', '#2f7d4f', '#7a4fd1', '#c2871a', '#c2367a'];
export function occ(e, d) {
  if (!isDate(e.datum) || d < e.datum) return false;
  const w = e.wdh || 'keine';
  if (w === 'keine') return d <= (isDate(e.bis) && e.bis >= e.datum ? e.bis : e.datum);
  const a = pd(e.datum),
    b = pd(d);
  if (w === 'woche') return a.getDay() === b.getDay();
  if (w === 'monat') return a.getDate() === b.getDate();
  if (w === 'jahr') return a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
  return false;
}
export const tkey = e => (e.ganz || !e.zeit ? '' : e.zeit);
export const fOK = w => ui.flt === 'alle' || (w || []).includes(ui.flt);
export const evOn = (d, all) =>
  S.termine.filter(e => occ(e, d) && (all || fOK(e.wer))).sort((a, b) => tkey(a).localeCompare(tkey(b)));
export const tripOn = (d, all) =>
  S.urlaub.filter(u => isDate(u.von) && d >= u.von && d <= endOf(u) && (all || fOK(u.teilnehmer)));
export const auOn = (d, all) =>
  S.arbeitsurlaub.filter(
    a => isDate(a.von) && a.status !== 'abgelehnt' && d >= a.von && d <= endOf(a) && (all || fOK([a.wer]))
  );
export const tripCol = u => col(u.farbe || TRIPCOL[0]);
export const stLab = s => `<span class="st st-${esc(s || 'geplant')}">${esc(s || 'geplant')}</span>`;
export const evHtml = e =>
  `<button type="button" class="item ev" data-act="ev" data-id="${esc(e.id)}" style="--c:${evCol(e)}"><span class="time">${e.ganz || !e.zeit ? 'ganzt.' : esc(e.zeit)}</span><span class="b"><span class="t">${esc(e.titel)} ${(e.wer || []).length > 1 ? '<span class="tag">gemeinsam</span>' : ''}</span><span class="mut">${e.ende && !e.ganz ? 'bis ' + esc(e.ende) + ' · ' : ''}${e.ort ? esc(e.ort) + ' · ' : ''}${
    e.wdh && e.wdh !== 'keine' ? { woche: 'wöchentlich', monat: 'monatlich', jahr: 'jährlich' }[e.wdh] + ' · ' : ''
  }</span>${chips(e.wer)}</span></button>`;
export const tripHtml = u =>
  `<button type="button" class="item ev" data-act="tripGo" data-id="${esc(u.id)}" style="--c:${tripCol(u)}"><span class="time">Reise</span><span class="b"><span class="t">${esc(u.titel || u.ziel || 'Reise')}</span><span class="mut">${fmtK(u.von)} – ${fmtK(endOf(u))}${u.ziel && u.titel ? ' · ' + esc(u.ziel) : ''}</span> ${chips(u.teilnehmer)}</span></button>`;
export const auHtml = a =>
  `<button type="button" class="item ev${a.status === 'genehmigt' ? '' : ' dash'}" data-act="au" data-id="${esc(a.id)}" style="--c:${pCol(a.wer)}"><span class="time">Urlaub</span><span class="b"><span class="t">${esc(pName(a.wer) || '?')} hat Urlaub ${stLab(a.status)}</span><span class="mut">${fmtK(a.von)} – ${fmtK(endOf(a))} · ${workDaysFor(a.wer, a.von, a.bis).length} Arbeitstage</span></span></button>`;
export const dayInfo = d => {
  const h = holOn(d),
    f = ferOn(d),
    fr = f ? pers().filter(p => p.ferienfrei) : [],
    bd = bdOn(d);
  return (
    (h ? `<div class="hl">Feiertag: ${h}</div>` : '') +
    (bd.length
      ? `<div class="bdl"><span>Geburtstag</span>${bd.map(b => `<button type="button" data-act="bd" data-id="${esc(b.id)}">${esc(bdLabel(b, d))}</button>`).join('')}</div>`
      : '') +
    (f
      ? `<div class="fl">${f} NRW${fr.length ? ` · ${fr.map(p => esc(p.name)).join(', ')} ${fr.length > 1 ? 'haben' : 'hat'} frei` : ''}</div>`
      : '')
  );
};

// Push vor einem Termin: Minuten vorher, 'vortag' = am Vortag um 18 Uhr. Ganztägig: um 8 Uhr am Tag (außer „am Vortag“).
const PUSHV = [
  ['', 'keine'],
  ['0', 'zum Beginn'],
  ['15', '15 Minuten vorher'],
  ['30', '30 Minuten vorher'],
  ['60', '1 Stunde vorher'],
  ['120', '2 Stunden vorher'],
  ['vortag', 'am Vortag um 18 Uhr']
];
// wer: vorgewählte Personen (z. B. aus einer Zeile der Wochentafel), sonst nach Personenfilter
export function evForm(e, d, wer) {
  const n = !e;
  e = e || {
    datum: d || ui.sel,
    wer: wer || (ui.flt === 'alle' ? pers().map(p => p.k) : [ui.flt]),
    wdh: 'keine',
    push: '60'
  };
  modal(
    n ? 'Neuer Termin' : 'Termin bearbeiten',
    fld('Was?', inp('titel', e.titel, 'required placeholder="z. B. Zahnarzt"')) +
      `<div class="two">${fld('Datum', inp('datum', e.datum, 'type="date" required'))}${fld('bis (mehrtägig)', inp('bis', e.bis, 'type="date"'))}</div>
  <label class="cb"><input type="checkbox" name="ganz" ${e.ganz ? 'checked' : ''}> ganztägig</label><div class="two">${fld('Beginn', inp('zeit', e.zeit, 'type="time"'))}${fld('Ende', inp('ende', e.ende, 'type="time"'))}</div>
  <div class="fld"><span>Wer? (mehrere = gemeinsamer Termin)</span>${picks(e.wer || [])}</div>${fld('Ort', inp('ort', e.ort))}
  ${fld(
    'Wiederholen',
    `<select name="wdh">${[
      ['keine', 'nie'],
      ['woche', 'jede Woche'],
      ['monat', 'jeden Monat'],
      ['jahr', 'jedes Jahr (z. B. Geburtstag)']
    ]
      .map(([k, l]) => `<option value="${k}" ${e.wdh === k ? 'selected' : ''}>${l}</option>`)
      .join('')}</select>`
  )}${pushOk() ? fld('Push-Erinnerung aufs Handy (ganztägig: um 8 Uhr)', `<select name="push">${PUSHV.map(([k, l]) => `<option value="${k}" ${String(e.push ?? '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`) : ''}${fld('Notiz', `<textarea name="notiz" style="min-height:70px">${esc(e.notiz)}</textarea>`)}`,
    fd => {
      const o = {
        id: e.id,
        titel: g(fd, 'titel'),
        datum: g(fd, 'datum'),
        bis: g(fd, 'bis'),
        ganz: fd.has('ganz'),
        zeit: g(fd, 'zeit'),
        ende: g(fd, 'ende'),
        wer: fd.getAll('wer'),
        ort: g(fd, 'ort'),
        wdh: g(fd, 'wdh') || 'keine',
        notiz: g(fd, 'notiz'),
        push: fd.has('push') ? g(fd, 'push') : (e.push ?? '')
      };
      if (!o.titel || !isDate(o.datum)) return false;
      if (o.bis && o.bis < o.datum) o.bis = '';
      put('termine', o);
      ui.sel = o.datum;
    },
    n ? null : () => del('termine', e.id)
  );
}

export function initTermine() {
  actions({
    // data-w: 'alle' = gemeinsamer Termin, sonst Personen-Kürzel
    newEv: b => {
      const w = b.dataset.w;
      evForm(null, b.dataset.d, w ? (w === 'alle' ? pers().map(p => p.k) : [w]) : null);
    },
    ev: (b, id) => evForm(get('termine', id))
  });
}
