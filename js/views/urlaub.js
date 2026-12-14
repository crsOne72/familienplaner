// Bereich Urlaub: Zeitleiste, Reisen (Packliste, Aufgaben, Budget, Notizen) und Urlaub beim Arbeitgeber.
import { S, del, get, put, saveSoon, setLocal } from '../core/data.js';
import { copy, fld, g, inp, modal } from '../core/dialog.js';
import { actions, forms } from '../core/events.js';
import { FERIEN, holOn, workDays } from '../core/kalender.js';
import { go, render } from '../core/nav.js';
import { chips, ffrei, pName, pers, persOpts, picks, workDaysFor } from '../core/personen.js';
import { TRIPCOL, stLab, tripCol } from '../core/termine.js';
import { ui } from '../core/ui.js';
import {
  $,
  MON,
  WD,
  addD,
  col,
  dayDiff,
  ds,
  endOf,
  esc,
  euro,
  fmt,
  fmtK,
  isDate,
  now,
  pd,
  today,
  uid
} from '../core/util.js';
import { ukOf, ukRemove, ukTab } from '../features/unterkuenfte.js';

const STD_PACK = [
  'Personalausweis / Reisepass',
  'Krankenversicherungskarte',
  'Führerschein',
  'Medikamente',
  'Ladekabel & Powerbank',
  'Sonnencreme',
  'Reiseapotheke',
  'Bargeld & EC-Karte',
  'Buchungsbestätigungen',
  'Kulturbeutel'
];
const STD_AUFG = [
  'Unterkunft buchen',
  'Anreise buchen',
  'Urlaub beim Arbeitgeber beantragen',
  'Ausweise auf Gültigkeit prüfen',
  'Reiseversicherung prüfen',
  'Pflanzen / Post versorgen lassen',
  'Nachbarn Bescheid geben'
];
const STD_BUD = ['Anreise', 'Unterkunft', 'Essen & Trinken', 'Ausflüge', 'Sonstiges'];
const STAT = [
  ['geplant', 'geplant, noch nicht beantragt'],
  ['beantragt', 'beantragt'],
  ['genehmigt', 'genehmigt'],
  ['abgelehnt', 'abgelehnt']
];

// Quelle: Ferienordnung NRW, Schulministerium NRW (letzter Ferientag jeweils eingeschlossen)

