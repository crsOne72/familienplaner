// Bereich Essensplan: Mittagessen pro Woche (Sammlung essen, Dokument je Kalenderwoche) und Zutaten auf den Einkaufszettel.
import { S, get, put } from '../core/data.js';
import { actions } from '../core/events.js';
import { holOn } from '../core/kalender.js';
import { render } from '../core/nav.js';
import { ui } from '../core/ui.js';
import { $, WD, WDL, addD, ds, esc, fmtK, isoWeek, monday, today, wkId } from '../core/util.js';

export function vEssen() {
  const id = wkId(ui.wk),
    doc = get('essen', id),
    tg = (doc && doc.tage) || {},
    k = isoWeek(ui.wk),
    t = today();
  const dishes = [
    ...new Set(
      S.essen.flatMap(e => Object.values(e.tage || {}).map(x => ((x && x.gericht) || '').trim())).filter(Boolean)
    )
  ].sort();
  let rows = '';
  for (let i = 0; i < 7; i++) {
    const d = addD(ui.wk, i),
      g = tg[i] || {},
      h = holOn(ds(d));
    rows += `<div class="meal${ds(d) === t ? ' now' : ''}"><div class="md"><b>${WD[d.getDay()]}</b><span class="mut">${d.getDate()}.${d.getMonth() + 1}.</span>${h ? `<span class="hl" style="font-size:12px">${h}</span>` : ''}</div><input id="m-g-${i}" data-m="g" data-i="${i}" list="dishes" placeholder="Gericht" value="${esc(g.gericht)}" aria-label="Gericht am ${WDL[d.getDay()]}"><input class="z" id="m-z-${i}" data-m="z" data-i="${i}" placeholder="Zutaten, mit Komma getrennt" value="${esc(g.zutaten)}" aria-label="Zutaten am ${WDL[d.getDay()]}"></div>`;
  }
  return `<div class="bar"><button class="ib" data-act="wk" data-n="-7" aria-label="Vorige Woche">‹</button><h2 style="margin:0">KW ${k.w}</h2><button class="ib" data-act="wk" data-n="7" aria-label="Nächste Woche">›</button><span class="mut">${fmtK(ds(ui.wk))} – ${fmtK(ds(addD(ui.wk, 6)))}</span><button class="btn g s" data-act="wk" data-n="0">Diese Woche</button><span class="sp"></span><button class="btn" data-act="toShop">Zutaten auf den Einkaufszettel</button>${ui.shopMsg ? `<span class="tag" role="status">${esc(ui.shopMsg)}</span>` : ''}</div>
  <section class="card">${rows}</section><p class="mut">Eingaben werden gespeichert, sobald du das Feld verlässt. Früher gekochte Gerichte werden beim Tippen vorgeschlagen.</p><datalist id="dishes">${dishes.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
}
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
function toShop() {
  saveWeek();
  const id = wkId(ui.wk),
    doc = get('essen', id),
    tg = (doc && doc.tage) || {};
  const have = new Set(S.einkauf.filter(x => !x.erledigt).map(x => String(x.text).toLowerCase()));
  const items = [];
  Object.values(tg).forEach(x =>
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
  ui.shopMsg = items.length ? `${items.length} Zutaten hinzugefügt` : 'Nichts Neues hinzuzufügen';
  render();
  setTimeout(() => {
    ui.shopMsg = '';
    if (ui.tab === 'essen') render();
  }, 3000);
}

export function initEssen() {
  actions({
    wk: b => {
      const n = +b.dataset.n;
      ui.wk = n ? addD(ui.wk, n) : monday(new Date());
      render();
    },
    toShop: () => toShop()
  });
  // Eingaben im Essensplan werden beim Verlassen des Feldes gespeichert.
  $('#main').addEventListener('change', e => {
    if (e.target.dataset.m) saveWeek();
  });
}
