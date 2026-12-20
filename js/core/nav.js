// Navigation: Bereiche, Neuzeichnen, Adresse (#bereich), Handy-Leiste unten und Plus-Menü.

// Bereiche: [Adresse, Name, Gruppe]. Gruppe 1 = Hauptbereiche (Handy: untere Leiste), 2 = weitere (Handy: unter „Mehr“).
import { ukForm } from '../features/unterkuenfte.js';
import { vEinkauf } from '../views/einkauf.js';
import { mealForm, vEssen } from '../views/essen.js';
import { bdForm, vGeburtstage } from '../views/geburtstage.js';
import { vKalender } from '../views/kalender.js';
import { vKontakte } from '../views/kontakte.js';
import { vMehr } from '../views/mehr.js';
import { noteForm, remForm, vErinnerungen, vNotizen } from '../views/merkzettel.js';
import { auForm, tlFix, tripNew, vUrlaub } from '../views/urlaub.js';
import { vWoche } from '../views/woche.js';
import { app, status } from './data.js';
import { actions } from './events.js';
import { evForm } from './termine.js';
import { ui } from './ui.js';
import { $, esc, today } from './util.js';

const TABS = [
  ['woche', 'Woche', 1],
  ['monat', 'Monat', 1],
  ['urlaub', 'Urlaub', 1],
  ['essen', 'Essen', 2],
  ['einkauf', 'Einkauf', 2],
  ['erinnerungen', 'Erinnerungen', 2],
  ['notizen', 'Notizen', 2],
  ['geburtstage', 'Geburtstage', 2],
  ['kontakte', 'Kontakte', 2]
];
// Frühere Adressen (Lesezeichen, Push-Nachrichten) führen weiter zum passenden Bereich.
const ALIAS = { geburtstag: 'geburtstage', uebersicht: 'woche', kalender: 'monat', termine: 'monat', merkzettel: 'erinnerungen' };
function vLogin() {
  const u = app.store && app.store.user;
  if (app.state === 'denied')
    return `<section class="card login"><h2>Kein Zugriff</h2><p>Das Konto ${esc((u && u.email) || '')} ist für diesen Planer noch nicht freigeschaltet. Bitte Christian, die Adresse in den Firestore-Regeln einzutragen (siehe README).</p><button class="btn" data-act="logout">Mit anderem Konto anmelden</button></section>`;
  return `<section class="card login"><h2>Familienplaner</h2><p>Melde dich mit deinem Google-Konto an. Danach siehst du alle Termine, Listen und Pläne der Familie.</p><button class="btn" data-act="login">Mit Google anmelden</button></section>`;
}
const V = {
  woche: vWoche,
  monat: vKalender,
  urlaub: vUrlaub,
  essen: vEssen,
  einkauf: vEinkauf,
  erinnerungen: vErinnerungen,
  notizen: vNotizen,
  geburtstage: vGeburtstage,
  kontakte: vKontakte,
  mehr: vMehr
};
export function render() {
  $('#nav').innerHTML = TABS.map(
    ([k, l, gr], i) =>
      `${gr === 2 && TABS[i - 1][2] === 1 ? '<span class="nsep" aria-hidden="true"></span>' : ''}<a href="#${k}" class="${k === ui.tab ? 'on' : ''}" ${k === ui.tab ? 'aria-current="page"' : ''}>${l}</a>`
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
  h = ALIAS[h] || h;
  ui.tab = V[h] ? h : 'woche';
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

// Handy: untere Leiste mit den Hauptbereichen und „Mehr“
function bnav() {
  const more = !TABS.some(([k, , gr]) => k === ui.tab && gr === 1);
  $('#bnav').innerHTML =
    TABS.filter(([, , gr]) => gr === 1)
      .map(
        ([k, l]) =>
          `<a href="#${k}" class="${k === ui.tab ? 'on' : ''}" ${k === ui.tab ? 'aria-current="page"' : ''}><span>${l}</span></a>`
      )
      .join('') +
    `<a href="#mehr" class="${more ? 'on' : ''}" ${ui.tab === 'mehr' ? 'aria-current="page"' : ''}><span>Mehr</span></a>`;
}
// Plus: Menü „Neu anlegen“ (Handy: runder Knopf unten, Computer: „+ Neu“ oben)
const NEU = [
  ['ev', 'Termin'],
  ['meal', 'Mittagessen'],
  ['shop', 'Artikel auf den Einkaufszettel'],
  ['rem', 'Erinnerung'],
  ['note', 'Notiz'],
  ['bd', 'Geburtstag'],
  ['trip', 'Reise planen'],
  ['au', 'Urlaub beim Arbeitgeber'],
  ['uk', 'Unterkunft merken']
];
function popOpen(btn) {
  const p = $('#pop');
  p.innerHTML = `<b>Neu anlegen</b>${NEU.map(([k, l]) => `<button type="button" data-new="${k}">${l}</button>`).join('')}`;
  p.className = 'pop neu' + (btn.id === 'neu' ? ' top' : '');
  p.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  const f = p.querySelector('button');
  f && f.focus();
}
function popClose() {
  const p = $('#pop');
  if (p.hidden) return;
  p.hidden = true;
  $('#fab').setAttribute('aria-expanded', 'false');
  $('#neu').setAttribute('aria-expanded', 'false');
}
export function initNav() {
  actions({
    login: () => app.store && app.store.login && app.store.login().catch(() => status('Anmeldung abgebrochen')),
    logout: () => app.store && app.store.logout && app.store.logout(),
    // Personenfilter (Woche, Monat)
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
  for (const id of ['#fab', '#neu'])
    $(id).addEventListener('click', e => {
      e.stopPropagation();
      if ($('#pop').hidden) popOpen(e.currentTarget);
      else popClose();
    });
  $('#pop').addEventListener('click', e => {
    const b = e.target.closest('[data-new]');
    if (!b) return;
    popClose();
    const n = b.dataset.new,
      day = ui.tab === 'woche' || ui.tab === 'monat' ? ui.sel : today();
    if (n === 'ev') evForm(null, day);
    else if (n === 'meal') mealForm(day);
    else if (n === 'rem') remForm();
    else if (n === 'note') noteForm();
    else if (n === 'bd') bdForm();
    else if (n === 'trip') tripNew();
    else if (n === 'au') auForm(null, { von: day, bis: day });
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
}
