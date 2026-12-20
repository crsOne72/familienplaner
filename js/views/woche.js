// Bereich Woche (Startseite): die Wochentafel.
// Computer: Tafel mit Spalten Mo–So und Zeilen Mittagessen, Gemeinsam und je Person; rechts Einkauf,
// Erinnerungen der Woche, nächste Reise und angeheftete Notizen.
// Handy: Tagesleiste oben, darunter ein Tag (Mittagessen und je Person eine Spur) oder die ganze Woche als Liste.
// Beide Fassungen stehen im HTML, das CSS zeigt je nach Breite eine davon (Umschaltpunkt 900 px).
import { S, get } from '../core/data.js';
import { actions } from '../core/events.js';
import { bdKurz, bdLabel, bdOn, bdUpcoming } from '../core/geburtstage.js';
import { ferOn, holOn, nextFer } from '../core/kalender.js';
import { go, render } from '../core/nav.js';
import { SHARED, pCol, pers } from '../core/personen.js';
import { dayInfo, occ, tkey, tripCol } from '../core/termine.js';
import { ui } from '../core/ui.js';
import {
  MON,
  WD,
  WDL,
  addD,
  col,
  dayDiff,
  ds,
  endOf,
  esc,
  fmtK,
  isDate,
  isoWeek,
  monday,
  pd,
  today
} from '../core/util.js';
import { backupNote } from '../features/familie.js';
import { ukCol, ukDay, ukName } from '../features/unterkuenfte.js';
import { mealOf } from './essen.js';
import { byF, notesSorted, remHtml } from './merkzettel.js';

const days = () => [...Array(7)].map((_, i) => ds(addD(ui.wk, i)));
// Personen in der Tafel: alle oder nur die gefilterte
const rowsPers = () => pers().filter(p => ui.flt === 'alle' || p.k === ui.flt);
const joint = w => (w || []).length !== 1; // mehrere oder niemand zugeordnet = gemeinsam / für alle
const visible = w => ui.flt === 'alle' || !(w || []).length || (w || []).includes(ui.flt);

// Alles, was an einem Tag in einer Zeile steht. k = 'alle' (Gemeinsam) oder Personen-Kürzel.
// Ergebnis: [{ act, id, t (Zeit/Art), x (Text), c (Farbe), cls }]
function itemsFor(d, k) {
  const out = [];
  const ev = S.termine
    .filter(e => occ(e, d) && visible(e.wer) && (k === 'alle' ? joint(e.wer) : !joint(e.wer) && e.wer[0] === k))
    .sort((a, b) => tkey(a).localeCompare(tkey(b)));
  S.urlaub
    .filter(u => isDate(u.von) && d >= u.von && d <= endOf(u) && visible(u.teilnehmer))
    .filter(u => (k === 'alle' ? joint(u.teilnehmer) : !joint(u.teilnehmer) && u.teilnehmer[0] === k))
    .forEach(u =>
      out.push({ act: 'tripGo', id: u.id, t: 'Reise', x: u.titel || u.ziel || 'Reise', c: tripCol(u), cls: 'trip' })
    );
  if (k === 'alle')
    ukDay(d, ui.flt === 'alle')
      .filter(([, w]) => w !== 'da')
      .forEach(([x, w]) =>
        out.push({
          act: 'ukGo',
          id: x.id,
          t: w === 'ein' ? 'Check-in' : 'Check-out',
          x: ukName(x),
          c: ukCol(x),
          cls: 'trip'
        })
      );
  else
    S.arbeitsurlaub
      .filter(a => a.wer === k && isDate(a.von) && a.status !== 'abgelehnt' && d >= a.von && d <= endOf(a))
      .forEach(a =>
        out.push({
          act: 'au',
          id: a.id,
          t: 'Urlaub',
          x: a.status || 'geplant',
          c: pCol(k),
          cls: a.status === 'genehmigt' ? 'au' : 'au dash'
        })
      );
  ev.forEach(e =>
    out.push({
      act: 'ev',
      id: e.id,
      t: e.ganz || !e.zeit ? '' : e.zeit,
      x: e.titel,
      c: k === 'alle' ? SHARED : pCol(k),
      cls: k === 'alle' ? 'joint' : ''
    })
  );
  return out;
}
// Geburtstage stehen in der Zeile „Gemeinsam“ ganz oben
const bdItems = d =>
  bdOn(d).map(b => ({ act: 'bd', id: b.id, t: 'Geburtstag', x: bdLabel(b, d), c: 'var(--orange)', cls: 'bday' }));
