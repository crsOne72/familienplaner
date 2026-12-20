// „Mein Tag“: Fenster beim ersten Öffnen am Tag mit den eigenen Terminen und fälligen Erinnerungen.
import { S, app, get, loaded, put } from '../core/data.js';
import { cur } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { bdAge, bdOn } from '../core/geburtstage.js';
import { sternzeichen } from '../core/sternzeichen.js';
import { evCol, forMe, me, pName, pers, setMe, userMail } from '../core/personen.js';
import { evForm, occ, tkey } from '../core/termine.js';
import { $, col, esc, fmtL, isDate, ls, today } from '../core/util.js';
import { bdForm } from '../views/geburtstage.js';
import { byF, remForm, remHtml } from '../views/merkzettel.js';

// Zeile unter dem Namen: „wird 80 · ♑ Steinbock“
const bdSub = (b, t) => {
  const z = sternzeichen(b.tag, b.monat);
  return [bdAge(b, t) != null ? `wird ${bdAge(b, t)}` : '', z ? `${z.sym} ${z.name}` : ''].filter(Boolean).join(' · ');
};
const HI_KEY = 'familienplaner-heute-gezeigt';
const HI_SKIP = 'familienplaner-ich-spaeter';
const myDay = k => {
  const t = today();
  return {
    ev: S.termine.filter(e => occ(e, t) && forMe(e.wer, k)).sort((a, b) => tkey(a).localeCompare(tkey(b))),
    rem: S.erinnerungen.filter(r => !r.erledigt && isDate(r.faellig) && r.faellig <= t && forMe(r.wer, k)).sort(byF),
    bd: bdOn(t)
  };
};
let hiDone = false;
let hiT;
let hiOpen = '';
const hiReady = () =>
  app.state === 'ok' &&
  app.store &&
  ['termine', 'erinnerungen', 'familie', 'geburtstage'].every(c => loaded.has(c)) &&
  (app.store.mode !== 'firebase' || app.store.user);
