// Bereich Übersicht: heute, die nächsten Tage, Monat, nächster Urlaub, offene Erinnerungen.
import { S, get } from '../core/data.js';
import { holOn, nextFer } from '../core/kalender.js';
import { auHtml, auOn, dayInfo, evHtml, evOn, tripHtml, tripOn } from '../core/termine.js';
import { MON, addD, dayDiff, ds, endOf, esc, fmt, fmtK, fmtL, isDate, now, pd, today, wkId } from '../core/util.js';
import { backupNote } from '../features/familie.js';
import { ukDay, ukHtml } from '../features/unterkuenfte.js';
import { monthGrid } from './kalender.js';
import { byF, remHtml } from './merkzettel.js';

const mealOf = d => {
  const x = pd(d),
    doc = get('essen', wkId(x));
  return (doc && doc.tage && doc.tage[(x.getDay() + 6) % 7]) || {};
};
export function vUeb() {
  const t = today(),
    days = [...Array(7)].map((_, i) => ds(addD(new Date(), i)));
  // Heute
  const evT = evOn(t, true),
    trT = tripOn(t, true),
    auT = auOn(t, true),
    m = mealOf(t),
    mm = mealOf(days[1]);
  const due = S.erinnerungen.filter(r => !r.erledigt && isDate(r.faellig) && r.faellig <= t).sort(byF),
    shop = S.einkauf.filter(x => !x.erledigt);
  const heute = `<section class="card today-card"><div class="bar"><h3 class="sp" style="margin:0">Heute</h3><button class="btn g s" data-act="meinTag">Mein Tag</button><button class="btn s" data-act="newEv" data-d="${t}">+ Termin</button></div>${dayInfo(t)}
    <div class="list">${trT.map(tripHtml).join('')}${ukDay(t, true).map(ukHtml).join('')}${auT.map(auHtml).join('')}${evT.length ? evT.map(evHtml).join('') : '<p class="empty">Heute keine Termine.</p>'}</div>
    <div class="tgrid"><a href="#essen" class="tbox"><span class="mut">Mittagessen</span><b>${m.gericht ? esc(m.gericht) : 'noch nichts geplant'}</b>${mm.gericht ? `<span class="mut">morgen: ${esc(mm.gericht)}</span>` : ''}</a>
    <a href="#einkauf" class="tbox"><span class="mut">Einkaufszettel</span><b>${shop.length ? shop.length + ' offen' : 'alles eingekauft'}</b>${
      shop.length
        ? `<span class="mut">${esc(
            shop
              .slice(0, 4)
              .map(x => x.text)
              .join(', ')
          )}${shop.length > 4 ? ' …' : ''}</span>`
        : ''
    }</a></div>
    ${due.length ? `<h3 style="margin-top:18px">Fällig</h3><div class="list">${due.map(remHtml).join('')}</div>` : ''}</section>`;
  // nächste Tage (ab morgen)
  const up =
    days
      .slice(1)
      .map((d, i) => {
        const l = evOn(d, true),
          h = holOn(d),
          st = [...tripOn(d, true).filter(u => u.von === d), ...[]],
          uk = ukDay(d, true).filter(([, k]) => k !== 'da');
        if (!l.length && !h && !st.length && !uk.length) return '';
        return (
          `<div class="dh">${i === 0 ? 'Morgen' : fmt(d)}${h ? ` · <span class="hl">${h}</span>` : ''}</div>` +
          st.map(tripHtml).join('') +
          uk.map(ukHtml).join('') +
          l.map(evHtml).join('')
        );
      })
      .join('') || '<p class="empty">Keine Termine in den nächsten Tagen.</p>';
  const rem = S.erinnerungen
    .filter(r => !r.erledigt && !(isDate(r.faellig) && r.faellig <= t))
    .sort(byF)
    .slice(0, 5);
  const nx = S.urlaub.filter(u => isDate(u.von) && endOf(u) >= t).sort((a, b) => a.von.localeCompare(b.von))[0],
    nf = nextFer(t),
    pin = S.notizen.filter(n => n.angeheftet).slice(0, 2);
  const cm = new Date(now.getFullYear(), now.getMonth(), 1);
  return `${get('familie', 'personen') ? '' : `<div class="note">Annahme: „Ehefrau“ und „Tochter“ sind Platzhalter. Tippe auf <b>Familie</b>, um die richtigen Namen und den Urlaubsanspruch einzutragen.</div>`}
  <h2>${esc(fmtL(t))}</h2><div class="split"><div class="grid" style="grid-template-columns:minmax(0,1fr)">${heute}${backupNote()}
  <section class="card"><h3>Die nächsten Tage</h3><div class="list">${up}</div></section>
  <section class="card nom"><div class="bar"><h3 class="sp" style="margin:0">${MON[cm.getMonth()]} ${cm.getFullYear()}</h3><a class="btn g s" href="#kalender" style="display:inline-flex;align-items:center;text-decoration:none">Ganzer Kalender</a></div>${monthGrid(cm, true)}</section></div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr)">
  <section class="card"><h3>Nächster Urlaub</h3>${nx ? `<div class="big">${nx.von > t ? 'in ' + dayDiff(t, nx.von) + ' Tagen' : 'läuft gerade'}</div><div><b>${esc(nx.titel || nx.ziel)}</b> · ${fmtK(nx.von)} – ${fmtK(endOf(nx))}</div>` : '<p class="empty">Noch keine Reise geplant.</p>'}${nf ? `<p class="mut" style="margin-bottom:0">${nf[1] <= t ? 'Gerade' : 'Nächste Schulferien'}: <span class="fl">${nf[0]}</span> ${fmtK(nf[1])} – ${fmtK(nf[2])}</p>` : ''}<p style="margin-bottom:0"><a href="#urlaub" class="tag">Zur Urlaubsplanung</a></p></section>
  ${rem.length ? `<section class="card"><h3>Demnächst erledigen</h3><div class="list">${rem.map(remHtml).join('')}</div><p style="margin-bottom:0"><a href="#merkzettel" class="tag">Alle Erinnerungen</a></p></section>` : ''}
  ${pin.map(n => `<section class="card"><h3>${esc(n.titel || 'Notiz')}</h3><p style="margin:0;white-space:pre-wrap">${esc(n.text)}</p></section>`).join('')}</div></div>`;
}
