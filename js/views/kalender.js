// Bereich Monat (Kalender): Monatsraster mit Tagesliste und Jahresansicht mit Ferien und Feiertagen.
import { actions } from '../core/events.js';
import { bdLabel, bdOn } from '../core/geburtstage.js';
import { FERIEN, ferOn, ferRow, holOn, hols } from '../core/kalender.js';
import { go, render } from '../core/nav.js';
import { SHARED, evCol, pCol, pName, pers } from '../core/personen.js';
import { auHtml, auOn, dayInfo, evHtml, evOn, tripCol, tripHtml, tripOn } from '../core/termine.js';
import { ui } from '../core/ui.js';
import { MON, WD, addD, col, ds, esc, fmt, fmtK, fmtL, now, pd, today } from '../core/util.js';
import { ukDay, ukHtml, ukLabs } from '../features/unterkuenfte.js';

function monthGrid(m) {
  const y = m.getFullYear(),
    mo = m.getMonth(),
    t = today(),
    off = (m.getDay() + 6) % 7,
    dim = new Date(y, mo + 1, 0).getDate(),
    n = Math.ceil((off + dim) / 7) * 7,
    st = addD(m, -off);
  let c = '';
  for (let i = 0; i < n; i++) {
    const x = addD(st, i),
      d = ds(x),
      ev = evOn(d),
      tr = tripOn(d),
      au = auOn(d),
      h = holOn(d),
      fr = ferRow(d),
      f = fr ? fr[0] : '',
      bd = bdOn(d);
    const fl = fr && (d === fr[1] || x.getDate() === 1 || x.getDay() === 1);
    const labs = [
      ...(h ? [`<span class="lab hl">${h}</span>`] : []),
      ...(fl ? [`<span class="lab fl">${f}</span>`] : []),
      ...bd.map(b => `<span class="lab bd">${esc(bdLabel(b, d))}</span>`),
      ...tr.map(u => `<span class="lab fill" style="--c:${tripCol(u)}">${esc(u.titel || u.ziel || 'Reise')}</span>`),
      ...au.map(
        a =>
          `<span class="lab${a.status === 'genehmigt' ? '' : ' dash'}" style="--c:${pCol(a.wer)}">Urlaub ${esc(pName(a.wer))}</span>`
      ),
      ...ukLabs(d),
      ...ev.map(
        e =>
          `<span class="lab" style="--c:${evCol(e)}">${e.zeit && !e.ganz ? esc(e.zeit) + ' ' : ''}${esc(e.titel)}</span>`
      )
    ];
    c += `<button type="button" class="day${x.getDay() === 0 ? ' sun' : ''}${x.getMonth() !== mo ? ' out' : ''}${d === t ? ' today' : ''}${d === ui.sel ? ' sel' : ''}${f ? ' fer' : ''}${h ? ' hol' : ''}" data-act="day" data-d="${d}" aria-label="${fmt(d)}${h ? ', ' + h : ''}${f ? ', ' + f : ''}${bd.length ? ', Geburtstag: ' + esc(bd.map(b => b.name).join(', ')) : ''}, ${ev.length} Termine"><span class="n">${x.getDate()}</span><span class="rbs">${tr.map(u => `<i class="rb" style="--c:${tripCol(u)}"></i>`).join('')}${au.map(a => `<i class="rb${a.status === 'genehmigt' ? '' : ' dash'}" style="--c:${pCol(a.wer)}"></i>`).join('')}</span><span class="dots">${bd.length ? '<i class="bdd"></i>' : ''}${ev
      .slice(0, 5)
      .map(e => `<i style="--c:${evCol(e)}"></i>`)
      .join(
        ''
      )}</span><span class="labs">${labs.slice(0, 4).join('')}${labs.length > 4 ? `<span class="mut">+${labs.length - 4}</span>` : ''}</span></button>`;
  }
  return `<div class="cal">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(w => `<b>${w}</b>`).join('')}${c}</div>`;
}
const legend = () =>
  `<div class="legend"><button class="btn g s" data-act="flt" data-k="alle" aria-pressed="${ui.flt === 'alle'}">Alle</button>${pers()
    .map(
      p =>
        `<button class="btn g s" data-act="flt" data-k="${esc(p.k)}" aria-pressed="${ui.flt === p.k}"><span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span></button>`
    )
    .join(
      ''
    )}<span class="chip" style="--c:${SHARED}">gemeinsam</span><span class="chip fer">Schulferien NRW</span><span class="chip hol">Feiertag</span><span class="chip bdc">Geburtstag</span><span class="mut">gestrichelt = Urlaub noch nicht genehmigt</span></div>`;