const itemBtn = i =>
  `<button type="button" class="wi ${i.cls}" data-act="${i.act}" data-id="${esc(i.id)}" style="--c:${i.c}">${i.t ? `<b>${esc(i.t)}</b>` : ''}<span>${esc(i.x)}</span></button>`;
const dayLabel = d => {
  const h = holOn(d),
    f = ferOn(d);
  return d === today() ? 'heute' : h || (f ? 'Ferien' : '');
};

// ---------- Computer: Tafel ----------
function board() {
  const ds7 = days(),
    t = today();
  const cls = d => [d === t ? 'now' : '', ferOn(d) ? 'fer' : '', holOn(d) ? 'hol' : ''].join(' ');
  let h = '<span class="wt-h0"></span>';
  ds7.forEach(d => {
    const x = pd(d);
    h += `<div class="wt-hd ${cls(d)}"><b>${WD[x.getDay()]} ${x.getDate()}.</b><span>${esc(dayLabel(d))}</span></div>`;
  });
  // Mittagessen
  h += `<div class="wt-rn"><i style="--c:var(--orange)"></i>Mittagessen</div>`;
  ds7.forEach(d => {
    const m = mealOf(d);
    h += `<div class="wt-c ${cls(d)}">${m.gericht ? `<button type="button" class="wi meal" data-act="meal" data-d="${d}"><span>${esc(m.gericht)}</span></button>` : `<button type="button" class="wt-add" data-act="meal" data-d="${d}" aria-label="Mittagessen am ${WDL[pd(d).getDay()]} eintragen">+</button>`}</div>`;
  });
  // Gemeinsam und je Person
  [['alle', 'Gemeinsam', SHARED], ...rowsPers().map(p => [p.k, p.name, col(p.col)])].forEach(([k, name, c]) => {
    h += `<div class="wt-rn"><i style="--c:${c}"></i>${esc(name)}</div>`;
    ds7.forEach(d => {
      const it = [...(k === 'alle' ? bdItems(d) : []), ...itemsFor(d, k)];
      h += `<div class="wt-c ${cls(d)}">${it.map(itemBtn).join('')}<button type="button" class="wt-add${it.length ? ' more' : ''}" data-act="newEv" data-d="${d}" data-w="${esc(k)}" aria-label="Termin ${k === 'alle' ? 'für alle' : 'für ' + esc(name)} am ${WDL[pd(d).getDay()]} eintragen">+</button></div>`;
    });
  });
  return `<div class="wt-scroll"><div class="wt">${h}</div></div>
  <div class="acts wt-acts"><button class="btn" data-act="toShop">Zutaten der Woche auf den Zettel</button><a class="btn g" href="#essen">Essensplan bearbeiten</a>${ui.shopMsg ? `<span class="tag" role="status">${esc(ui.shopMsg)}</span>` : ''}<span class="mut">Leere Felder antippen, um etwas einzutragen.</span></div>`;
}