export function hiCheck() {
  clearTimeout(hiT);
  hiT = setTimeout(() => {
    if (hiDone || hiOpen || cur || !hiReady()) return;
    const k = me(),
      t = today();
    if (!k) {
      if (ls(HI_SKIP) === t) return;
      hiDone = true;
      hiWho();
      return;
    }
    if (ls(HI_KEY) === t + '|' + k) {
      hiDone = true;
      return;
    }
    const d = myDay(k);
    hiDone = true;
    if (!d.ev.length && !d.rem.length && !d.bd.length) return;
    ls(HI_KEY, t + '|' + k);
    hiShow();
  }, 900);
}
const hiGreet = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
};
export function hiPaint(html, kind) {
  hiOpen = kind;
  $('#hib').innerHTML = html;
  $('#hi').classList.add('on');
  setTimeout(() => {
    const f = $('#hib').querySelector('[data-hi="ok"],[data-hi="pick"]');
    f && f.focus();
  }, 30);
}
export function hiClose() {
  hiOpen = '';
  $('#hi').classList.remove('on');
}
export function hiWho() {
  const k = me();
  hiPaint(
    `<h2 id="hit">Wer bist du?</h2><p class="mut">Dann zeigt dir der Planer beim Öffnen nur deine Termine und Erinnerungen und die, die alle betreffen.${userMail() ? ' Ich trage dafür deine Adresse unter <b>Familie</b> ein, dann erkennt dich der Planer auf jedem Gerät.' : ' Das gilt für diesen Browser.'}</p>
    <div class="who">${pers()
      .map(
        p =>
          `<button type="button" class="btn g${p.k === k ? ' on' : ''}" data-hi="pick" data-k="${esc(p.k)}" style="--c:${col(p.col)}">${esc(p.name)}</button>`
      )
      .join('')}</div>
    <div class="acts"><button type="button" class="btn g s" data-hi="spaeter">Später</button></div>`,
    'wer'
  );
}
function hiShow() {
  const k = me();
  if (!k) return hiWho();
  const d = myDay(k),
    t = today(),
    n = d.ev.length + d.rem.length;
  const evL = d.ev
    .map(
      e =>
        `<button type="button" class="item ev" data-hi="ev" data-id="${esc(e.id)}" style="--c:${evCol(e)}"><span class="time">${e.ganz || !e.zeit ? 'ganzt.' : esc(e.zeit)}</span><span class="b"><span class="t">${esc(e.titel)} ${(e.wer || []).length > 1 ? '<span class="tag">gemeinsam</span>' : ''}</span>${e.ort ? `<span class="mut">${esc(e.ort)}</span>` : ''}</span></button>`
    )
    .join('');
  hiPaint(
    `<p class="mut hid">${esc(fmtL(t))}</p><h2 id="hit">${hiGreet()}, ${esc(pName(k))}</h2>
    ${d.bd.length ? `<div class="hi-bd">${d.bd.map(b => `<button type="button" data-hi="bd" data-id="${esc(b.id)}"><span>Heute hat Geburtstag</span><b>${esc(b.name)}</b><span>${esc(bdSub(b, t))}</span></button>`).join('')}</div>` : ''}
    <p class="hisum">${n ? `Heute ${n === 1 ? 'steht für dich eine Sache' : 'stehen für dich ' + n + ' Sachen'} an.` : d.bd.length ? 'Sonst steht heute für dich nichts an.' : 'Heute steht für dich nichts an.'}</p>
    ${d.ev.length ? `<h3>Termine</h3><div class="list">${evL}</div>` : ''}
    ${d.rem.length ? `<h3>Erinnerungen</h3><div class="list">${d.rem.map(remHtml).join('')}</div>` : ''}
    <div class="acts"><button type="button" class="btn g s" data-hi="wer">Nicht ${esc(pName(k))}?</button><span class="sp"></span><button type="button" class="btn" data-hi="ok">Alles klar</button></div>`,
    'tag'
  );
}
// „Mein Tag“ später noch einmal öffnen (Knopf in der Woche)
export function hiReset() {
  hiDone = false;
  hiClose();
}
function hiOpenNow() {
  me() ? hiShow() : hiWho();
}

// Sammlung „unterkuenfte“, ein Dokument pro Unterkunft, verknüpft über „reise“ mit einer Reise (urlaub).
// status: idee | gebucht | verworfen. stimmen {person: 1|-1|0}, kommentare {id: {wer,text,ts}} (als Objekte,
// damit gleichzeitige Stimmen und Kommentare per Teil-Änderung zusammengeführt werden statt sich zu überschreiben).
// buchung {ein,einZeit,aus,ausZeit,adresse,nr,preis,bezahlt,storno,rest,kontakt,link,notiz,dateien[{id,name,typ,groesse}]}
export function initMeintag() {
  actions({ meinTag: () => hiOpenNow() });

  $('#hi').addEventListener('click', e => {
    if (e.target.id === 'hi') {
      hiClose();
      return;
    }
    const b = e.target.closest('[data-hi],[data-act]');
    if (!b) return;
    const a = b.dataset.hi || b.dataset.act,
      id = b.dataset.id;
    if (a === 'ok') hiClose();
    else if (a === 'spaeter') {
      ls(HI_SKIP, today());
      hiClose();
    } else if (a === 'wer') hiWho();
    else if (a === 'pick') {
      const k = b.dataset.k;
      setMe(k);
      ls(HI_KEY, today() + '|' + k);
      hiShow();
    } else if (a === 'ev') {
      hiClose();
      evForm(get('termine', id));
    } else if (a === 'bd') {
      hiClose();
      bdForm(get('geburtstage', id));
    } else if (a === 'remEdit') {
      hiClose();
      remForm(get('erinnerungen', id));
    } else if (a === 'rem') {
      const r = get('erinnerungen', id);
      if (r) {
        put('erinnerungen', { ...r, erledigt: !r.erledigt });
        b.classList.toggle('on');
        b.closest('.item').querySelector('.grow>span').classList.toggle('done');
      }
    }
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && hiOpen) hiClose();
  });
}