// Sicherung: wann zuletzt heruntergeladen (für alle gemeinsam in familie/sicherung)
export function vKalender() {
  const tg = `<span role="group" aria-label="Ansicht" style="display:inline-flex;gap:4px"><button class="btn g s" data-act="calV" data-k="monat" aria-pressed="${ui.calV === 'monat'}">Monat</button><button class="btn g s" data-act="calV" data-k="jahr" aria-pressed="${ui.calV === 'jahr'}">Jahr</button></span>`;
  if (ui.calV === 'jahr') return vJahr(tg);
  const l = evOn(ui.sel),
    tr = tripOn(ui.sel),
    au = auOn(ui.sel);
  return `<div class="bar"><button class="ib" data-act="mon" data-n="-1" aria-label="Voriger Monat">‹</button><h2 style="margin:0">${MON[ui.calM.getMonth()]} ${ui.calM.getFullYear()}</h2><button class="ib" data-act="mon" data-n="1" aria-label="Nächster Monat">›</button><button class="btn g s" data-act="mon" data-n="0">Heute</button>${tg}<span class="sp"></span><button class="btn" data-act="newEv" data-d="${ui.sel}">+ Termin</button></div>${legend()}
  <div class="split">${monthGrid(ui.calM)}<section class="card"><h3>${esc(fmtL(ui.sel))}</h3>${dayInfo(ui.sel)}<div class="list">${tr.map(tripHtml).join('')}${ukDay(ui.sel).map(ukHtml).join('')}${au.map(auHtml).join('')}${l.length ? l.map(evHtml).join('') : '<p class="empty">Keine Termine an diesem Tag.</p>'}</div><p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" data-act="newEv" data-d="${ui.sel}">+ Termin</button><button class="btn g s" data-act="auNew" data-d="${ui.sel}">+ Urlaub beim Arbeitgeber</button><button class="btn g s" data-act="wkShow" data-d="${ui.sel}">In der Woche zeigen</button></p></section></div>`;
}
function vJahr(tg) {
  const t = today();
  let ms = '';
  for (let mo = 0; mo < 12; mo++) {
    const m = new Date(ui.yr, mo, 1),
      off = (m.getDay() + 6) % 7,
      dim = new Date(ui.yr, mo + 1, 0).getDate();
    let c = '';
    for (let i = 0; i < off; i++) c += '<span></span>';
    for (let dd = 1; dd <= dim; dd++) {
      const x = new Date(ui.yr, mo, dd),
        d = ds(x),
        f = ferOn(d),
        h = holOn(d),
        w = x.getDay(),
        tr = tripOn(d),
        au = auOn(d),
        ev = evOn(d),
        bd = bdOn(d);
      const bars = [...tr.map(u => [tripCol(u), false]), ...au.map(a => [pCol(a.wer), a.status !== 'genehmigt'])]
        .slice(0, 2)
        .map(([cc, dash], i) => `<i class="yb${dash ? ' dash' : ''}" style="--c:${cc};bottom:${2 + i * 4}px"></i>`)
        .join('');
      c += `<button type="button" class="yd${f ? ' fer' : ''}${h ? ' hol' : ''}${w === 0 || w === 6 ? ' we' : ''}${d === t ? ' today' : ''}${bd.length ? ' bd' : ''}" data-act="dayM" data-d="${d}" title="${fmt(d)}${h ? ' – ' + h : ''}${f ? ' – ' + f : ''}${bd.length ? ' – Geburtstag: ' + esc(bd.map(b => b.name).join(', ')) : ''}" aria-label="${fmt(d)}${h ? ', ' + h : ''}${f ? ', ' + f : ''}${bd.length ? ', Geburtstag: ' + esc(bd.map(b => b.name).join(', ')) : ''}">${dd}${ev.length ? '<i class="ed"></i>' : ''}${bars}</button>`;
    }
    ms += `<div class="ym"><h3>${MON[mo]}</h3><div class="ymg">${['M', 'D', 'M', 'D', 'F', 'S', 'S'].map(w => `<b>${w}</b>`).join('')}${c}</div></div>`;
  }
  const fy = FERIEN.filter(f => f[1].slice(0, 4) == String(ui.yr) || f[2].slice(0, 4) == String(ui.yr)),
    hy = Object.entries(hols(ui.yr));
  return `<div class="bar"><button class="ib" data-act="yr" data-n="-1" aria-label="Voriges Jahr">‹</button><h2 style="margin:0">${ui.yr}</h2><button class="ib" data-act="yr" data-n="1" aria-label="Nächstes Jahr">›</button>${tg}<span class="sp"></span><button class="btn g s" data-act="auNew">+ Urlaub beim Arbeitgeber</button><button class="btn s" data-act="tripNew">+ Reise</button></div>${legend()}
  <div class="yr">${ms}</div><p class="mut">Unter den Tagen: farbiger Strich = Reise bzw. Urlaub einer Person (gestrichelt, solange nicht genehmigt). Punkt = Termin. Orangener Kreis = Geburtstag. Tippe auf einen Tag für die Monatsansicht.</p>
  <div class="split even" style="margin-top:16px"><section class="card"><h3>Schulferien NRW ${ui.yr}</h3>${fy.length ? `<table><tbody>${fy.map(f => `<tr><td>${f[0]}</td><td class="num">${fmtK(f[1])}${f[2] !== f[1] ? ' – ' + fmtK(f[2]) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Für dieses Jahr sind noch keine Ferien hinterlegt.</p>'}<p class="mut">Quelle: Ferienordnung des Schulministeriums NRW. Bewegliche Ferientage legt jede Schule selbst fest.</p></section>
  <section class="card"><h3>Feiertage NRW ${ui.yr}</h3><table><tbody>${hy.map(([d, n]) => `<tr><td>${n}</td><td class="num">${WD[pd(d).getDay()]}, ${fmtK(d)}</td></tr>`).join('')}</tbody></table></section></div>`;
}

export function initKalender() {
  actions({
    day: b => {
      ui.sel = b.dataset.d;
      const x = pd(ui.sel);
      if (x.getMonth() !== ui.calM.getMonth() || x.getFullYear() !== ui.calM.getFullYear())
        ui.calM = new Date(x.getFullYear(), x.getMonth(), 1);
      render();
    },
    dayM: b => openDay(b.dataset.d),
    mon: b => {
      const n = +b.dataset.n;
      if (n === 0) {
        ui.calM = new Date(now.getFullYear(), now.getMonth(), 1);
        ui.sel = today();
      } else ui.calM = new Date(ui.calM.getFullYear(), ui.calM.getMonth() + n, 1);
      render();
    },
    calV: (b, id, k) => {
      ui.calV = k;
      if (k === 'jahr') ui.yr = ui.calM.getFullYear();
      render();
    },
    yr: b => {
      ui.yr += +b.dataset.n;
      render();
    }
  });
}
// Tag im Monatskalender öffnen (aus der Jahresansicht)
function openDay(d) {
  ui.sel = d;
  const x = pd(ui.sel);
  ui.calM = new Date(x.getFullYear(), x.getMonth(), 1);
  ui.calV = 'monat';
  go('monat');
}
