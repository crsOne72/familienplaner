// Der eine Dialog (#ov) für alle Formulare, Eingabe-Bausteine und kurze Hinweise nach dem Kopieren.
import { render } from './nav.js';
import { ui } from './ui.js';
import { $, esc } from './util.js';

export let cur = null;
export function modal(title, body, onSave, onDel, delLabel) {
  $('#mt').textContent = title;
  $('#mb').innerHTML = body;
  const d = $('#mdel');
  d.hidden = !onDel;
  d.textContent = delLabel || 'Löschen';
  d.dataset.arm = '';
  cur = { onSave, onDel };
  $('#ov').classList.add('on');
  setTimeout(() => {
    const f = $('#mb').querySelector('input:not([type=checkbox]),textarea');
    f && f.focus();
  }, 30);
}
export function close() {
  $('#ov').classList.remove('on');
  cur = null;
}
export const fld = (l, inner) => `<label class="fld"><span>${l}</span>${inner}</label>`;
export const inp = (n, v, ex = '') => `<input name="${n}" value="${esc(v)}" ${ex}>`;
export const g = (fd, k) => String(fd.get(k) || '').trim();

// Push vor einem Termin: Minuten vorher, 'vortag' = am Vortag um 18 Uhr. Ganztägig: um 8 Uhr am Tag (außer „am Vortag“).
let fT;
const flash = t => {
  ui.cpyMsg = t;
  render();
  clearTimeout(fT);
  fT = setTimeout(() => {
    ui.cpyMsg = '';
    render();
  }, 3500);
};
export const copy = (txt, ok) => {
  try {
    navigator.clipboard.writeText(txt).then(
      () => flash(ok),
      () => flash('Kopieren nicht möglich.')
    );
  } catch (_) {
    flash('Kopieren nicht möglich.');
  }
};
export function initDialog() {
  $('#mx').addEventListener('click', close);
  $('#ov').addEventListener('click', e => {
    if (e.target.id === 'ov') close();
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && cur) close();
  });
  $('#mdel').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.arm) {
      b.dataset.arm = '1';
      b.textContent = 'Wirklich löschen?';
      return;
    }
    cur && cur.onDel && cur.onDel();
    close();
  });
  $('#mf').addEventListener('submit', e => {
    e.preventDefault();
    if (!cur) return;
    const fd = new FormData(e.target);
    if (cur.onSave(fd) !== false) close();
  });
}
