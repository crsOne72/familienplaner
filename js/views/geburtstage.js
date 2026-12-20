// Bereich Geburtstage: oben der nächste Geburtstag groß, daneben die folgenden,
// darunter das ganze Jahr nach Monaten (ab dem aktuellen Monat). Mit Geschenkideen,
// Haken „Geschenk besorgt“, runden Geburtstagen und Übernahme aus jährlichen Terminen.
import { S, del, get, put } from '../core/data.js';
import { fld, g, inp, modal } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { bdKurz, bdNext, bdOk, bdRound, bdUpcoming, bdWann } from '../core/geburtstage.js';
import { render } from '../core/nav.js';
import { miniHoroskop, sternzeichen } from '../core/sternzeichen.js';
import { ui } from '../core/ui.js';
import { MON, esc, isDate, today } from '../core/util.js';
import { pushOk } from '../features/push.js';

export const GRUPPEN = ['Familie', 'Freunde', 'Nachbarn', 'Schule & Arbeit', 'Sonstige'];
const PUSHV = [
  ['', 'keine'],
  ['0', 'am Geburtstag um 8 Uhr'],
  ['1', '1 Tag vorher und am Tag'],
  ['3', '3 Tage vorher und am Tag'],
  ['7', '1 Woche vorher und am Tag'],
  ['14', '2 Wochen vorher und am Tag']
];

const gOK = b => ui.bdG === 'alle' || (b.gruppe || 'Sonstige') === ui.bdG;
const besorgt = x => String(x.b.besorgt || '') === x.d.slice(0, 4);
const ageTxt = (x, heute) => {
  if (x.a == null) return heute ? 'hat heute Geburtstag' : '';
  return heute ? `wird heute ${x.a}` : `wird ${x.a}`;
};
const roundTag = x => (bdRound(x.a) ? '<span class="bd-rund">runder Geburtstag</span>' : '');
const gift = x =>
  `<button type="button" class="bd-gift${besorgt(x) ? ' on' : ''}" data-act="bdGift" data-id="${esc(x.b.id)}" aria-pressed="${besorgt(x)}"><span class="chk${besorgt(x) ? ' on' : ''}" aria-hidden="true">${besorgt(x) ? '✓' : ''}</span>${besorgt(x) ? 'Geschenk besorgt' : 'Geschenk besorgen'}</button>`;

const zOf = b => sternzeichen(b.tag, b.monat);
const zTag = b => {
  const z = zOf(b);
  return z ? `<span class="bd-z" title="${z.name}"><span aria-hidden="true">${z.sym}</span> ${z.name}</span>` : '';
};
// Mini-Horoskop zum Geburtstag (bleibt bis zum Tag gleich, jedes Jahr ein neues)
function horo(x) {
  const z = zOf(x.b),
    m = miniHoroskop(z, x.d);
  if (!m) return '';
  return `<div class="bd-horo"><span class="bd-zs" aria-hidden="true">${z.sym}</span><div><span class="bd-hk">${z.name} · Mini-Horoskop zum Geburtstag</span><p>${esc(m.laune)} ${esc(m.tipp)}</p><span class="bd-hf">${esc(m.art)} Glückszahl ${m.zahl}, Glücksbringer: ${esc(m.glueck)}.</span></div></div>`;
}
// Großer Block für den nächsten Geburtstag
function hero(x) {
  const h = x.n === 0;
  return `<section class="bd-hero${h ? ' today' : ''}">
  <button type="button" class="bd-count" data-act="bd" data-id="${esc(x.b.id)}" aria-label="${esc(x.b.name)} bearbeiten">${h ? '<b>Heute</b>' : `<b>${x.n}</b><span>${x.n === 1 ? 'Tag' : 'Tage'}</span>`}</button>
  <div class="bd-hb"><span class="bd-kick">${h ? 'Heute hat Geburtstag' : 'Als Nächstes'}</span>
  <button type="button" class="bd-hname" data-act="bd" data-id="${esc(x.b.id)}">${esc(x.b.name)}</button>
  <span class="bd-hmeta">${[ageTxt(x, h), bdKurz(x.d)].filter(Boolean).join(' · ')}${roundTag(x)}</span>
  ${horo(x)}
  ${x.b.ideen ? `<span class="bd-idee"><span>Geschenkidee</span>${esc(x.b.ideen)}</span>` : ''}
  <span class="bd-hacts">${gift(x)}</span></div></section>`;
}
// Kleine Karte für die nächsten Geburtstage danach
const soon = x =>
  `<button type="button" class="bd-soon" data-act="bd" data-id="${esc(x.b.id)}"><span class="bd-sn">${x.n === 1 ? 'morgen' : `in ${x.n} Tagen`}</span><b>${esc(x.b.name)}</b><span class="mut">${[x.a != null ? 'wird ' + x.a : '', bdKurz(x.d)].filter(Boolean).join(' · ')}</span>${zTag(x.b)}${bdRound(x.a) ? '<span class="bd-rund">rund</span>' : ''}${besorgt(x) ? '<span class="bd-ok">Geschenk ✓</span>' : ''}</button>`;