// ---------- Handy: Tagesleiste, Tag oder Liste ----------
function strip() {
  const t = today();
  return `<div class="strip" role="group" aria-label="Tag wählen">${days()
    .map(d => {
      const x = pd(d),
        dots = [
          ...(mealOf(d).gericht ? ['var(--orange)'] : []),
          ...S.termine.filter(e => occ(e, d) && visible(e.wer)).map(e => (joint(e.wer) ? SHARED : pCol(e.wer[0])))
        ].slice(0, 4);
      return `<button type="button" class="sd${d === t ? ' now' : ''}${ferOn(d) ? ' fer' : ''}${holOn(d) ? ' hol' : ''}" data-act="wkDay" data-d="${d}" aria-pressed="${d === ui.sel}" aria-label="${WDL[x.getDay()]}, ${x.getDate()}. ${MON[x.getMonth()]}"><span>${WD[x.getDay()]}</span><b>${x.getDate()}</b><span class="sdots">${bdOn(d).length ? '<i class="bdd"></i>' : ''}${dots.map(c => `<i style="--c:${c}"></i>`).join('')}</span></button>`;
    })
    .join('')}</div>`;
}
function dayView(d) {
  const m = mealOf(d),
    x = pd(d);
  const lanes = [['alle', 'Gemeinsam', SHARED], ...rowsPers().map(p => [p.k, p.name, col(p.col)])]
    .map(([k, name, c]) => {
      const it = itemsFor(d, k);
      return `<div class="ln"><span class="ln-n"><i style="--c:${c}"></i>${esc(name)}</span><div class="ln-i">${it.map(itemBtn).join('')}<button type="button" class="ln-free" data-act="newEv" data-d="${d}" data-w="${esc(k)}">${it.length ? '+ Termin' : 'frei · + Termin'}</button></div></div>`;
    })
    .join('');
  return `${dayInfo(d)}<div class="mcard"><span class="mut">Mittagessen · ${WDL[x.getDay()]}</span><button type="button" class="mname" data-act="meal" data-d="${d}">${m.gericht ? esc(m.gericht) : 'Noch nichts geplant'}</button>${m.zutaten ? `<span class="mut">${esc(m.zutaten)}</span>` : ''}
  <div class="acts"><button class="btn g s" data-act="meal" data-d="${d}">${m.gericht ? 'Ändern' : 'Eintragen'}</button>${m.zutaten ? `<button class="btn g s" data-act="dayShop" data-d="${d}">Zutaten auf den Zettel</button>` : ''}${ui.shopMsg ? `<span class="tag" role="status">${esc(ui.shopMsg)}</span>` : ''}</div></div>
  <div class="lanes">${lanes}</div>`;
}
function listView() {
  return `<div class="wl">${days()
    .map(d => {
      const x = pd(d),
        m = mealOf(d),
        it = [...bdItems(d), ...['alle', ...rowsPers().map(p => p.k)].flatMap(k => itemsFor(d, k))],
        note = holOn(d) || ferOn(d);
      return `<button type="button" class="wl-d${d === today() ? ' now' : ''}" data-act="wkDay" data-d="${d}" data-k="tag"><span class="wl-h"><b>${WD[x.getDay()]}</b><span>${x.getDate()}.${x.getMonth() + 1}.</span></span><span class="wl-b"><span class="wl-m">${m.gericht ? esc(m.gericht) : '<span class="mut">kein Essen geplant</span>'}</span>${it.map(i => `<span class="wl-i"><i style="--c:${i.c}"></i>${i.t ? esc(i.t) + ' ' : ''}${esc(i.x)}</span>`).join('')}${note ? `<span class="wl-n">${esc(note)}</span>` : ''}</span></button>`;
    })
    .join('')}</div><p><a class="btn g" href="#essen">Essensplan der Woche bearbeiten</a></p>`;
}

// ---------- Rechte Spalte ----------
// Geburtstage der nächsten drei Wochen (sonst der nächste überhaupt)
function bdSide(t) {
  const all = bdUpcoming(t);
  if (!all.length) return '';
  const l = all.filter(x => x.n <= 21).slice(0, 4),
    show = l.length ? l : all.slice(0, 1);
  return `<section class="ws ws-bd"><h3>Geburtstage</h3><div class="list">${show
    .map(
      x =>
        `<button type="button" class="item bd-it${x.n === 0 ? ' today' : ''}" data-act="bd" data-id="${esc(x.b.id)}"><span class="bd-n">${x.n === 0 ? 'heute' : x.n}${x.n > 0 ? `<small>${x.n === 1 ? 'Tag' : 'Tage'}</small>` : ''}</span><span class="grow"><b>${esc(x.b.name)}</b><br><span class="mut">${[x.a != null ? 'wird ' + x.a : '', bdKurz(x.d)].filter(Boolean).join(' · ')}</span></span></button>`
    )
    .join('')}</div><a class="lnk" href="#geburtstage">Alle Geburtstage</a></section>`;
}
function side() {
  const t = today(),
    end = ds(addD(ui.wk, 6));
  const shop = S.einkauf.filter(x => !x.erledigt).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const rem = S.erinnerungen.filter(r => !r.erledigt && isDate(r.faellig) && r.faellig <= end).sort(byF);
  const nx = S.urlaub.filter(u => isDate(u.von) && endOf(u) >= t).sort((a, b) => a.von.localeCompare(b.von))[0];
  const nf = nextFer(t);
  const pk = (nx && nx.packliste) || [];
  const pin = notesSorted().filter(n => n.angeheftet);
  return `<aside class="wside">
  <section class="ws ws-shop"><h3>Einkaufszettel · ${shop.length} offen</h3><form class="add" data-form="shop"><input id="wk-einkauf" name="t" placeholder="Was fehlt?" autocomplete="off" aria-label="Neuer Artikel"><button class="btn">Dazu</button></form>
  <div class="list">${shop
    .slice(0, 8)
    .map(
      x =>
        `<div class="item"><button class="chk" data-act="shop" data-id="${esc(x.id)}" aria-label="${esc(x.text)} abhaken"></button><span class="grow">${esc(x.text)}</span></div>`
    )
    .join(
      ''
    )}</div><a class="lnk" href="#einkauf">${shop.length > 8 ? `Alle ${shop.length} ansehen` : 'Ganzen Zettel öffnen'}</a></section>
  <section class="ws"><div class="bar"><h3 class="sp">Erinnerungen diese Woche</h3><button class="ib" data-act="remNew" aria-label="Neue Erinnerung">+</button></div><div class="list">${rem.length ? rem.map(remHtml).join('') : '<p class="empty">Diese Woche ist nichts fällig.</p>'}</div><a class="lnk" href="#erinnerungen">Alle Erinnerungen</a></section>
  ${bdSide(t)}
  ${nx ? `<button type="button" class="ws trip-card" data-act="tripGo" data-id="${esc(nx.id)}"><span>Nächste Reise</span><b>${esc(nx.titel || nx.ziel || 'Reise')} ${nx.von > t ? 'in ' + dayDiff(t, nx.von) + ' Tagen' : 'läuft gerade'}</b><span>${fmtK(nx.von)} – ${fmtK(endOf(nx))}${pk.length ? ` · Packliste ${pk.filter(x => x.erledigt).length}/${pk.length}` : ''}</span></button>` : `<a class="ws trip-card" href="#urlaub"><span>Nächste Reise</span><b>Noch keine geplant</b></a>`}
  ${nf ? `<p class="mut ws-fer">${nf[1] <= t ? 'Gerade' : 'Nächste Schulferien'}: <span class="fl">${nf[0]}</span> ${fmtK(nf[1])} – ${fmtK(nf[2])}</p>` : ''}
  ${pin.map(n => `<button type="button" class="ws note-card" data-act="note" data-id="${esc(n.id)}"><b>${esc(n.titel || 'Notiz')}</b><span>${esc(n.text)}</span></button>`).join('')}
  <p><button class="btn g s" data-act="meinTag">Mein Tag</button></p></aside>`;
}

