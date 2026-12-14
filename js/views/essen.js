// Bereich Essensplan: Mittagessen pro Woche (Sammlung essen, Dokument je Kalenderwoche) und Zutaten auf den Einkaufszettel.
import { S, get, put } from '../core/data.js';
import { fld, g, inp, modal } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { holOn } from '../core/kalender.js';
import { render } from '../core/nav.js';
import { ui } from '../core/ui.js';
import { $, WD, WDL, addD, ds, esc, fmtK, fmtL, isoWeek, monday, pd, today, wkId } from '../core/util.js';

export function vEssen() {
  const id = wkId(ui.wk),
    doc = get('essen', id),
    tg = (doc && doc.tage) || {},
    k = isoWeek(ui.wk),
    t = today();
  let rows = '';
  for (let i = 0; i < 7; i++) {
    const d = addD(ui.wk, i),
      g = tg[i] || {},
      h = holOn(ds(d));
    rows += `<div class="meal${ds(d) === t ? ' now' : ''}"><div class="md"><b>${WD[d.getDay()]}</b><span class="mut">${d.getDate()}.${d.getMonth() + 1}.</span>${h ? `<span class="hl" style="font-size:12px">${h}</span>` : ''}</div><input id="m-g-${i}" data-m="g" data-i="${i}" list="dishes" placeholder="Gericht" value="${esc(g.gericht)}" aria-label="Gericht am ${WDL[d.getDay()]}"><input class="z" id="m-z-${i}" data-m="z" data-i="${i}" placeholder="Zutaten, mit Komma getrennt" value="${esc(g.zutaten)}" aria-label="Zutaten am ${WDL[d.getDay()]}"></div>`;
  }
  return `<div class="bar"><button class="ib" data-act="wk" data-n="-7" aria-label="Vorige Woche">‹</button><h2 style="margin:0">KW ${k.w}</h2><button class="ib" data-act="wk" data-n="7" aria-label="Nächste Woche">›</button><span class="mut">${fmtK(ds(ui.wk))} – ${fmtK(ds(addD(ui.wk, 6)))}</span><button class="btn g s" data-act="wk" data-n="0">Diese Woche</button><span class="sp"></span><button class="btn g" data-act="essCopy">Letzte Woche übernehmen</button><button class="btn" data-act="toShop">Zutaten auf den Einkaufszettel</button>${ui.shopMsg ? `<span class="tag" role="status">${esc(ui.shopMsg)}</span>` : ''}</div>
  <section class="card">${rows}</section><p class="mut">Eingaben werden gespeichert, sobald du das Feld verlässt. Früher gekochte Gerichte werden beim Tippen vorgeschlagen.</p><datalist id="dishes">${dishes()
    .map(x => `<option value="${esc(x)}">`)
    .join('')}</datalist>`;
}
// Felder der Essensplan-Seite speichern (nur wenn sie gerade zu sehen ist)
function saveWeek() {
  const id = wkId(ui.wk),
    old = get('essen', id),
    tage = {};
  for (let i = 0; i < 7; i++) {
    const gg = $('#m-g-' + i),
      zz = $('#m-z-' + i);
    if (!gg) return;
    const gv = gg.value.trim(),
      zv = zz.value.trim();
    if (gv || zv) tage[i] = { gericht: gv, zutaten: zv };
  }
  if (old && JSON.stringify(old.tage || {}) === JSON.stringify(tage)) return;
  put('essen', { id, woche: id, tage }, true);
}
// Mittagessen an einem Tag (JJJJ-MM-TT): { gericht, zutaten }
export const mealOf = d => {
  const x = pd(d),
    doc = get('essen', wkId(x));
  return (doc && doc.tage && doc.tage[(x.getDay() + 6) % 7]) || {};
};
const dishes = () =>
  [
    ...new Set(
      S.essen.flatMap(e => Object.values(e.tage || {}).map(x => ((x && x.gericht) || '').trim())).filter(Boolean)
    )
  ].sort();