// Zeile in der Jahresliste
const row = x =>
  `<button type="button" class="bd-row${x.n === 0 ? ' today' : ''}" data-act="bd" data-id="${esc(x.b.id)}"><span class="bd-day">${+x.d.slice(8)}.</span><span class="bd-who"><b>${esc(x.b.name)}</b><span class="mut">${zOf(x.b) ? `<span title="${zOf(x.b).name}">${zOf(x.b).sym} ${zOf(x.b).name}</span> · ` : ''}${esc(x.b.gruppe || 'Sonstige')}${x.b.ideen ? ' · Idee: ' + esc(x.b.ideen) : ''}</span></span><span class="bd-age">${x.a != null ? `<b>${x.a}</b>` : ''}${bdRound(x.a) ? '<i class="bd-dot" title="runder Geburtstag"></i>' : ''}</span><span class="bd-when">${bdWann(x.n)}${besorgt(x) ? '<br><span class="bd-ok">Geschenk ✓</span>' : ''}</span></button>`;

// Jährliche Termine, die nach Geburtstag aussehen (aus der Zeit vor diesem Bereich)
const RX = /^\s*(geburtstag|geb\.?|bday)\s*(von\s+)?[:\-–]?\s*|\s*[:\-–]?\s*(geburtstag|geb\.?)\s*$/i;
export const oldBd = () => S.termine.filter(e => e.wdh === 'jahr' && isDate(e.datum) && /geburtstag|\bgeb\b/i.test(e.titel || ''));

export function vGeburtstage() {
  const t = today(),
    all = bdUpcoming(t),
    l = all.filter(x => gOK(x.b)),
    groups = [...new Set(S.geburtstage.filter(bdOk).map(b => b.gruppe || 'Sonstige'))],
    old = oldBd();
  if (ui.bdG !== 'alle' && !groups.includes(ui.bdG)) ui.bdG = 'alle';
  const head = `<div class="bar head"><h2 class="sp" style="margin:0">Geburtstage</h2><button class="btn" data-act="bdNew">+ Geburtstag</button></div>`;
  const imp = old.length
    ? `<div class="note bd-imp"><span>Im Kalender ${old.length === 1 ? 'steht ein Geburtstag' : `stehen ${old.length} Geburtstage`} als jährlicher Termin (${old
        .slice(0, 3)
        .map(e => esc(e.titel))
        .join(', ')}${old.length > 3 ? ' …' : ''}). Hierher übernehmen? Die Termine werden dabei ersetzt.</span><button class="btn s" data-act="bdImport">Übernehmen</button></div>`
    : '';
  if (!all.length)
    return `${head}${imp}<section class="bd-empty"><b>Noch keine Geburtstage</b><p class="mut">Trag Oma, Opa, Patenkinder und Freunde ein. Der Planer zeigt sie in der Woche und im Monat, zählt die Tage runter, merkt sich Geschenkideen und erinnert per Push.</p><button class="btn" data-act="bdNew">+ Ersten Geburtstag eintragen</button></section>`;
  const filt =
    groups.length > 1
      ? `<div class="pf bd-pf" role="group" aria-label="Gruppe">${['alle', ...GRUPPEN.filter(x => groups.includes(x)), ...groups.filter(x => !GRUPPEN.includes(x))]
          .map(k => `<button type="button" class="pill" data-act="bdG" data-k="${esc(k)}" aria-pressed="${ui.bdG === k}">${k === 'alle' ? 'Alle' : esc(k)}</button>`)
          .join('')}</div>`
      : '';
  // Heute alle zeigen, sonst den nächsten groß
  const todays = l.filter(x => x.n === 0),
    top = todays.length ? todays : l.slice(0, 1),
    next = l.filter(x => !top.includes(x)).slice(0, 4);
  // Jahresliste: die nächsten zwölf Monate, nach dem nächsten Termin geordnet (Vergangenes rutscht ans Ende)
  const ym = [...new Set(l.map(x => x.d.slice(0, 7)))].sort();
  const year = ym
    .map(k => {
      const xs = l.filter(x => x.d.startsWith(k)).sort((a, b) => a.d.localeCompare(b.d)),
        y = k.slice(0, 4);
      return `<section class="bd-m"><h3>${MON[+k.slice(5) - 1]}${y !== t.slice(0, 4) ? ' ' + y : ''}<span>${xs.length}</span></h3><div class="bd-list">${xs.map(row).join('')}</div></section>`;
    })
    .join('');
  return `${head}${imp}${filt}
  ${l.length ? `<div class="bd-top">${top.map(hero).join('')}${next.length ? `<div class="bd-next"><h3>Danach</h3>${next.map(soon).join('')}</div>` : ''}</div>
  <h3 class="bd-yh">Das ganze Jahr</h3><div class="bd-year">${year}</div>` : '<p class="empty">In dieser Gruppe ist niemand eingetragen.</p>'}`;
}

