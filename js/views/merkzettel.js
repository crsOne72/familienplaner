// Bereich Erinnerungen & Notizen mit ihren Dialogen.
import { S, del, get, put } from '../core/data.js';
import { fld, g, inp, modal } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { chips, persOpts } from '../core/personen.js';
import { esc, fmt, isDate, today } from '../core/util.js';
import { pushOk } from '../features/push.js';

export const byF = (a, b) => (a.faellig || '9999').localeCompare(b.faellig || '9999');
export const remHtml = r => {
  const t = today(),
    late = !r.erledigt && isDate(r.faellig) && r.faellig < t;
  return `<div class="item"><button class="chk${r.erledigt ? ' on' : ''}" data-act="rem" data-id="${esc(r.id)}" aria-label="${r.erledigt ? 'Wieder öffnen' : 'Erledigt'}">${r.erledigt ? '✓' : ''}</button><span class="grow"><span class="${r.erledigt ? 'done' : ''}">${esc(r.text)}</span><br><span class="mut ${late ? 'late' : ''}">${isDate(r.faellig) ? (late ? 'überfällig seit ' : r.faellig === t ? 'heute · ' : 'bis ') + fmt(r.faellig) + (r.zeit ? ', ' + esc(r.zeit) : '') : 'ohne Datum'}</span> ${chips(r.wer ? [r.wer] : [])}</span><button class="ib" data-act="remEdit" data-id="${esc(r.id)}" aria-label="Bearbeiten">✎</button></div>`;
};
export function vMerk() {
  const o = S.erinnerungen.filter(r => !r.erledigt).sort(byF),
    d = S.erinnerungen.filter(r => r.erledigt);
  const ns = [...S.notizen].sort(
    (a, b) => (b.angeheftet ? 1 : 0) - (a.angeheftet ? 1 : 0) || (b.ts || 0) - (a.ts || 0)
  );
  return `<h2>Erinnerungen & Notizen</h2><div class="split even"><section class="card"><div class="bar"><h3 class="sp" style="margin:0">Wichtige Erinnerungen</h3><button class="btn s" data-act="remNew">+ Erinnerung</button></div>
  <div class="list">${o.length ? o.map(remHtml).join('') : '<p class="empty">Keine offenen Erinnerungen.</p>'}</div>${d.length ? `<details><summary>Erledigt (${d.length})</summary><div class="list">${d.map(remHtml).join('')}</div><button class="btn g s" data-act="remClear">Erledigte löschen</button></details>` : ''}</section>
  <section><div class="bar"><h3 class="sp" style="margin:0">Notizen</h3><button class="btn s" data-act="noteNew">+ Notiz</button></div><div class="grid">${ns.length ? ns.map(n => `<button class="card nt" data-act="note" data-id="${esc(n.id)}"><b>${n.angeheftet ? '<span class="tag">angeheftet</span> ' : ''}${esc(n.titel || 'Notiz')}</b><p>${esc((n.text || '').slice(0, 280))}${(n.text || '').length > 280 ? ' …' : ''}</p></button>`).join('') : '<p class="empty">Noch keine Notizen. Gut für WLAN-Passwort, Müllabfuhr-Tage, Ideen fürs Wochenende.</p>'}</div></section></div>`;
}

// Zeitleiste: ein langer, seitwärts scrollbarer Streifen; die Namensspalte bleibt stehen.
// tlD = Scrollposition in Tagen ab Streifenbeginn (null: zu tlS springen).
export function remForm(r) {
  const n = !r;
  r = r || {};
  modal(
    n ? 'Neue Erinnerung' : 'Erinnerung bearbeiten',
    fld('Woran erinnern?', inp('text', r.text, 'required placeholder="z. B. Kfz-Versicherung kündigen"')) +
      `<div class="two">${fld('Fällig am', inp('faellig', r.faellig, 'type="date"'))}${fld('Für wen?', `<select name="wer">${persOpts(r.wer || '')}</select>`)}</div>` +
      (pushOk() ? fld('Uhrzeit der Push-Nachricht (leer = 8 Uhr)', inp('zeit', r.zeit, 'type="time"')) : ''),
    fd => {
      if (!g(fd, 'text')) return false;
      put('erinnerungen', {
        ...r,
        text: g(fd, 'text'),
        faellig: g(fd, 'faellig'),
        zeit: fd.has('zeit') ? g(fd, 'zeit') : r.zeit || '',
        wer: g(fd, 'wer'),
        erledigt: !!r.erledigt
      });
    },
    n ? null : () => del('erinnerungen', r.id)
  );
}
export function noteForm(x) {
  const n = !x;
  x = x || {};
  modal(
    n ? 'Neue Notiz' : 'Notiz bearbeiten',
    fld('Titel', inp('titel', x.titel)) +
      fld('Text', `<textarea name="text" rows="8">${esc(x.text)}</textarea>`) +
      `<label class="cb"><input type="checkbox" name="pin" ${x.angeheftet ? 'checked' : ''}> auf der Übersicht anheften</label>`,
    fd => {
      if (!g(fd, 'titel') && !g(fd, 'text')) return false;
      put('notizen', {
        ...x,
        titel: g(fd, 'titel'),
        text: String(fd.get('text') || ''),
        angeheftet: fd.has('pin'),
        ts: Date.now()
      });
    },
    n ? null : () => del('notizen', x.id)
  );
}

export function initMerkzettel() {
  actions({
    rem: (b, id) => {
      const r = get('erinnerungen', id);
      r && put('erinnerungen', { ...r, erledigt: !r.erledigt });
    },
    remEdit: (b, id) => remForm(get('erinnerungen', id)),
    remNew: () => remForm(),
    remClear: () => S.erinnerungen.filter(r => r.erledigt).forEach(r => del('erinnerungen', r.id)),
    noteNew: () => noteForm(),
    note: (b, id) => noteForm(get('notizen', id))
  });
}
