// Bereich Wichtige Kontakte mit Suche und Dialog.
import { S, del, get, put } from '../core/data.js';
import { fld, g, inp, modal } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { render } from '../core/nav.js';
import { ui } from '../core/ui.js';
import { $, esc } from '../core/util.js';

const KAT = [
  'Notfall',
  'Ärzte & Gesundheit',
  'Familie & Freunde',
  'Schule & Arbeit',
  'Handwerk & Haus',
  'Behörden & Versicherung',
  'Sonstiges'
];
export function vKontakte() {
  const s = ui.q.trim().toLowerCase();
  const l = S.kontakte
    .filter(c => !s || [c.name, c.kat, c.tel, c.mail, c.adr, c.notiz].join(' ').toLowerCase().includes(s))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'));
  const groups = [...KAT, ...new Set(l.map(c => c.kat).filter(k => !KAT.includes(k)))]
    .map(k => [k, l.filter(c => (c.kat || 'Sonstiges') === k)])
    .filter(g => g[1].length);
  const tel = t => {
    const n = String(t).replace(/[^\d+]/g, '');
    return n ? `<a href="tel:${n}">${esc(t)}</a>` : esc(t);
  };
  return `<div class="bar head"><h2 class="sp" style="margin:0">Wichtige Kontakte</h2><button class="btn" data-act="ctNew">+ Kontakt</button></div><input id="ksuche" type="search" placeholder="Suchen: Name, Telefon, Kategorie …" value="${esc(ui.q)}" aria-label="Kontakte suchen" style="margin-bottom:16px">
  ${groups.length ? groups.map(([k, cs]) => `<h3 style="margin-top:12px">${esc(k)}</h3><div class="grid">${cs.map(c => `<div class="card ct"><div class="r"><b>${esc(c.name)}</b><button class="ib" data-act="ct" data-id="${esc(c.id)}" aria-label="${esc(c.name)} bearbeiten">✎</button></div>${c.tel ? `<div>${tel(c.tel)}</div>` : ''}${c.tel2 ? `<div>${tel(c.tel2)}</div>` : ''}${c.mail ? `<div>${esc(c.mail)}</div>` : ''}${c.adr ? `<div class="mut" style="white-space:pre-wrap">${esc(c.adr)}</div>` : ''}${c.notiz ? `<div class="mut">${esc(c.notiz)}</div>` : ''}</div>`).join('')}</div>`).join('') : `<p class="empty">${s ? 'Nichts gefunden.' : 'Noch keine Kontakte. Notruf 112 und Polizei 110 sind gute erste Einträge.'}</p>`}`;
}
function ctForm(c) {
  const n = !c;
  c = c || { kat: 'Sonstiges' };
  modal(
    n ? 'Neuer Kontakt' : 'Kontakt bearbeiten',
    fld('Name', inp('name', c.name, 'required placeholder="z. B. Hausarzt Dr. …"')) +
      fld(
        'Kategorie',
        `<select name="kat">${KAT.map(k => `<option ${c.kat === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`
      ) +
      `<div class="two">${fld('Telefon', inp('tel', c.tel, 'type="tel"'))}${fld('2. Telefon', inp('tel2', c.tel2, 'type="tel"'))}</div>` +
      fld('E-Mail', inp('mail', c.mail, 'type="email"')) +
      fld('Adresse', `<textarea name="adr" style="min-height:70px">${esc(c.adr)}</textarea>`) +
      fld('Notiz (z. B. Sprechzeiten)', inp('notiz', c.notiz)),
    fd => {
      if (!g(fd, 'name')) return false;
      put('kontakte', {
        id: c.id,
        name: g(fd, 'name'),
        kat: g(fd, 'kat'),
        tel: g(fd, 'tel'),
        tel2: g(fd, 'tel2'),
        mail: g(fd, 'mail'),
        adr: g(fd, 'adr'),
        notiz: g(fd, 'notiz')
      });
    },
    n ? null : () => del('kontakte', c.id)
  );
}

export function initKontakte() {
  actions({ ctNew: () => ctForm(), ct: (b, id) => ctForm(get('kontakte', id)) });
  $('#main').addEventListener('input', e => {
    if (e.target.id !== 'ksuche') return;
    ui.q = e.target.value;
    render();
  });
}