// Zeitleiste: ein langer, seitwärts scrollbarer Streifen; die Namensspalte bleibt stehen.
// tlD = Scrollposition in Tagen ab Streifenbeginn (null: zu tlS springen).
const tlPX = () => (innerWidth < 640 ? 24 : 28); // Breite eines Tages in px
function tlRange() {
  const t = now,
    st = new Date(t.getFullYear(), t.getMonth() - 3, 1);
  let en = new Date(t.getFullYear(), t.getMonth() + 19, 1);
  [...S.urlaub, ...S.arbeitsurlaub].forEach(o => {
    if (isDate(o.von)) {
      const e = pd(endOf(o)),
        x = new Date(e.getFullYear(), e.getMonth() + 2, 1);
      if (x > en && x.getFullYear() < t.getFullYear() + 6) en = x;
    }
  });
  if (ui.tlS < st) return [new Date(ui.tlS.getFullYear(), ui.tlS.getMonth(), 1), en];
  return [st, en];
}
export function tlFix() {
  const sc = document.querySelector('.tlsc');
  if (!sc) return;
  const PX = tlPX(),
    st = pd(sc.dataset.st);
  sc.scrollLeft = (ui.tlD != null ? ui.tlD : dayDiff(ds(st), ds(ui.tlS))) * PX;
  sc.onscroll = () => {
    ui.tlD = sc.scrollLeft / PX;
  };
  // Mit Maus oder Stift ziehen wie mit dem Finger (Finger scrollt der Browser selbst).
  let dr = null;
  sc.onpointerdown = e => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    dr = { x: e.clientX, l: sc.scrollLeft, m: false, id: e.pointerId };
  };
  sc.onpointermove = e => {
    if (!dr || e.pointerId !== dr.id) return;
    if (!(e.buttons & 1)) {
      if (dr.m) sc.classList.remove('drag');
      dr = null;
      return;
    }
    const dx = e.clientX - dr.x;
    if (!dr.m && Math.abs(dx) > 5) {
      dr.m = true;
      sc.setPointerCapture(dr.id);
      sc.classList.add('drag');
    }
    if (dr.m) sc.scrollLeft = dr.l - dx;
  };
  sc.onpointerup = sc.onpointercancel = () => {
    if (dr && dr.m) {
      sc.classList.remove('drag');
      const st = e => {
        e.stopPropagation();
        e.preventDefault();
      };
      sc.addEventListener('click', st, { capture: true, once: true });
      setTimeout(() => sc.removeEventListener('click', st, true), 50);
    }
    dr = null;
  };
}
function tlGo(n) {
  const sc = document.querySelector('.tlsc');
  if (!sc) return;
  const PX = tlPX();
  if (n) sc.scrollBy({ left: n * 30 * PX * (innerWidth < 640 ? 1 : 2), behavior: 'smooth' });
  else {
    const st = pd(sc.dataset.st);
    sc.scrollTo({ left: Math.max(0, dayDiff(ds(st), today()) - 7) * PX, behavior: 'smooth' });
  }
}
function timeline() {
  const [st, en] = tlRange(),
    PX = tlPX(),
    N = dayDiff(ds(st), ds(en)),
    W = N * PX,
    pct = d => (dayDiff(ds(st), d) / N) * 100,
    t = today();
  const clip = (a, b) => {
    const b1 = ds(addD(pd(b), 1));
    if (b1 <= ds(st) || a >= ds(en)) return null;
    const l = Math.max(0, pct(a));
    return [l, Math.min(100, pct(b1)) - l];
  };
  let we = '';
  for (let i = 0; i < N; i++) {
    const w = addD(st, i).getDay();
    if (w === 0 || w === 6) we += `<i class="we" style="left:${(i / N) * 100}%;width:${100 / N}%"></i>`;
  }
  const inR = t >= ds(st) && t < ds(en),
    nw = inR ? `<i class="today" style="left:${pct(t)}%;width:${100 / N}%"></i>` : '';
  let ms = '';
  for (let d = new Date(st); d < en; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    ms += `<span style="left:${pct(ds(d))}%">${MON[d.getMonth()]}${d.getMonth() === 0 || +d === +st ? ' ' + d.getFullYear() : ''}</span>`;
  }
  let fe = '';
  FERIEN.forEach(f => {
    const c = clip(f[1], f[2]);
    if (c)
      fe += `<span class="tb fe" style="left:${c[0]}%;width:${c[1]}%" title="${f[0]}: ${fmtK(f[1])} – ${fmtK(f[2])}"><span>${f[0]}</span></span>`;
  });
  for (let i = 0; i < N; i++) {
    const d = ds(addD(st, i)),
      h = holOn(d);
    if (h) fe += `<i class="ho" style="left:${((i + 0.5) / N) * 100}%" title="${h}, ${fmtK(d)}"></i>`;
  }
  let dr = '';
  for (let i = 0; i < N; i++) {
    const x = addD(st, i),
      d = ds(x),
      w = x.getDay();
    dr += `<span class="dd${w === 0 || w === 6 ? ' we' : ''}${holOn(d) ? ' ho' : ''}${d === t ? ' now' : ''}${x.getDate() === 1 ? ' m1' : ''}" style="left:${i * PX}px;width:${PX}px" title="${fmt(d)}${holOn(d) ? ', ' + holOn(d) : ''}"><b>${x.getDate()}</b><i>${WD[w]}</i></span>`;
  }
  let rows = `<div class="who"></div><div class="tlm">${ms}</div><div class="who"></div><div class="tld">${dr}</div><div class="who mut">Ferien NRW</div><div class="lane fl">${we}${nw}${fe}</div>`;
  for (const p of pers()) {
    let b = '';
    if (p.ferienfrei)
      FERIEN.forEach(f => {
        const c = clip(f[1], f[2]);
        if (c)
          b += `<span class="tb ff" style="left:${c[0]}%;width:${c[1]}%" title="${esc(p.name)} hat frei: ${f[0]} ${fmtK(f[1])} – ${fmtK(f[2])}"><span>frei · Ferien</span></span>`;
      });
    S.urlaub.forEach(u => {
      if (!isDate(u.von) || !(u.teilnehmer || []).includes(p.k)) return;
      const c = clip(u.von, endOf(u));
      if (c)
        b += `<button type="button" class="tb trip${u.id === ui.trip ? ' on' : ''}" data-act="tripSel" data-id="${esc(u.id)}" style="--c:${tripCol(u)};left:${c[0]}%;width:${c[1]}%" title="${esc(u.titel)}: ${fmtK(u.von)} – ${fmtK(endOf(u))}"><span>${esc(u.titel || u.ziel || 'Reise')}</span></button>`;
    });
    S.arbeitsurlaub.forEach(a => {
      if (a.wer !== p.k || !isDate(a.von) || a.status === 'abgelehnt') return;
      const c = clip(a.von, endOf(a));
      if (c)
        b += `<button type="button" class="tb au st-${a.status === 'genehmigt' ? 'ok' : a.status === 'beantragt' ? 'req' : 'pl'}" data-act="au" data-id="${esc(a.id)}" style="left:${c[0]}%;width:${c[1]}%" title="Urlaub ${esc(a.status || 'geplant')}: ${fmtK(a.von)} – ${fmtK(endOf(a))}"><span>${a.status === 'genehmigt' ? '✓ genehmigt' : a.status === 'beantragt' ? '? beantragt' : 'geplant'}</span></button>`;
    });
    rows += `<div class="who"><i style="--c:${col(p.col)}"></i>${esc(p.name)}</div><div class="lane">${we}${nw}${b}</div>`;
  }
  const lg = `<div class="tlg"><span><i class="k-trip"></i>Reise</span><span><i class="k-ok"></i>Urlaub genehmigt</span><span><i class="k-req"></i>Urlaub beantragt</span><span><i class="k-au"></i>Urlaub geplant</span><span><i class="k-fe"></i>Schulferien</span>${pers().some(p => p.ferienfrei) ? '<span><i class="k-ff"></i>frei in den Ferien</span>' : ''}<span><i class="k-ho"></i>Feiertag</span></div>`;
  return `<section class="card"><div class="bar"><h3 class="sp" style="margin:0">Zeitleiste</h3><button class="ib" data-act="tl" data-n="-1" aria-label="Früher">‹</button><button class="btn g s" data-act="tl" data-n="0">Heute</button><button class="ib" data-act="tl" data-n="1" aria-label="Später">›</button></div><div class="tlsc" data-st="${ds(st)}" tabindex="0" aria-label="Zeitleiste, seitwärts scrollbar"><div class="tl" style="grid-template-columns:var(--tlw) ${W}px;--px:${PX}px">${rows}</div></div><p class="mut tlh">Zum Blättern seitwärts wischen oder scrollen.</p>${lg}</section>`;
}
function auSection() {
  const Y = String(ui.auY),
    list = S.arbeitsurlaub
      .filter(a => isDate(a.von) && (a.von.slice(0, 4) === Y || endOf(a).slice(0, 4) === Y))
      .sort((a, b) => a.von.localeCompare(b.von));
  const inY = a => workDaysFor(a.wer, a.von, a.bis).filter(d => d.slice(0, 4) === Y).length;
  const sum = pers()
    .map(p => {
      const mine = list.filter(a => a.wer === p.k),
        by = s => mine.filter(a => (a.status || 'geplant') === s).reduce((n, a) => n + inY(a), 0),
        gg = by('genehmigt'),
        bb = by('beantragt'),
        pl = by('geplant'),
        an = Number(p.anspruch) || 0,
        used = gg + bb + pl;
      if (!an && !mine.length) return '';
      return `<div class="card" style="background:var(--bg)"><b><span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span></b><div class="nums"><div>Anspruch<b>${an ? an + ' Tage' : '–'}</b></div><div>genehmigt<b>${gg}</b></div><div>beantragt<b>${bb}</b></div>${pl ? `<div>geplant<b>${pl}</b></div>` : ''}${an ? `<div>noch frei<b class="${an - used < 0 ? 'hl' : ''}">${an - used}</b></div>` : ''}</div>${an ? `<div class="prog"><i class="${used > an ? 'over' : ''}" style="width:${Math.min(100, (used / an) * 100)}%"></i></div>` : ''}</div>`;
    })
    .join('');
  return `<section class="card"><div class="bar head"><h3 class="sp" style="margin:0">Urlaub beim Arbeitgeber</h3><button class="ib" data-act="auY" data-n="-1" aria-label="Voriges Jahr">‹</button><b>${ui.auY}</b><button class="ib" data-act="auY" data-n="1" aria-label="Nächstes Jahr">›</button><button class="btn s" data-act="auNew">+ Urlaub eintragen</button></div>
  ${sum ? `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));margin-bottom:12px">${sum}</div>` : ''}${pers().some(p => Number(p.anspruch)) ? '' : `<p class="mut">Tipp: Trag unter <b>Familie</b> den Urlaubsanspruch pro Jahr ein, dann siehst du hier, wie viele Tage noch frei sind.</p>`}
  ${list.length ? `<table class="stack"><thead><tr><th>Wer</th><th>Zeitraum</th><th class="num">Arbeitstage</th><th>Status</th><th>beantragt am</th><th></th></tr></thead><tbody>${list.map(a => `<tr><td>${chips([a.wer])}</td><td>${fmtK(a.von)} – ${fmtK(endOf(a))}</td><td class="num">${workDaysFor(a.wer, a.von, a.bis).length}</td><td>${stLab(a.status)}</td><td>${isDate(a.beantragtAm) ? fmtK(a.beantragtAm) : ''}</td><td><button class="btn g s" data-act="au" data-id="${esc(a.id)}">Ändern</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Für dieses Jahr ist noch kein Urlaub eingetragen.</p>'}
  <p class="mut" style="margin-bottom:0">Arbeitstage = Montag bis Freitag ohne Feiertage in NRW${
    pers().some(p => p.ferienfrei)
      ? `, bei ${pers()
          .filter(p => p.ferienfrei)
          .map(p => esc(p.name))
          .join(', ')} zusätzlich ohne Schulferien`
      : ''
  }.</p></section>`;
}
function coverage(u) {
  if (!isDate(u.von)) return '';
  const wd = workDays(u.von, u.bis),
    fer = [...new Set(FERIEN.filter(f => f[1] <= endOf(u) && f[2] >= u.von).map(f => f[0]))];
  const rows = (u.teilnehmer || [])
    .map(k => {
      const wd = workDaysFor(k, u.von, u.bis);
      if (!wd.length)
        return `<div>${chips([k])} <span class="st st-genehmigt">${ffrei(k) ? 'frei (Schulferien)' : 'keine Arbeitstage'}</span></div>`;
      const mine = S.arbeitsurlaub.filter(a => a.wer === k && a.status !== 'abgelehnt');
      const cov = s => wd.filter(d => mine.some(a => (!s || a.status === s) && d >= a.von && d <= endOf(a))).length;
      const ok = cov('genehmigt'),
        any = cov();
      const msg =
        ok === wd.length
          ? '<span class="st st-genehmigt">Urlaub genehmigt</span>'
          : any === wd.length
            ? '<span class="st st-beantragt">Urlaub eingetragen, noch nicht genehmigt</span>'
            : `<span class="mut">${wd.length - any} von ${wd.length} Arbeitstagen ohne Urlaub</span> <button class="btn g s" data-act="auFor" data-id="${esc(u.id)}" data-k="${esc(k)}">Urlaub eintragen</button>`;
      return `<div>${chips([k])} ${msg}</div>`;
    })
    .join('');
  return `<div class="cov">${fer.length ? `<div><span class="chip fer">${fer.join(', ')}</span><span class="mut">liegt in den Schulferien NRW</span></div>` : ''}${wd.length ? rows : '<div class="mut">Keine Arbeitstage in diesem Zeitraum.</div>'}</div>`;
}
function tripDetail(u) {
  if (!u)
    return `<section class="card"><h3>Keine Reise ausgewählt</h3><p class="mut">Wähle eine Reise aus der Liste oder leg mit „+ Reise planen“ eine neue an. Jede Reise erscheint in der Zeitleiste und im Kalender.</p></section>`;
  const id = esc(u.id),
    n = isDate(u.von) ? dayDiff(u.von, endOf(u)) + 1 : 0,
    pk = u.packliste || [],
    au = u.aufgaben || [],
    bp = (u.budget && u.budget.posten) || [];
  const cnt = L => (L.length ? ` (${L.filter(x => x.erledigt).length}/${L.length})` : '');
  let body = '';
  if (ui.tTab === 'unterkunft') body = ukTab(u);
  else if (ui.tTab === 'notizen')
    body = `<label class="fld"><span>Notizen zur Reise</span><textarea id="tf-notizen" data-tf="notizen" placeholder="Unterkunft, Adresse, Buchungsnummern, Ideen …">${esc(u.notizen)}</textarea></label>`;
  else if (ui.tTab === 'pack' || ui.tTab === 'aufg') {
    const k = ui.tTab === 'pack' ? 'packliste' : 'aufgaben',
      t = today();
    const L = (u[k] || [])
      .map((x, i) => ({ ...x, i }))
      .filter(x => k !== 'packliste' || ui.packF === 'alle' || !x.person || x.person === ui.packF)
      .sort((a, b) =>
        k === 'aufgaben'
          ? (a.erledigt ? 1 : 0) - (b.erledigt ? 1 : 0) || (a.faellig || '9').localeCompare(b.faellig || '9')
          : 0
      );
    body =
      (k === 'packliste'
        ? `<div class="legend"><button class="btn g s" data-act="packF" data-k="alle" aria-pressed="${ui.packF === 'alle'}">Alle</button>${pers()
            .filter(p => (u.teilnehmer || []).includes(p.k))
            .map(
              p =>
                `<button class="btn g s" data-act="packF" data-k="${esc(p.k)}" aria-pressed="${ui.packF === p.k}">${esc(p.name)}</button>`
            )
            .join('')}</div>`
        : '') +
      `<div class="list">${
        L.length
          ? L.map(x => {
              const late = k === 'aufgaben' && !x.erledigt && isDate(x.faellig) && x.faellig < t;
              return `<div class="item"><button class="chk${x.erledigt ? ' on' : ''}" data-act="tripChk" data-id="${id}" data-k="${k}" data-i="${x.i}" aria-label="${esc(x.text)}">${x.erledigt ? '✓' : ''}</button><span class="grow${x.erledigt ? ' done' : ''}">${esc(x.text)} ${chips(x.person ? [x.person] : [])}${isDate(x.faellig) ? `<span class="mut ${late ? 'late' : ''}"> ${late ? 'überfällig seit' : 'bis'} ${fmtK(x.faellig)}</span>` : ''}</span><button class="ib" data-act="tripDel" data-id="${id}" data-k="${k}" data-i="${x.i}" aria-label="Entfernen">×</button></div>`;
            }).join('')
          : `<p class="empty">${k === 'packliste' ? 'Packliste ist leer.' : 'Keine Aufgaben.'}</p>`
      }</div>
    <form class="add" data-form="trip" data-id="${id}" data-k="${k}"><input id="add-${k}-${id}" name="t" placeholder="${k === 'packliste' ? 'Was muss mit?' : 'Was ist zu erledigen?'}" aria-label="Neuer Eintrag">${k === 'aufgaben' ? '<input name="f" type="date" aria-label="Fällig bis" style="flex:0 1 160px">' : ''}<select name="p" aria-label="Für wen">${persOpts(k === 'packliste' && ui.packF !== 'alle' ? ui.packF : '', 'alle')}</select><button class="btn s">Dazu</button></form>
    <button class="btn g s" data-act="tripTpl" data-id="${id}" data-k="${k}">+ ${k === 'packliste' ? 'Standard-Packliste' : 'typische Aufgaben'} einfügen</button>`;
  } else {
    const sG = bp.reduce((s, x) => s + (Number(x.geplant) || 0), 0),
      sI = bp.reduce((s, x) => s + (Number(x.ist) || 0), 0);
    body = `<div class="nums"><div>Geplant<b>${euro(sG)}</b></div><div>Ausgegeben<b>${euro(sI)}</b></div><div>${sI > sG ? 'Darüber' : 'Noch frei'}<b class="${sI > sG ? 'hl' : ''}">${euro(Math.abs(sG - sI))}</b></div>${n ? `<div>Pro Tag geplant<b>${euro(sG / n)}</b></div>` : ''}</div><div class="prog"><i class="${sI > sG ? 'over' : ''}" style="width:${sG ? Math.min(100, (sI / sG) * 100) : 0}%"></i></div>
    ${bp.length ? `<table class="stack"><thead><tr><th>Posten</th><th class="num">geplant €</th><th class="num">ausgegeben €</th><th></th></tr></thead><tbody>${bp.map((x, i) => `<tr><td><input id="bu-${i}-text" data-bud="${i}:text" value="${esc(x.text)}" aria-label="Posten"></td><td class="num"><input id="bu-${i}-geplant" type="number" step="any" inputmode="decimal" data-bud="${i}:geplant" value="${esc(x.geplant)}" aria-label="geplant"></td><td class="num"><input id="bu-${i}-ist" type="number" step="any" inputmode="decimal" data-bud="${i}:ist" value="${esc(x.ist)}" aria-label="ausgegeben"></td><td><button class="ib" data-act="tripDel" data-id="${id}" data-k="budget" data-i="${i}" aria-label="Entfernen">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Noch keine Posten.</p>'}
    <form class="add" data-form="budget" data-id="${id}"><input id="add-bud-${id}" name="t" placeholder="Posten, z. B. Unterkunft" aria-label="Budgetposten"><input name="g" inputmode="decimal" placeholder="€ geplant" aria-label="geplant in Euro" style="flex:0 1 130px"><button class="btn s">Dazu</button></form><button class="btn g s" data-act="tripTpl" data-id="${id}" data-k="budget">+ typische Posten einfügen</button>`;
  }
  const t = today();
  return `<section class="card"><div class="bar"><div class="big sp">${!isDate(u.von) ? '' : u.von > t ? 'in ' + dayDiff(t, u.von) + ' Tagen' : endOf(u) >= t ? 'läuft gerade' : 'vorbei'}</div><button class="btn g s" data-act="tripClose">Schließen</button></div>
  <label class="fld"><span>Titel</span><input id="tf-titel" data-tf="titel" value="${esc(u.titel)}" placeholder="z. B. Sommerurlaub"></label>
  <div class="rowf"><label>Reiseziel<input id="tf-ziel" data-tf="ziel" value="${esc(u.ziel)}" placeholder="Ort, Land"></label><label>Von<input id="tf-von" type="date" data-tf="von" value="${esc(u.von)}"></label><label>Bis<input id="tf-bis" type="date" data-tf="bis" value="${esc(u.bis)}"></label></div>
  <p class="mut">${n > 0 ? n + ' Tage · ' + (n - 1) + ' Nächte · ' + workDays(u.von, u.bis).length + ' Arbeitstage' : 'Zeitraum eintragen, damit die Reise im Kalender erscheint.'}</p>
  <h3>Wer fährt mit?</h3><div class="pick">${pers()
    .map(
      p =>
        `<label class="pk" style="--c:${col(p.col)}"><input type="checkbox" data-tn="${esc(p.k)}" ${(u.teilnehmer || []).includes(p.k) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`
    )
    .join('')}</div>
  ${coverage(u)}
  <h3 style="margin-top:12px">Farbe</h3><div class="pick">${TRIPCOL.map(c => `<button type="button" class="sw${tripCol(u) === c ? ' on' : ''}" style="background:${c}" data-act="tripCol" data-id="${id}" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
  <div class="ttabs" role="tablist">${[
    [
      'unterkunft',
      'Unterkünfte' +
        (ukOf(u.id).filter(x => x.status !== 'verworfen').length
          ? ' (' + ukOf(u.id).filter(x => x.status !== 'verworfen').length + ')'
          : '')
    ],
    ['notizen', 'Notizen'],
    ['pack', 'Packliste' + cnt(pk)],
    ['budget', 'Budget'],
    ['aufg', 'Aufgaben' + cnt(au)]
  ]
    .map(([k, l]) => `<button role="tab" data-act="tTab" data-k="${k}" aria-selected="${ui.tTab === k}">${l}</button>`)
    .join('')}</div>${body}
  <div class="acts" style="margin-top:20px"><button class="btn g s" data-act="ics" data-id="${id}">Als Kalendertermin kopieren</button><span class="sp"></span><button class="btn g s" data-act="tripDelete" data-id="${id}">Reise löschen</button></div><p class="mut" role="status">${esc(ui.cpyMsg)}</p></section>`;
}
export function vUrlaub() {
  const t = today(),
    all = S.urlaub.slice().sort((a, b) => (a.von || '9').localeCompare(b.von || '9')),
    fut = all.filter(u => !isDate(u.von) || endOf(u) >= t),
    past = all.filter(u => isDate(u.von) && endOf(u) < t).reverse();
  const it = u =>
    `<button class="trp${u.id === ui.trip ? ' on' : ''}" style="--c:${tripCol(u)}" data-act="tripSel" data-id="${esc(u.id)}"><span class="tt"><b>${esc(u.titel || 'Ohne Titel')}</b><span class="cd">${!isDate(u.von) ? '' : u.von > t ? 'in ' + dayDiff(t, u.von) + ' Tagen' : endOf(u) >= t ? 'läuft gerade' : 'vorbei'}</span></span><small>${esc(u.ziel || 'Ziel offen')} · ${isDate(u.von) ? fmtK(u.von) + ' – ' + fmtK(endOf(u)) : 'Datum fehlt'}${(() => {
      const L = ukOf(u.id),
        b = L.filter(x => x.status === 'gebucht').length,
        i = L.filter(x => x.status === 'idee' || !x.status).length;
      return b ? ` · Unterkunft gebucht` : i ? ` · ${i} Unterkunftsidee${i > 1 ? 'n' : ''}` : '';
    })()}</small></button>`;
  return `<div class="bar head"><h2 class="sp" style="margin:0">Urlaubsplanung</h2><button class="btn g" data-act="auNew">+ Urlaub beim Arbeitgeber</button><button class="btn" data-act="tripNew">+ Reise planen</button></div>
  ${timeline()}<div class="split tsplit" style="margin-top:20px"><div><h3>Reisen</h3><div class="trips">${fut.length ? fut.map(it).join('') : '<p class="empty">Noch keine Reise geplant.</p>'}</div>${past.length ? `<details style="margin-top:10px"><summary>Vergangene Reisen (${past.length})</summary><div class="trips">${past.map(it).join('')}</div></details>` : ''}</div>${tripDetail(get('urlaub', ui.trip))}</div>
  <div style="margin-top:20px">${auSection()}</div>`;
}
export function auForm(a, pre) {
  const n = !a;
  a = a || {
    wer: ui.flt !== 'alle' ? ui.flt : pers()[0].k,
    von: ui.sel,
    bis: ui.sel,
    status: 'beantragt',
    beantragtAm: today(),
    ...(pre || {})
  };
  modal(
    n ? 'Urlaub beim Arbeitgeber' : 'Urlaub ändern',
    fld('Wer?', `<select name="wer" required>${persOpts(a.wer, '')}</select>`) +
      `<div class="two">${fld('Erster Urlaubstag', inp('von', a.von, 'type="date" required'))}${fld('Letzter Urlaubstag', inp('bis', a.bis, 'type="date" required'))}</div>` +
      fld(
        'Status',
        `<select name="status">${STAT.map(([k, l]) => `<option value="${k}" ${(a.status || 'geplant') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`
      ) +
      `<div class="two">${fld('Beantragt am', inp('beantragtAm', a.beantragtAm, 'type="date"'))}${fld('Genehmigt am', inp('genehmigtAm', a.genehmigtAm, 'type="date"'))}</div>` +
      fld('Notiz (z. B. Vertretung, Antragsnummer)', inp('notiz', a.notiz)) +
      `<p class="mut">Die Arbeitstage (Mo–Fr ohne Feiertage NRW) werden automatisch gezählt.</p>`,
    fd => {
      const o = {
        id: a.id,
        wer: g(fd, 'wer'),
        von: g(fd, 'von'),
        bis: g(fd, 'bis'),
        status: g(fd, 'status') || 'geplant',
        beantragtAm: g(fd, 'beantragtAm'),
        genehmigtAm: g(fd, 'genehmigtAm'),
        notiz: g(fd, 'notiz')
      };
      if (!o.wer || !isDate(o.von)) return false;
      if (!isDate(o.bis) || o.bis < o.von) o.bis = o.von;
      if (o.status === 'genehmigt' && !o.genehmigtAm) o.genehmigtAm = today();
      put('arbeitsurlaub', o);
    },
    n ? null : () => del('arbeitsurlaub', a.id)
  );
}
export function tripNew() {
  const a = ui.sel > today() ? ui.sel : ds(addD(new Date(), 30));
  const u = {
    id: uid(),
    titel: '',
    ziel: '',
    von: a,
    bis: ds(addD(pd(a), 6)),
    teilnehmer: pers().map(p => p.k),
    farbe: TRIPCOL[S.urlaub.length % TRIPCOL.length],
    notizen: '',
    packliste: [],
    budget: { posten: [] },
    aufgaben: [],
    erstellt: new Date().toISOString()
  };
  modal(
    'Reise planen',
    fld('Name der Reise', inp('titel', '', 'required placeholder="z. B. Sommerurlaub"')) +
      fld('Ziel', inp('ziel', '', 'placeholder="z. B. Usedom"')) +
      `<div class="two">${fld('von', inp('von', u.von, 'type="date" required'))}${fld('bis', inp('bis', u.bis, 'type="date" required'))}</div><div class="fld"><span>Wer fährt mit?</span>${picks(u.teilnehmer, 'tn')}</div>`,
    fd => {
      const o = {
        ...u,
        titel: g(fd, 'titel'),
        ziel: g(fd, 'ziel'),
        von: g(fd, 'von'),
        bis: g(fd, 'bis'),
        teilnehmer: fd.getAll('tn')
      };
      if (!o.titel || !isDate(o.von)) return false;
      if (!isDate(o.bis) || o.bis < o.von) o.bis = o.von;
      ui.trip = o.id;
      ui.tTab = 'unterkunft';
      ui.tlD = null;
      ui.tlS = new Date(pd(o.von).getFullYear(), pd(o.von).getMonth(), 1);
      put('urlaub', o);
      go('urlaub');
    }
  );
}
function ics(u) {
  const a = pd(u.von),
    e = addD(pd(endOf(u)), 1),
    f = d => ds(d).replace(/-/g, ''),
    x = s =>
      String(s || '')
        .replace(/[\\;,]/g, m => '\\' + m)
        .replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Familienplaner//Urlaub//DE',
    'BEGIN:VEVENT',
    'UID:' + u.id + '@familienplaner',
    'DTSTAMP:' + f(new Date()) + 'T000000Z',
    'DTSTART;VALUE=DATE:' + f(a),
    'DTEND;VALUE=DATE:' + f(e),
    'SUMMARY:' + x(u.titel),
    'LOCATION:' + x(u.ziel),
    'DESCRIPTION:' + x('Mit: ' + (u.teilnehmer || []).map(pName).join(', ')),
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}
export const tripMut = (id, fn) => {
  const u = get('urlaub', id);
  if (!u) return;
  const o = JSON.parse(JSON.stringify(u));
  fn(o);
  setLocal('urlaub', id, o);
  put('urlaub', o);
  render();
};
export const posten = o => {
  o.budget = o.budget && !Array.isArray(o.budget) ? o.budget : { posten: Array.isArray(o.budget) ? o.budget : [] };
  return (o.budget.posten = Array.isArray(o.budget.posten) ? o.budget.posten : []);
};

// Zur Reise springen: Zeitleiste auf ihren Monat stellen.
export function showTrip(id) {
  ui.trip = id;
  const u = get('urlaub', id);
  if (u && isDate(u.von)) ui.tlS = new Date(pd(u.von).getFullYear(), pd(u.von).getMonth(), 1);
  ui.tlD = null;
  go('urlaub');
}
export function initUrlaub() {
  actions({
    au: (b, id) => auForm(get('arbeitsurlaub', id)),
    auNew: b => auForm(null, b.dataset.d ? { von: b.dataset.d, bis: b.dataset.d } : null),
    auFor: (b, id, k) => {
      const u = get('urlaub', id);
      u && auForm(null, { wer: k, von: u.von, bis: endOf(u), notiz: u.titel || '' });
    },
    auY: b => {
      ui.auY += +b.dataset.n;
      render();
    },
    tripNew: () => tripNew(),
    tripGo: (b, id) => showTrip(id),
    tripSel: (b, id) => {
      ui.trip = id;
      render();
      if (innerWidth < 900) {
        const d = $('#main').querySelector('.split.tsplit>section');
        d && d.scrollIntoView({ block: 'start' });
      }
    },
    tripClose: () => {
      ui.trip = null;
      render();
    },
    tl: b => tlGo(+b.dataset.n),
    tTab: (b, id, k) => {
      ui.tTab = k;
      render();
    },
    packF: (b, id, k) => {
      ui.packF = k;
      render();
    },
    tripCol: (b, id, k) =>
      tripMut(id, o => {
        o.farbe = k;
      }),
    tripChk: (b, id, k) => tripList(b, id, k, false),
    tripDel: (b, id, k) => tripList(b, id, k, true),
    tripTpl: (b, id, k) =>
      tripMut(id, o => {
        if (k === 'budget') {
          const B = posten(o),
            h = new Set(B.map(x => x.text));
          STD_BUD.forEach(t => {
            if (!h.has(t)) B.push({ text: t, geplant: '', ist: '' });
          });
        } else {
          const L = (o[k] = Array.isArray(o[k]) ? o[k] : []),
            h = new Set(L.map(x => x.text));
          (k === 'packliste' ? STD_PACK : STD_AUFG).forEach(t => {
            if (!h.has(t))
              L.push(
                k === 'packliste'
                  ? { text: t, person: '', erledigt: false }
                  : { text: t, faellig: '', person: '', erledigt: false }
              );
          });
        }
      }),
    ics: (b, id) => {
      const u = get('urlaub', id);
      if (u && isDate(u.von))
        copy(ics(u), 'Kopiert. In eine .ics-Datei einfügen und in Google- oder Apple-Kalender importieren.');
    },
    tripDelete: (b, id) => {
      if (!b.dataset.arm) {
        b.dataset.arm = '1';
        b.textContent = 'Wirklich löschen?';
        return;
      }
      ui.trip = null;
      ukOf(id).forEach(x => ukRemove(x.id));
      del('urlaub', id);
      render();
    }
  });
  forms({
    budget: (f, t, fd) => {
      const gv = String(fd.get('g') || '')
        .replace(',', '.')
        .trim();
      tripMut(f.dataset.id, o => {
        posten(o).push({ text: t, geplant: gv === '' ? '' : Number(gv) || 0, ist: '' });
      });
    },
    trip: (f, t, fd) => {
      const k = f.dataset.k;
      tripMut(f.dataset.id, o => {
        o[k] = (Array.isArray(o[k]) ? o[k] : []).concat(
          k === 'aufgaben'
            ? { text: t, faellig: String(fd.get('f') || ''), person: String(fd.get('p') || ''), erledigt: false }
            : { text: t, person: String(fd.get('p') || ''), erledigt: false }
        );
      });
    }
  });
  const M = $('#main');
  // Teilnehmer an- und abwählen; geänderte Daten zeichnen die Zeitleiste neu.
  M.addEventListener('change', e => {
    const i = e.target;
    if (i.dataset.tn !== undefined && ui.trip) {
      const u = get('urlaub', ui.trip);
      if (!u) return;
      const s = new Set(u.teilnehmer || []);
      i.checked ? s.add(i.dataset.tn) : s.delete(i.dataset.tn);
      tripMut(ui.trip, o => {
        o.teilnehmer = pers()
          .map(p => p.k)
          .filter(k => s.has(k));
      });
    }
    if (i.dataset.tf === 'von' || i.dataset.tf === 'bis') render();
  });
  // Felder der Reise und des Budgets: beim Tippen verzögert speichern.
  M.addEventListener('input', e => {
    const i = e.target;
    if (!ui.trip || !(i.dataset.tf || i.dataset.bud)) return;
    const u = get('urlaub', ui.trip);
    if (!u) return;
    const o = JSON.parse(JSON.stringify(u));
    if (i.dataset.tf) o[i.dataset.tf] = i.value;
    else {
      const [n, k] = i.dataset.bud.split(':'),
        P = posten(o);
      if (P[+n]) P[+n][k] = k === 'text' ? i.value : i.value === '' ? '' : Number(i.value);
    }
    saveSoon('urlaub', o);
    if (i.dataset.tf !== 'notizen' && i.type !== 'date') render();
  });
}
// Packliste, Aufgaben, Budget: Eintrag abhaken oder entfernen
function tripList(b, id, k, remove) {
  tripMut(id, o => {
    const i = +b.dataset.i,
      arr = k === 'budget' ? posten(o) : (o[k] = Array.isArray(o[k]) ? o[k] : []);
    if (remove) arr.splice(i, 1);
    else if (arr[i]) arr[i].erledigt = !arr[i].erledigt;
  });
}
