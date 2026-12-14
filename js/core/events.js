// Klicks und Formulare im Inhaltsbereich (#main).
// Jedes Modul meldet in seiner init-Funktion an, was es kann:
//   actions({ name: (knopf, id, k) => … })   für <button data-act="name" data-id="…" data-k="…">
//   forms({ name: (form, text, daten) => … }) für <form class="add" data-form="name"> mit Eingabefeld name="t"
// So steht die Bedienung eines Bereichs bei seiner Ansicht, und neue Bereiche brauchen hier keine Änderung.
import { $ } from './util.js';

const ACTIONS = {},
  FORMS = {};
const register = (into, map) => {
  for (const [k, f] of Object.entries(map)) {
    if (into[k]) throw new Error('Doppelt angemeldet: ' + k);
    into[k] = f;
  }
};
export const actions = map => register(ACTIONS, map);
export const forms = map => register(FORMS, map);

// Auch außerhalb von #main nutzbar (z. B. im Fenster „Mein Tag“).
function runAction(b) {
  const f = ACTIONS[b.dataset.act];
  if (f) f(b, b.dataset.id, b.dataset.k);
  return !!f;
}

export function initEvents() {
  const M = $('#main');
  M.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) runAction(b);
  });
  // Kurze Eingabezeilen („Dazu“): Text in name="t", danach Feld leeren und wieder hineinsetzen.
  M.addEventListener('submit', e => {
    const f = e.target;
    e.preventDefault();
    const fd = new FormData(f),
      t = String(fd.get('t') || '').trim();
    if (!t) return;
    const ti = f.querySelector('input[name=t]');
    ti.value = '';
    ti.focus();
    const h = FORMS[f.dataset.form];
    if (h) h(f, t, fd);
  });
}
