// Dialog „Familie“: Namen, Farben, Urlaubsanspruch, Push, „Ich bin“ und Sicherung (herunterladen/einspielen).

// Sicherung: wann zuletzt heruntergeladen (für alle gemeinsam in familie/sicherung)
import { S, app, get, put } from '../core/data.js';
import { close, fld, g, inp, modal } from '../core/dialog.js';
import { actions } from '../core/events.js';
import { render } from '../core/nav.js';
import { PAL, me, pers, persOpts, setMe, userMail } from '../core/personen.js';
import { $, col, dayDiff, esc, isDate, today, uid } from '../core/util.js';
import { COLS } from '../store.js';
import { pushIsOn, pushOff, pushOn, pushPaint, pushProbe, pushSect } from './push.js';
import { widgetCode, widgetSect, widgetSkript, widgetVerbinden } from './widget.js';

const BK_TAGE = 30;
export function backupNote() {
  const b = get('familie', 'sicherung'),
    n = COLS.reduce((x, c) => x + (c === 'familie' ? 0 : S[c].length), 0);
  if (n < 5) return '';
  const age = b && isDate(String(b.am || '').slice(0, 10)) ? dayDiff(String(b.am).slice(0, 10), today()) : null;
  if (age !== null && age < BK_TAGE) return '';
  return `<div class="note bk"><span>${age === null ? 'Es wurde noch keine Sicherung heruntergeladen.' : `Die letzte Sicherung ist ${age} Tage alt${b.von ? ' (' + esc(b.von) + ')' : ''}.`} Eine Sicherungsdatei schützt eure Einträge, falls aus Versehen etwas gelöscht wird.</span><button class="btn s" data-act="backup">Sicherung herunterladen</button></div>`;
}
function famForm() {
  const l = pers();
  modal(
    'Familie',
    `<p class="mut">Namen ändern sich überall im Planer. Die Farben ordnen Termine zu. Der Urlaubsanspruch (Tage pro Jahr beim Arbeitgeber) ist optional. An der Google-Adresse erkennt der Planer, wer ihn gerade benutzt.</p>` +
      l
        .map(
          (p, i) =>
            `<div class="two" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">${fld(`<span class="chip" style="--c:${col(p.col)}">Person ${i + 1}</span>`, inp('n' + i, p.name, i === 0 ? 'required' : 'placeholder="leer lassen zum Entfernen"'))}${fld('Urlaubstage/Jahr', inp('a' + i, p.anspruch ?? '', 'type="number" min="0" max="60" inputmode="numeric"'))}</div>${fld('Google-Adresse (zum Erkennen, mehrere mit Komma)', inp('m' + i, p.mail || '', 'type="text" inputmode="email" autocomplete="off" spellcheck="false" placeholder="name@gmail.com"'))}<label class="cb" style="margin:-4px 0 12px"><input type="checkbox" name="ff${i}" ${p.ferienfrei ? 'checked' : ''}> hat in den Schulferien frei (z. B. Lehrkraft)</label>`
        )
        .join('') +
      fld('Weitere Person (optional)', inp('neu', '', 'placeholder="Name"')) +
      pushSect() +
      widgetSect() +
      (userMail()
        ? ''
        : `<div class="sect"><h3>Ich bin</h3>${fld('Damit dir beim Öffnen nur deine Termine und Erinnerungen angezeigt werden', `<select name="ich">${persOpts(me(), 'Noch nicht gewählt')}</select>`)}</div>`) +
      dataSect(),
    fd => {
      const out = l
        .map((p, i) => ({
          ...p,
          ferienfrei: fd.has('ff' + i),
          name: g(fd, 'n' + i),
          mail: g(fd, 'm' + i),
          anspruch: g(fd, 'a' + i) === '' ? '' : Number(g(fd, 'a' + i))
        }))
        .filter(p => p.name);
      const nn = g(fd, 'neu');
      if (nn)
        out.push({ k: 'p' + uid(), name: nn, col: PAL.find(c => !out.some(p => p.col === c)) || PAL[0], anspruch: '' });
      if (!out.length) return false;
      const ich = g(fd, 'ich');
      if (ich && ich !== me()) setMe(ich);
      put('familie', { id: 'personen', list: out });
    }
  );
}
function dataSect() {
  return `<div class="sect"><h3>Daten</h3><p class="mut">${app.store && app.store.mode === 'firebase' ? 'Eure Daten liegen gemeinsam in Firebase. ' : 'Die Daten liegen nur in diesem Browser. '}Eine Sicherung ist eine Datei mit allen Einträgen, die du später wieder einspielen kannst.</p><div class="acts" style="justify-content:flex-start"><button type="button" class="btn g s" data-x="export">Sicherung herunterladen</button><label class="btn g s" style="display:inline-flex;align-items:center">Sicherung einspielen<input type="file" accept="application/json,.json" data-x="import" hidden></label>${app.store && app.store.mode === 'firebase' && app.store.user ? '<button type="button" class="btn g s" data-x="logout">Abmelden</button>' : ''}</div><p class="mut" id="xmsg" role="status"></p></div>`;
}
function exportData() {
  const me = (app.store && app.store.user && (app.store.user.displayName || app.store.user.email)) || '';
  put('familie', { id: 'sicherung', am: new Date().toISOString(), von: me ? String(me).split(' ')[0] : '' });
  const data = { app: 'familienplaner', version: 1, exportiert: new Date().toISOString(), daten: {} };
  COLS.forEach(c => {
    data.daten[c] = S[c];
  });
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `familienplaner-${today()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function importData(file) {
  const j = JSON.parse(await file.text()),
    d = j.daten || j;
  let n = 0;
  for (const c of COLS) {
    if (!Array.isArray(d[c])) continue;
    for (const o of d[c]) {
      if (o && typeof o === 'object' && o.id) {
        await put(c, o, true);
        n++;
      }
    }
  }
  render();
  return n;
}
export function initFamilie() {
  actions({
    fam: () => famForm(),
    backup: () => {
      exportData();
      render();
    }
  });

  $('#mb').addEventListener('click', async e => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const x = b.dataset.x;
    if (x === 'export') exportData();
    if (x === 'pushAn') pushOn();
    if (x === 'pushAus') pushOff().then(pushPaint);
    if (x === 'pushProbe') pushProbe();
    if (x === 'wgSkript') widgetSkript();
    if (x === 'wgCode') widgetCode();
    if (x === 'wgVerbinden') widgetVerbinden();
    if (x === 'logout') {
      close();
      if (pushIsOn()) await pushOff();
      app.store && app.store.logout && app.store.logout();
    }
  });
  $('#mb').addEventListener('change', async e => {
    const i = e.target;
    if (i.dataset.x !== 'import' || !i.files[0]) return;
    const m = $('#xmsg');
    try {
      const n = await importData(i.files[0]);
      m.textContent = n + ' Einträge eingespielt.';
    } catch (err) {
      m.textContent = 'Die Datei konnte nicht gelesen werden.';
    }
    i.value = '';
  });

  /* ---------- Push-Nachrichten aufs Handy ---------- */
  // Jedes Gerät, auf dem Push eingeschaltet ist, legt in Firestore unter push/<geraet> seine Kennung (Token)
  // von Firebase Cloud Messaging und die Person ab. Verschickt wird von GitHub aus (push/send.mjs, alle 15 Minuten).

  $('#fam').addEventListener('click', famForm);

  /* ---------- Handy: Leiste unten, „Mehr“ und Plus-Knopf ---------- */
}