function pfilter() {
  return `<div class="pf" role="group" aria-label="Person">${[
    ['alle', 'Alle', ''],
    ...pers().map(p => [p.k, p.name, col(p.col)])
  ]
    .map(
      ([k, l, c]) =>
        `<button type="button" class="pill" data-act="flt" data-k="${esc(k)}" aria-pressed="${ui.flt === k}">${c ? `<i style="--c:${c}"></i>` : ''}${esc(l)}</button>`
    )
    .join('')}</div>`;
}

export function vWoche() {
  // Der gewählte Tag liegt immer in der angezeigten Woche.
  if (ui.sel < ds(ui.wk) || ui.sel > ds(addD(ui.wk, 6))) ui.wk = monday(pd(ui.sel));
  const k = isoWeek(ui.wk),
    a = ui.wk,
    b = addD(ui.wk, 6);
  const range =
    a.getMonth() === b.getMonth()
      ? `${a.getDate()}.–${b.getDate()}. ${MON[b.getMonth()]} ${b.getFullYear()}`
      : `${a.getDate()}. ${MON[a.getMonth()]} – ${b.getDate()}. ${MON[b.getMonth()]} ${b.getFullYear()}`;
  return `${get('familie', 'personen') ? '' : `<div class="note">Annahme: „Ehefrau“ und „Tochter“ sind Platzhalter. Tippe auf <b>Familie</b>, um die richtigen Namen und den Urlaubsanspruch einzutragen.</div>`}${backupNote()}
  <div class="wk-head"><h2>KW ${k.w}</h2><span class="mut">${range}</span><span class="sp"></span>${pfilter()}<span class="wk-nav"><button class="ib" data-act="wk" data-n="-7" aria-label="Vorige Woche">‹</button><button class="btn g s" data-act="wk" data-n="0">Heute</button><button class="ib" data-act="wk" data-n="7" aria-label="Nächste Woche">›</button></span></div>
  <div class="wk-body"><section class="wk-main">
  <div class="only-desk">${board()}</div>
  <div class="only-mob">${strip()}<div class="seg" role="group" aria-label="Ansicht"><button type="button" data-act="wkMode" data-k="tag" aria-pressed="${ui.wkMode === 'tag'}">Tag</button><button type="button" data-act="wkMode" data-k="liste" aria-pressed="${ui.wkMode === 'liste'}">Ganze Woche</button></div>
  ${ui.wkMode === 'liste' ? listView() : dayView(ui.sel)}</div>
  </section>${side()}</div>`;
}

export function initWoche() {
  actions({
    // Tag in der Tagesleiste wählen (data-k="tag": dabei in die Tagesansicht wechseln)
    wkDay: (b, id, k) => {
      ui.sel = b.dataset.d;
      if (k) ui.wkMode = k;
      render();
    },
    wkMode: (b, id, k) => {
      ui.wkMode = k;
      render();
    },
    // Aus Monat oder Jahr: Woche dieses Tages zeigen
    wkShow: b => {
      ui.sel = b.dataset.d;
      ui.wk = monday(pd(ui.sel));
      ui.wkMode = 'tag';
      go('woche');
    }
  });
}