// Ein Tag im Essensplan ändern, die anderen Tage der Woche bleiben.
function setMeal(d, gericht, zutaten) {
  const x = pd(d),
    id = wkId(x),
    old = get('essen', id),
    tage = { ...((old && old.tage) || {}) },
    i = (x.getDay() + 6) % 7;
  if (gericht || zutaten) tage[i] = { gericht, zutaten };
  else delete tage[i];
  put('essen', { id, woche: id, tage }, true);
}
// Dialog: Mittagessen für einen Tag (aus der Wochentafel)
export function mealForm(d) {
  const m = mealOf(d);
  modal(
    'Mittagessen · ' + fmtL(d),
    fld('Gericht', inp('gericht', m.gericht, 'list="dishes-dlg" placeholder="z. B. Linsensuppe"')) +
      fld('Zutaten (mit Komma getrennt)', inp('zutaten', m.zutaten, 'placeholder="z. B. Linsen, Möhren, Lauch"')) +
      `<datalist id="dishes-dlg">${dishes()
        .map(x => `<option value="${esc(x)}">`)
        .join('')}</datalist>`,
    fd => setMeal(d, g(fd, 'gericht'), g(fd, 'zutaten')),
    m.gericht || m.zutaten ? () => setMeal(d, '', '') : null,
    'Leeren'
  );
}
// „Letzte Woche übernehmen“: leere Tage dieser Woche mit den Gerichten der Vorwoche füllen.
function copyLastWeek() {
  saveWeek();
  const id = wkId(ui.wk),
    prev = get('essen', wkId(addD(ui.wk, -7))),
    old = get('essen', id),
    tage = { ...((old && old.tage) || {}) };
  let n = 0;
  Object.entries((prev && prev.tage) || {}).forEach(([i, x]) => {
    if (x && (x.gericht || x.zutaten) && !(tage[i] && (tage[i].gericht || tage[i].zutaten))) {
      tage[i] = { gericht: x.gericht || '', zutaten: x.zutaten || '' };
      n++;
    }
  });
  if (n) put('essen', { id, woche: id, tage }, true);
  flashShop(n ? `${n} Gerichte aus der Vorwoche übernommen` : 'Nichts zu übernehmen');
}
function flashShop(msg) {
  ui.shopMsg = msg;
  render();
  setTimeout(() => {
    ui.shopMsg = '';
    if (ui.tab === 'essen' || ui.tab === 'woche') render();
  }, 3000);
}
// Zutaten auf den Einkaufszettel: ganze Woche (ohne Tag) oder ein Tag
function toShop(day) {
  saveWeek();
  const id = wkId(day ? pd(day) : ui.wk),
    doc = get('essen', id),
    tg = (doc && doc.tage) || {},
    src = day ? [mealOf(day)] : Object.values(tg);
  const have = new Set(S.einkauf.filter(x => !x.erledigt).map(x => String(x.text).toLowerCase()));
  const items = [];
  src.forEach(x =>
    String((x && x.zutaten) || '')
      .split(/[,;\n]/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => {
        if (!have.has(s.toLowerCase())) {
          have.add(s.toLowerCase());
          items.push(s);
        }
      })
  );
  items.forEach((s, i) => put('einkauf', { text: s, erledigt: false, ts: Date.now() + i }, true));
  flashShop(items.length ? `${items.length} Zutaten auf dem Einkaufszettel` : 'Steht schon alles auf dem Zettel');
}

export function initEssen() {
  actions({
    // Woche wechseln (Essensplan und Wochentafel); der gewählte Tag wandert mit.
    wk: b => {
      const n = +b.dataset.n;
      ui.wk = n ? addD(ui.wk, n) : monday(new Date());
      ui.sel = n ? ds(addD(pd(ui.sel), n)) : today();
      render();
    },
    toShop: () => toShop(),
    dayShop: b => toShop(b.dataset.d),
    meal: b => mealForm(b.dataset.d),
    essCopy: () => copyLastWeek()
  });
  // Eingaben im Essensplan werden beim Verlassen des Feldes gespeichert.
  $('#main').addEventListener('change', e => {
    if (e.target.dataset.m) saveWeek();
  });
}