export function bdForm(b, pre) {
  const n = !b;
  b = b || { gruppe: 'Familie', push: '1', ...(pre || {}) };
  const nums = (name, from, to, v, labels) =>
    `<select name="${name}" required><option value=""></option>${[...Array(to - from + 1)]
      .map((_, i) => from + i)
      .map(k => `<option value="${k}" ${+v === k ? 'selected' : ''}>${labels ? labels[k - 1] : k + '.'}</option>`)
      .join('')}</select>`;
  modal(
    n ? 'Neuer Geburtstag' : 'Geburtstag bearbeiten',
    fld('Wer?', inp('name', b.name, 'required placeholder="z. B. Oma Gisela"')) +
      `<div class="three">${fld('Tag', nums('tag', 1, 31, b.tag))}${fld('Monat', nums('monat', 1, 12, b.monat, MON))}${fld('Jahr (wenn bekannt)', inp('jahr', b.jahr, 'type="number" inputmode="numeric" min="1900" max="2100" placeholder="z. B. 1946"'))}</div>` +
      fld('Gruppe', `<select name="gruppe">${GRUPPEN.map(k => `<option ${b.gruppe === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`) +
      fld('Geschenkideen', `<textarea name="ideen" style="min-height:70px" placeholder="z. B. Gartenschere, Konzertkarten …">${esc(b.ideen)}</textarea>`) +
      (pushOk()
        ? fld('Push-Erinnerung an alle', `<select name="push">${PUSHV.map(([k, l]) => `<option value="${k}" ${String(b.push ?? '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)
        : '') +
      fld('Notiz (z. B. Adresse für die Karte)', inp('notiz', b.notiz)),
    fd => {
      const o = {
        ...b,
        name: g(fd, 'name'),
        tag: +g(fd, 'tag'),
        monat: +g(fd, 'monat'),
        jahr: /^\d{4}$/.test(g(fd, 'jahr')) ? +g(fd, 'jahr') : '',
        gruppe: g(fd, 'gruppe') || 'Sonstige',
        ideen: g(fd, 'ideen'),
        notiz: g(fd, 'notiz'),
        push: fd.has('push') ? g(fd, 'push') : (b.push ?? '1')
      };
      // 31. April gibt es nicht: auf den Monatsletzten setzen
      if (!o.name || !o.tag || !o.monat) return false;
      const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][o.monat - 1];
      if (o.tag > max) o.tag = max;
      put('geburtstage', o);
    },
    n ? null : () => del('geburtstage', b.id)
  );
}

// Jährliche Termine „Geburtstag …“ in Geburtstage umwandeln
function bdImport() {
  const y = +today().slice(0, 4);
  for (const e of oldBd()) {
    const [jj, mm, dd] = e.datum.split('-').map(Number);
    const name = (e.titel || '').replace(RX, '').trim() || e.titel;
    // Das Startjahr eines Termins ist nicht sicher das Geburtsjahr: Jahr bleibt leer und steht in der Notiz.
    put('geburtstage', {
      name,
      tag: dd,
      monat: mm,
      jahr: '',
      gruppe: 'Familie',
      ideen: '',
      notiz: [e.notiz, jj < y ? `Im Kalender seit ${jj}` : ''].filter(Boolean).join(' · '),
      // Push wie beim Termin: ausgeschaltet bleibt aus, sonst am Tag
      push: e.push ? '0' : ''
    });
    del('termine', e.id);
  }
  render();
}

export function initGeburtstage() {
  actions({
    bdNew: () => bdForm(),
    bd: (b, id) => bdForm(get('geburtstage', id)),
    bdG: (b, id, k) => {
      ui.bdG = k;
      render();
    },
    // Geschenk für den nächsten Geburtstag abhaken (gilt nur für dieses Jahr)
    bdGift: (b, id) => {
      const x = get('geburtstage', id);
      if (!x) return;
      const y = bdNext(x, today()).slice(0, 4);
      put('geburtstage', { ...x, besorgt: String(x.besorgt || '') === y ? '' : y });
      render();
    },
    bdImport
  });
}
// Für die Kachel unter „Mehr“
export function bdTile() {
  const x = bdUpcoming(today())[0];
  if (!x) return 'Noch keine eingetragen';
  return x.n === 0 ? `Heute: ${x.b.name}` : `${x.b.name} ${bdWann(x.n)}`;
}
