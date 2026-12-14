// Navigation: Bereiche, Neuzeichnen, Adresse (#bereich), Handy-Leiste unten, Plus-Knopf und „Mehr“.
import { famForm } from '../features/familie.js';
import { ukForm } from '../features/unterkuenfte.js';
import { vEinkauf } from '../views/einkauf.js';
import { vEssen } from '../views/essen.js';
import { vKalender } from '../views/kalender.js';
import { vKontakte } from '../views/kontakte.js';
import { noteForm, remForm, vMerk } from '../views/merkzettel.js';
import { vUeb } from '../views/uebersicht.js';
import { tlFix, vUrlaub } from '../views/urlaub.js';
import { app, status } from './data.js';
import { actions } from './events.js';
import { evForm } from './termine.js';
import { ui } from './ui.js';
import { $, esc, today } from './util.js';

const TABS = [
  ['uebersicht', 'Übersicht'],
  ['kalender', 'Kalender'],
  ['urlaub', 'Urlaub'],
  ['essen', 'Essensplan'],
  ['einkauf', 'Einkauf'],
  ['merkzettel', 'Erinnerungen & Notizen'],
  ['kontakte', 'Kontakte']
];
function vLogin() {
  const u = app.store && app.store.user;
  if (app.state === 'denied')
    return `<section class="card login"><h2>Kein Zugriff</h2><p>Das Konto ${esc((u && u.email) || '')} ist für diesen Planer noch nicht freigeschaltet. Bitte Christian, die Adresse in den Firestore-Regeln einzutragen (siehe README).</p><button class="btn" data-act="logout">Mit anderem Konto anmelden</button></section>`;
  return `<section class="card login"><h2>Familienplaner</h2><p>Melde dich mit deinem Google-Konto an. Danach siehst du alle Termine, Listen und Pläne der Familie.</p><button class="btn" data-act="login">Mit Google anmelden</button></section>`;
}
const V = {
  uebersicht: vUeb,
  kalender: vKalender,
  urlaub: vUrlaub,
  essen: vEssen,
  einkauf: vEinkauf,
  merkzettel: vMerk,
  kontakte: vKontakte
};
export function render() {
  $('#nav').innerHTML = TABS.map(
    ([k, l]) =>
      `<a href="#${k}" class="${k === ui.tab ? 'on' : ''}" ${k === ui.tab ? 'aria-current="page"' : ''}>${l}</a>`
  ).join('');
  const m = $('#main'),
    a = document.activeElement;
  let keep = null;
  if (a && a.id && m.contains(a)) keep = { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd };
  m.innerHTML = app.state === 'login' || app.state === 'denied' ? vLogin() : V[ui.tab]();
  if (keep) {
    const n = document.getElementById(keep.id);
    if (n) {
      if ((n.tagName === 'INPUT' && n.type !== 'checkbox') || n.tagName === 'TEXTAREA') n.value = keep.v;
      n.focus({ preventScroll: true });
      try {
        n.setSelectionRange(keep.s, keep.e);
      } catch (_) {}
    }
  }
  tlFix();
}
export function route() {
  let h = location.hash.slice(1);
  if (h === 'termine') h = 'kalender';
  ui.tab = V[h] ? h : 'uebersicht';
  render();
  bnav();
  window.scrollTo(0, 0);
}
// Nur bei echter Breitenänderung neu zeichnen: Auf dem Handy löst schon das Ein- und Ausblenden der
// Adressleiste beim Wischen ein resize aus, und ein Neuzeichnen würde die Wischbewegung abbrechen.
let rz;
let rzW = innerWidth;
export const go = h => {
  if (location.hash === '#' + h) route();
  else location.hash = h;
};

const BNAV = [
  ['uebersicht', 'Heute'],
  ['kalender', 'Kalender'],
  ['essen', 'Essen'],
  ['einkauf', 'Einkauf']
];
const MEHR = [
  ['urlaub', 'Urlaub'],
  ['merkzettel', 'Erinnerungen & Notizen'],
  ['kontakte', 'Kontakte']
];
function bnav() {
  const more = MEHR.some(([k]) => k === ui.tab);
  $('#bnav').innerHTML =
    BNAV.map(
      ([k, l]) =>
        `<a href="#${k}" class="${k === ui.tab ? 'on' : ''}" ${k === ui.tab ? 'aria-current="page"' : ''}><span>${l}</span></a>`
    ).join('') +
    `<button type="button" data-pop="mehr" class="${more ? 'on' : ''}" aria-expanded="false"><span>${more ? esc((MEHR.find(([k]) => k === ui.tab) || [])[1] || 'Mehr').split(' ')[0] : 'Mehr'}</span></button>`;
}
function popOpen(kind) {
  const p = $('#pop');
  p.innerHTML =
    kind === 'neu'
      ? `<b>Neu anlegen</b><button data-new="ev">Termin</button><button data-new="shop">Artikel auf den Einkaufszettel</button><button data-new="rem">Erinnerung</button><button data-new="note">Notiz</button><button data-new="uk">Unterkunft merken</button>`
      : `<b>Mehr</b>${MEHR.map(([k, l]) => `<a href="#${k}" class="${k === ui.tab ? 'on' : ''}">${l}</a>`).join('')}<button data-new="fam">Familie & Sicherung</button>`;
  p.className = 'pop ' + kind;
  p.hidden = false;
  $('#fab').setAttribute('aria-expanded', kind === 'neu');
  const f = p.querySelector('a,button');
  f && f.focus();
}
function popClose() {
  const p = $('#pop');
  if (p.hidden) return;
  p.hidden = true;
  $('#fab').setAttribute('aria-expanded', 'false');
}
export function initNav() {
  actions({
    login: () => app.store && app.store.login && app.store.login().catch(() => status('Anmeldung abgebrochen')),
    logout: () => app.store && app.store.logout && app.store.logout(),
    // Personenfilter (Kalender, Übersicht)
    flt: (b, id, k) => {
      ui.flt = k;
      render();
    }
  });

  // Beschriftet Tabellenzellen für die gestapelte Handy-Ansicht.
  new MutationObserver(() => {
    for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0,
        p = c;
      while ((p = p.previousElementSibling)) i += p.colSpan;
      c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
    }
  }).observe(document, { childList: true, subtree: true });
  addEventListener('hashchange', route);
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (innerWidth === rzW) return;
      rzW = innerWidth;
      if (ui.tab === 'urlaub') render();
    }, 200);
  });
  $('#fab').addEventListener('click', e => {
    e.stopPropagation();
    const p = $('#pop');
    if (!p.hidden && p.classList.contains('neu')) popClose();
    else popOpen('neu');
  });
  $('#bnav').addEventListener('click', e => {
    const b = e.target.closest('[data-pop]');
    if (!b) return;
    e.stopPropagation();
    const p = $('#pop');
    if (!p.hidden && p.classList.contains('mehr')) popClose();
    else popOpen('mehr');
  });
  $('#pop').addEventListener('click', e => {
    const b = e.target.closest('[data-new],a');
    if (!b) return;
    popClose();
    const n = b.dataset.new;
    if (n === 'ev') evForm(null, ui.tab === 'kalender' ? ui.sel : today());
    else if (n === 'rem') remForm();
    else if (n === 'note') noteForm();
    else if (n === 'fam') famForm();
    else if (n === 'uk') ukForm(null);
    else if (n === 'shop') {
      go('einkauf');
      setTimeout(() => {
        const i = $('#neu-einkauf');
        i && i.focus();
      }, 60);
    }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#pop')) popClose();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') popClose();
  });
  addEventListener('hashchange', popClose);

  /* ---------- Start ---------- */
}
