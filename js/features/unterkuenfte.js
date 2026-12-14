// Unterkünfte je Reise: Links sammeln, abstimmen, kommentieren, Buchung mit Anhängen festhalten.

// Sammlung „unterkuenfte“, ein Dokument pro Unterkunft, verknüpft über „reise“ mit einer Reise (urlaub).
// status: idee | gebucht | verworfen. stimmen {person: 1|-1|0}, kommentare {id: {wer,text,ts}} (als Objekte,
// damit gleichzeitige Stimmen und Kommentare per Teil-Änderung zusammengeführt werden statt sich zu überschreiben).
// buchung {ein,einZeit,aus,ausZeit,adresse,nr,preis,bezahlt,storno,rest,kontakt,link,notiz,dateien[{id,name,typ,groesse}]}
import { S, app, del, fail, get, loaded, put, setLocal } from '../core/data.js';
import { copy, cur, fld, g, inp, modal } from '../core/dialog.js';
import { actions, forms } from '../core/events.js';
import { go, render } from '../core/nav.js';
import { me, pName, pOf, pers } from '../core/personen.js';
import { TRIPCOL, fOK, tripCol } from '../core/termine.js';
import { ui } from '../core/ui.js';
import { $, addD, dayDiff, ds, endOf, esc, euro, fmt, fmtK, isDate, pad, pd, today, uid } from '../core/util.js';
import { deepMerge } from '../store.js';
import { posten, showTrip, tripMut } from '../views/urlaub.js';
import { hiClose, hiPaint, hiWho } from './meintag.js';

const PLAT = [
  [/booking\.com|^bkng\./, 'Booking.com'],
  [/fewo-direkt|vrbo|homeaway|abritel|hmwy\.onelink|^vrbo\./, 'Fewo-direkt'],
  [/airbnb\.|abnb\.me/, 'Airbnb'],
  [/hometogo/, 'HomeToGo'],
  [/holidu/, 'Holidu'],
  [/traum-ferienwohnungen/, 'Traum-Ferienwohnungen'],
  [/e-domizil/, 'e-domizil'],
  [/novasol/, 'Novasol'],
  [/interhome/, 'Interhome'],
  [/belvilla/, 'Belvilla'],
  [/expedia/, 'Expedia'],
  [/hotels\.com/, 'Hotels.com'],
  [/check24/, 'Check24'],
  [/holidaycheck/, 'HolidayCheck'],
  [/tui\./, 'TUI'],
  [/google\./, 'Google']
];
const urlIn = s => {
  const m = String(s || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;!?]+$/, '') : '';
};
const hostOf = u => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch (_) {
    return '';
  }
};
const platOf = u => {
  const h = hostOf(u);
  if (!h) return '';
  const p = PLAT.find(([r]) => r.test(h));
  return p ? p[1] : h;
};
// Zeitraum steht bei Booking, Airbnb und Fewo-direkt oft im Link selbst.
function linkInfo(u) {
  const o = { plattform: platOf(u) };
  let q;
  try {
    q = new URL(u).searchParams;
  } catch (_) {
    return o;
  }
  const pick = ks => {
    for (const k of ks) {
      const v = q.get(k);
      if (isDate(v)) return v;
    }
    return '';
  };
  o.anreise = pick(['checkin', 'check_in', 'checkIn', 'startDate', 'arrival', 'chkin', 'd1', 'start_date']);
  o.abreise = pick(['checkout', 'check_out', 'checkOut', 'endDate', 'departure', 'chkout', 'd2', 'end_date']);
  if (!o.anreise && q.get('checkin_year'))
    o.anreise = `${q.get('checkin_year')}-${pad(q.get('checkin_month'))}-${pad(q.get('checkin_monthday'))}`;
  if (!o.abreise && q.get('checkout_year'))
    o.abreise = `${q.get('checkout_year')}-${pad(q.get('checkout_month'))}-${pad(q.get('checkout_monthday'))}`;
  if (!isDate(o.anreise)) o.anreise = '';
  if (!isDate(o.abreise)) o.abreise = '';
  return o;
}
// Titel aus geteiltem Text: alles außer dem Link und typischen Floskeln der Apps.
// Einladungen und Buchungsbestätigungen aus den Apps: Der Text ist kein Name, deutet aber auf eine schon gebuchte Unterkunft.
const INVITE =
  /(hat mit dir|mit dir geteilt|einladung|eingeladen|invited you|shared .*(trip|details)|buchungsbestätigung|bestätigungsnummer|reservierung|bevorstehende[nr]? reise|your (upcoming )?(trip|booking|reservation))/i;
const titleIn = (t, u) =>
  INVITE.test(t || '')
    ? ''
    : String(t || '')
        .replace(u || '@@', '')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/^[^:]{0,70}(gefunden|schau|sieh|check out|look at|anschauen|ansehen)[^:]*:\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
// Vorschau (Titel, Bild) über den freien Dienst microlink.io: Die Portale erlauben kein direktes Auslesen im Browser.
// Es wird nur der Link der Unterkunft übertragen. Klappt es nicht, bleiben die Felder einfach zum Selbstausfüllen.
async function linkPreview(u) {
  if (!u) return null;
  const ac = new AbortController(),
    t = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(u), { signal: ac.signal });
    const j = await r.json();
    if (j.status !== 'success' || !j.data) return null;
    const d = j.data;
    return {
      titel: String(d.title || '').slice(0, 140),
      bild: (d.image && d.image.url) || '',
      beschreibung: String(d.description || '').slice(0, 300),
      url: d.url || u
    };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(t);
  }
}
// Vorschau-Titel aufräumen: Zusätze der Portale weg, Ort herauslesen (z. B. Airbnb „Wohnung in Bremen · ★4,9 · 1 Schlafzimmer“).
const badTitle = t =>
  !t ||
  /^(vrbo|fewo-?direkt|airbnb|booking\.com|hometogo|app store|google play|onelink|redirect|loading|just a moment|access denied|attention required|error|404)\b/i.test(
    t
  ) ||
  INVITE.test(t);
const cleanTitle = t =>
  String(t || '')
    .replace(/\s*[|–-]\s*(airbnb|booking\.com|fewo-?direkt|vrbo|hometogo|holidu)\b.*$/i, '')
    .replace(/\s*\((aktualisierte|updated) .*\)\s*$/i, '')
    .replace(/\s*[–-]\s*(aktualisierte|updated) preise.*$/i, '')
    .trim();
const nameOf = t =>
  cleanTitle(t)
    .split(/\s+·\s+/)[0]
    .trim();
function ortOf(t) {
  t = cleanTitle(t);
  const a = t.split(/\s+·\s+/)[0],
    m = a.match(/\b(?:in|im|bei|am)\s+([A-ZÄÖÜ][\wÄÖÜäöüß.' -]{1,40})$/);
  if (m) return m[1].trim();
  const c = a.split(',');
  return c.length > 1 ? c[c.length - 1].trim().replace(/^\d{4,5}\s+/, '') : '';
}
// Gleich im Dialog: Name, Ort und Bild holen, solange die Felder leer sind.
async function ukFormPreview(u) {
  const f = $('#mf'),
    h = $('#ukhint');
  if (!f || !h) return;
  const pl = platOf(u);
  h.textContent = `Erkannt: ${pl}. Name und Bild werden geholt …`;
  const p = await linkPreview(u);
  const g = $('#mf');
  if (!g || !g.elements.url || urlIn(g.elements.url.value) !== u) return;
  const hh = $('#ukhint');
  if (!p || (badTitle(p.titel) && !p.bild)) {
    hh.textContent = `${pl} lässt sich gerade nicht automatisch auslesen. Bitte Name, Ort und Preis selbst eintragen.`;
    return;
  }
  const nm = badTitle(p.titel) ? '' : nameOf(p.titel),
    ort = badTitle(p.titel) ? '' : ortOf(p.titel);
  if (nm && !g.elements.titel.value) g.elements.titel.value = nm;
  if (ort && !g.elements.ort.value) g.elements.ort.value = ort;
  if (p.bild && g.elements.bild) g.elements.bild.value = p.bild;
  hh.innerHTML = `${p.bild && safeUrl(p.bild) ? `<img class="ukprev" src="${esc(p.bild)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}Übernommen von ${esc(pl)}: ${[nm && 'Name', ort && 'Ort', p.bild && 'Bild'].filter(Boolean).join(', ') || 'nichts'}. Den Preis zeigt ${esc(pl)} nicht öffentlich an, bitte selbst eintragen.`;
}
async function ukPreview(id) {
  const x = get('unterkuenfte', id);
  if (!x || !x.url) return;
  const p = await linkPreview(x.url);
  if (!p) return;
  const cur = get('unterkuenfte', id);
  if (!cur) return;
  const part = { vorschau: today() };
  const generic = !cur.titel || cur.titel === cur.plattform || INVITE.test(cur.titel),
    bad = badTitle(p.titel);
  if (p.titel && !bad && generic) part.titel = nameOf(p.titel);
  if (!bad && !cur.ort && ortOf(p.titel)) part.ort = ortOf(p.titel);
  if (p.bild && !cur.bild) part.bild = p.bild;
  if (p.url && p.url !== cur.url) {
    const li = linkInfo(p.url);
    if (!cur.anreise && li.anreise) {
      part.anreise = li.anreise;
      part.abreise = li.abreise;
    }
  }
  ukMerge(id, part);
}
const UKS = () => S.unterkuenfte;
export const ukOf = rid => UKS().filter(x => x.reise === rid);
const ukMerge = (id, part) => {
  const o = get('unterkuenfte', id);
  if (!o) return;
  setLocal('unterkuenfte', id, deepMerge(o, part));
  render();
  if (app.store && app.store.merge) app.store.merge('unterkuenfte', id, part).catch(fail);
  else put('unterkuenfte', get('unterkuenfte', id));
};
const nights = (a, b) => (isDate(a) && isDate(b) && b > a ? dayDiff(a, b) : 0);
const votes = x => Object.entries(x.stimmen || {}).filter(([k, v]) => v && pOf(k));
const score = x => votes(x).reduce((s, [, v]) => s + v, 0);
const koms = x =>
  Object.entries(x.kommentare || {})
    .filter(([, c]) => c && c.text)
    .map(([id, c]) => ({ ...c, id }))
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
const ukPlat = x => (x.url && PLAT.some(([r]) => r.test(hostOf(x.url))) ? platOf(x.url) : '') || x.plattform || '';
export const ukName = x =>
  (x.titel && !INVITE.test(x.titel) ? x.titel : '') ||
  x.ort ||
  (ukPlat(x) ? 'Unterkunft bei ' + ukPlat(x) : 'Unterkunft');
const priceTxt = (x, n) => {
  const p = Number(x.preis);
  if (!p) return '';
  if (x.preisArt === 'nacht') return `${euro(p)} pro Nacht${n ? ' · ' + euro(p * n) + ' gesamt' : ''}`;
  return `${euro(p)} gesamt${n ? ' · ' + euro(p / n) + ' pro Nacht' : ''}`;
};
const mapsUrl = a => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a);
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
let ukOpen = new Set();
function ukIdea(x, u) {
  const id = esc(x.id),
    n = nights(x.anreise, x.abreise),
    k = me(),
    my = (x.stimmen || {})[k] || 0,
    vs = votes(x),
    ks = koms(x),
    open = ukOpen.has(x.id),
    url = safeUrl(x.url),
    img = safeUrl(x.bild);
  const yes = vs.filter(([, v]) => v > 0).map(([p]) => pName(p)),
    no = vs.filter(([, v]) => v < 0).map(([p]) => pName(p));
  const out = u && isDate(u.von) && isDate(x.anreise) && (x.anreise < u.von || (x.abreise || x.anreise) > endOf(u));
  return `<article class="uk${x.status === 'verworfen' ? ' off' : ''}">
  <a class="ukimg" ${url ? `href="${esc(url)}" target="_blank" rel="noopener"` : ''} aria-label="${esc(ukName(x))} öffnen">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span>${esc(ukPlat(x) || 'Link')}</span></a>
  <div class="ukb"><div class="ukt"><b>${esc(ukName(x))}</b>${ukPlat(x) ? `<span class="plat">${esc(ukPlat(x))}</span>` : ''}</div>
  <div class="mut">${[x.ort && x.titel ? esc(x.ort) : '', isDate(x.anreise) ? `${fmtK(x.anreise)} – ${isDate(x.abreise) ? fmtK(x.abreise) : '?'}${n ? ` · ${n} ${n === 1 ? 'Nacht' : 'Nächte'}` : ''}` : '', priceTxt(x, n)].filter(Boolean).join(' · ')}</div>
  ${out ? '<div class="mut late">liegt nicht ganz im Reisezeitraum</div>' : ''}
  ${x.notiz ? `<div class="uknote">${esc(x.notiz)}</div>` : ''}
  ${
    x.status === 'verworfen'
      ? ''
      : `<div class="votes"><button type="button" class="vote${my > 0 ? ' on' : ''}" data-act="ukVote" data-id="${id}" data-k="1" aria-pressed="${my > 0}">Gefällt mir${yes.length ? ' · ' + yes.length : ''}</button><button type="button" class="vote no${my < 0 ? ' on' : ''}" data-act="ukVote" data-id="${id}" data-k="-1" aria-pressed="${my < 0}">Eher nicht${no.length ? ' · ' + no.length : ''}</button>
  <span class="mut">${[yes.length ? 'dafür: ' + esc(yes.join(', ')) : '', no.length ? 'dagegen: ' + esc(no.join(', ')) : ''].filter(Boolean).join(' · ')}</span></div>`
  }
  <div class="kom">${(open ? ks : ks.slice(-1)).map(c => `<div class="km"><b>${esc(pName(c.wer) || '?')}</b> ${esc(c.text)} <span class="mut">${c.ts ? fmtK(ds(new Date(c.ts))) : ''}</span>${c.wer === k ? ` <button type="button" class="ib" data-act="ukKomDel" data-id="${id}" data-k="${esc(c.id)}" aria-label="Kommentar löschen">×</button>` : ''}</div>`).join('')}
  ${ks.length > 1 && !open ? `<button type="button" class="lnk" data-act="ukKomAll" data-id="${id}">alle ${ks.length} Kommentare</button>` : ''}
  <form class="add kadd" data-form="ukKom" data-id="${id}"><input id="kom-${id}" name="t" placeholder="Kommentar …" aria-label="Kommentar zu ${esc(ukName(x))}" autocomplete="off"><button class="btn g s">Senden</button></form></div>
  <div class="ukacts">${x.status === 'verworfen' ? `<button type="button" class="btn g s" data-act="ukBack" data-id="${id}">Wieder aufnehmen</button>` : `<button type="button" class="btn s" data-act="ukBook" data-id="${id}">Gebucht</button>`}${url ? `<a class="btn g s" href="${esc(url)}" target="_blank" rel="noopener">Ansehen</a>` : ''}<span class="sp"></span><button type="button" class="lnk" data-act="ukEdit" data-id="${id}">Bearbeiten</button>${x.status === 'verworfen' ? '' : `<button type="button" class="lnk" data-act="ukOff" data-id="${id}">Verwerfen</button>`}</div>
  ${x.von ? `<p class="mut by">gemerkt von ${esc(pName(x.von) || '?')}${x.ts ? ' am ' + fmtK(ds(new Date(x.ts))) : ''}</p>` : ''}</div></article>`;
}
function ukBooked(x, u) {
  const b = x.buchung || {},
    id = esc(x.id),
    n = nights(b.ein, b.aus),
    t = today(),
    fs = Array.isArray(b.dateien) ? b.dateien : [];
  const st = isDate(b.storno)
    ? b.storno >= t
      ? `<span class="hl">kostenlos stornierbar bis ${fmtK(b.storno)}</span>`
      : `<span class="mut">Storno-Frist am ${fmtK(b.storno)} abgelaufen</span>`
    : '';
  const pay =
    { offen: 'noch nicht bezahlt', anzahlung: 'angezahlt', bezahlt: 'bezahlt', vorort: 'Zahlung vor Ort' }[b.bezahlt] ||
    '';
  const out = u && isDate(b.ein) && (!isDate(u.von) || b.ein < u.von || (b.aus || b.ein) > endOf(u));
  const row = (l, v) => (v ? `<div class="kv"><span>${l}</span><span>${v}</span></div>` : '');
  return `<article class="uk booked"><div class="ukb">
  <div class="ukt"><span class="st st-genehmigt">gebucht</span><b>${esc(ukName(x))}</b>${ukPlat(x) ? `<span class="plat">${esc(ukPlat(x))}</span>` : ''}</div>
  <div class="kvs">${row('Check-in', isDate(b.ein) ? esc(fmt(b.ein)) + (b.einZeit ? ' ab ' + esc(b.einZeit) : '') : '')}${row('Check-out', isDate(b.aus) ? esc(fmt(b.aus)) + (b.ausZeit ? ' bis ' + esc(b.ausZeit) : '') + (n ? ` · ${n} ${n === 1 ? 'Nacht' : 'Nächte'}` : '') : '')}
  ${row('Adresse', b.adresse ? `<a href="${mapsUrl(b.adresse)}" target="_blank" rel="noopener">${esc(b.adresse)}</a>` : '')}
  ${row('Buchungsnr.', b.nr ? `<span class="sel">${esc(b.nr)}</span> <button type="button" class="lnk" data-act="ukCopy" data-k="${esc(b.nr)}">kopieren</button>` : '')}
  ${row('Preis', [Number(b.preis) ? euro(b.preis) : '', pay].filter(Boolean).join(' · '))}${row('Restzahlung', isDate(b.rest) && b.bezahlt !== 'bezahlt' ? 'fällig am ' + fmtK(b.rest) : '')}
  ${row('Storno', st)}${row('Gastgeber', b.kontakt ? esc(b.kontakt).replace(/(\+?\d[\d \/-]{6,}\d)/g, m => `<a href="tel:${m.replace(/[^\d+]/g, '')}">${m}</a>`) : '')}
  ${row('Buchung', safeUrl(b.link) ? `<a href="${esc(b.link)}" target="_blank" rel="noopener">in der ${esc(ukPlat(x) || 'Buchungs')}-App öffnen</a>` : safeUrl(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Unterkunft ansehen</a>` : '')}
  ${row('Bestätigung', fs.map(f => `<span class="file"><button type="button" class="lnk" data-act="ukFile" data-id="${id}" data-k="${esc(f.id)}">${esc(f.name || 'Anhang')}</button></span>`).join(' '))}</div>
  ${b.notiz ? `<div class="uknote">${esc(b.notiz)}</div>` : ''}
  ${out ? `<p class="mut late">Die Reise ist ${u && isDate(u.von) ? `für ${fmtK(u.von)} – ${fmtK(endOf(u))} eingetragen` : 'noch ohne Datum'}. <button type="button" class="lnk" data-act="ukTripDates" data-id="${id}">Reisedaten an die Buchung anpassen</button></p>` : ''}
  <div class="ukacts"><button type="button" class="btn g s" data-act="ukBook" data-id="${id}">Buchung bearbeiten</button>${koms(x).length ? `<span class="mut">${koms(x).length} Kommentar${koms(x).length > 1 ? 'e' : ''} aus der Planung</span>` : ''}</div></div></article>`;
}
export function ukTab(u) {
  const L = ukOf(u.id),
    bk = L.filter(x => x.status === 'gebucht').sort((a, b) =>
      ((a.buchung || {}).ein || '9').localeCompare((b.buchung || {}).ein || '9')
    ),
    id = L.filter(x => x.status !== 'gebucht' && x.status !== 'verworfen').sort(
      (a, b) => score(b) - score(a) || (b.ts || 0) - (a.ts || 0)
    ),
    off = L.filter(x => x.status === 'verworfen');
  return `${bk.length ? `<h3>Gebucht</h3><div class="uks">${bk.map(x => ukBooked(x, u)).join('')}</div>` : ''}
  <div class="bar" style="margin-top:${bk.length ? 18 : 0}px"><h3 class="sp" style="margin:0">${bk.length ? 'Weitere Ideen' : 'Ideen'}${id.length ? ' (' + id.length + ')' : ''}</h3><button type="button" class="btn s" data-act="ukNew" data-id="${esc(u.id)}">+ Unterkunft merken</button></div>
  ${ui.ukMsg ? `<p class="mut" role="status">${esc(ui.ukMsg)}</p>` : ''}
  <div class="uks">${id.length ? id.map(x => ukIdea(x, u)).join('') : `<p class="empty">${bk.length ? 'Keine weiteren Ideen.' : 'Noch keine Unterkunft gemerkt. Füge einen Link von Booking, Fewo-direkt, Airbnb oder einer anderen Seite ein. Dann könnt ihr hier abstimmen und kommentieren.'}</p>`}</div>
  ${off.length ? `<details style="margin-top:10px"><summary>Verworfen (${off.length})</summary><div class="uks">${off.map(x => ukIdea(x, u)).join('')}</div></details>` : ''}
  <details class="howto"><summary>Links direkt aus der Booking-, Airbnb- oder Fewo-App teilen</summary>
  <p><b>Android:</b> Den Planer einmal über das Browser-Menü „Zum Startbildschirm hinzufügen“ installieren. Danach erscheint „Familie“ im Teilen-Menü jeder App.</p>
  <p><b>iPhone:</b> Apple lässt Web-Apps nicht ins Teilen-Menü. Am schnellsten: In der App auf „Teilen“ und „Link kopieren“ tippen, dann hier „+ Unterkunft merken“. Der Link wird automatisch eingefügt. Wer es direkt im Teilen-Menü haben möchte, legt einmal einen Kurzbefehl an:</p>
  <ol><li>App „Kurzbefehle“ öffnen, mit + einen neuen Kurzbefehl anlegen und „Familienplaner“ nennen.</li><li>Oben auf das i tippen und „Im Share-Sheet anzeigen“ einschalten.</li><li>Aktion „URL-Codierung“ hinzufügen (Eingabe: Kurzbefehleingabe, Modus: Codieren).</li><li>Aktion „Text“ hinzufügen: <code>${esc(location.origin + location.pathname)}?text=</code> und dahinter die Variable „URL-codierter Text“.</li><li>Aktion „URLs öffnen“ hinzufügen.</li></ol>
  <p class="mut">Danach steht „Familienplaner“ im Teilen-Menü. Der Link öffnet sich in Safari, dort einmal mit Google anmelden.</p></details>`;
}

/* Dialog: Unterkunft merken oder bearbeiten */
function tripOpts(sel, allowNew) {
  const t = today(),
    L = S.urlaub.slice().sort((a, b) => (a.von || '9').localeCompare(b.von || '9'));
  const fut = L.filter(u => !isDate(u.von) || endOf(u) >= t),
    past = L.filter(u => isDate(u.von) && endOf(u) < t);
  const o = u =>
    `<option value="${esc(u.id)}" ${u.id === sel ? 'selected' : ''}>${esc(u.titel || u.ziel || 'Reise')}${isDate(u.von) ? ' · ' + fmtK(u.von) : ''}</option>`;
  return (
    fut.map(o).join('') +
    (past.some(u => u.id === sel)
      ? past
          .filter(u => u.id === sel)
          .map(o)
          .join('')
      : '') +
    (allowNew ? `<option value="_neu" ${!sel ? 'selected' : ''}>Neue Reise anlegen …</option>` : '')
  );
}
// Passende Reise zu einem Zeitraum: überlappend, sonst die nächste anstehende.
function guessTrip(a, b) {
  const t = today(),
    L = S.urlaub.filter(u => isDate(u.von));
  if (isDate(a)) {
    const m = L.find(u => a <= endOf(u) && (isDate(b) ? b : a) >= u.von);
    if (m) return m.id;
  }
  if (ui.trip && get('urlaub', ui.trip)) return ui.trip;
  const n = L.filter(u => endOf(u) >= t).sort((x, y) => x.von.localeCompare(y.von))[0];
  return n ? n.id : '';
}
export function ukForm(x, pre) {
  const n = !x;
  x = x || { status: 'idee', preisArt: 'gesamt', ...(pre || {}) };
  const rid = x.reise || guessTrip(x.anreise, x.abreise);
  const canPaste = n && !x.url && navigator.clipboard && navigator.clipboard.readText;
  modal(
    n ? 'Unterkunft merken' : 'Unterkunft bearbeiten',
    fld(
      'Link (Booking, Fewo-direkt, Airbnb …)',
      `<div class="paste">${inp('url', x.url, 'type="url" inputmode="url" autocomplete="off" placeholder="https://…"')}${canPaste ? '<button type="button" class="btn g s" data-x="paste">Einfügen</button>' : ''}</div>`
    ) +
      fld('Name', inp('titel', x.titel, 'placeholder="wird aus dem Link geholt, wenn möglich"')) +
      `<div class="two">${fld('Ort', inp('ort', x.ort, 'placeholder="z. B. Zinnowitz"'))}${fld('Reise', `<select name="reise">${tripOpts(rid, true)}</select>`)}</div>` +
      `<div class="fld nr" ${rid ? 'hidden' : ''}><span>Name der neuen Reise</span>${inp('neuReise', '', 'placeholder="z. B. Sommerurlaub Ostsee"')}</div>` +
      `<div class="two">${fld('Anreise', inp('anreise', x.anreise, 'type="date"'))}${fld('Abreise', inp('abreise', x.abreise, 'type="date"'))}</div>` +
      `<div class="two">${fld('Preis €', inp('preis', x.preis, 'type="number" step="any" min="0" inputmode="decimal"'))}${fld('Preis gilt', `<select name="preisArt"><option value="gesamt" ${x.preisArt !== 'nacht' ? 'selected' : ''}>für den ganzen Aufenthalt</option><option value="nacht" ${x.preisArt === 'nacht' ? 'selected' : ''}>pro Nacht</option></select>`)}</div>` +
      fld(
        'Notiz',
        `<textarea name="notiz" style="min-height:60px" placeholder="z. B. Hund erlaubt, Strand 300 m, Sauna">${esc(x.notiz)}</textarea>`
      ) +
      (n
        ? `<label class="cb"><input type="checkbox" name="schon" ${x.schonGebucht ? 'checked' : ''}> Schon gebucht, gleich die Buchungsdaten eintragen</label>`
        : '') +
      `<input type="hidden" name="plattform" value="${esc(x.plattform)}"><input type="hidden" name="bild" value="${esc(x.bild)}"><p class="mut" id="ukhint">${n ? 'Name, Bild und Zeitraum werden aus dem Link geholt, soweit die Seite es zulässt. Alles lässt sich auch selbst eintragen.' : ''}</p>`,
    fd => {
      let r = g(fd, 'reise');
      const url = urlIn(g(fd, 'url')) || g(fd, 'url'),
        li = url ? linkInfo(url) : {};
      const o = {
        ...x,
        url,
        titel: g(fd, 'titel'),
        ort: g(fd, 'ort'),
        anreise: g(fd, 'anreise'),
        abreise: g(fd, 'abreise'),
        preis: g(fd, 'preis') === '' ? '' : Number(g(fd, 'preis').replace(',', '.')) || '',
        preisArt: g(fd, 'preisArt') || 'gesamt',
        notiz: g(fd, 'notiz'),
        plattform: li.plattform || x.plattform || '',
        bild: g(fd, 'bild') || x.bild || ''
      };
      if (!o.url && !o.titel && !o.ort) return false;
      if (o.abreise && o.anreise && o.abreise < o.anreise) o.abreise = '';
      if (r === '_neu' || !r) {
        const nm = g(fd, 'neuReise') || o.ort || 'Neue Reise',
          a = isDate(o.anreise) ? o.anreise : ds(addD(new Date(), 30)),
          b = isDate(o.abreise) ? o.abreise : ds(addD(pd(a), 7));
        r = uid();
        put('urlaub', {
          id: r,
          titel: nm,
          ziel: o.ort || '',
          von: a,
          bis: b,
          teilnehmer: pers().map(p => p.k),
          farbe: TRIPCOL[S.urlaub.length % TRIPCOL.length],
          notizen: '',
          packliste: [],
          budget: { posten: [] },
          aufgaben: [],
          erstellt: new Date().toISOString()
        });
      }
      o.reise = r;
      let nid;
      if (n) {
        o.von = me();
        o.ts = Date.now();
        o.stimmen = o.von ? { [o.von]: 1 } : {};
        o.kommentare = {};
        nid = put('unterkuenfte', o);
      }
      // Beim Bearbeiten nur die Felder des Dialogs schreiben, damit inzwischen abgegebene Stimmen und Kommentare bleiben.
      else {
        const { url, titel, ort, anreise, abreise, preis, preisArt, notiz, plattform, reise, bild } = o;
        ukMerge(x.id, { url, titel, ort, anreise, abreise, preis, preisArt, notiz, plattform, reise, bild });
        nid = x.id;
      }
      const schon = n && fd.has('schon');
      Promise.resolve(nid).then(id => {
        if (!o.bild && (n || (o.url && o.url !== x.url))) ukPreview(id);
        if (schon)
          setTimeout(() => {
            const y = get('unterkuenfte', id);
            y && ukBookForm(y);
          }, 60);
      });
      ui.trip = r;
      ui.tTab = 'unterkunft';
      const u = get('urlaub', r);
      if (u && isDate(u.von)) {
        ui.tlS = new Date(pd(u.von).getFullYear(), pd(u.von).getMonth(), 1);
        ui.tlD = null;
      }
      if (ui.tab !== 'urlaub') go('urlaub');
      else render();
    },
    n ? null : () => ukRemove(x.id),
    'Unterkunft löschen'
  );
  $('#mf').dataset.ukLast = x.url || '';
  if (n && urlIn(x.url)) setTimeout(() => ukFormPreview(urlIn(x.url)), 0);
  // Einfügen-Knopf: Nur das Lesen der Zwischenablage steht im try, damit ein Fehler beim Verarbeiten nicht als „nicht erlaubt“ erscheint.
  if (canPaste)
    setTimeout(() => {
      const b = $('#mb [data-x=paste]');
      b &&
        b.addEventListener('click', async () => {
          let t = '';
          try {
            t = await navigator.clipboard.readText();
          } catch (_) {}
          if (urlIn(t)) ukFillFromText(t, '');
          else {
            const h = $('#ukhint');
            if (h) h.textContent = 'Die Zwischenablage enthält keinen Link. Tippe ins Feld und wähle „Einfügen“.';
            const i = $('#mf [name=url]');
            i && i.focus();
          }
        });
    }, 0);
}
// Füllt den Dialog aus einem geteilten oder eingefügten Text.
function ukFillFromText(text, title) {
  const f = $('#mf'),
    u = urlIn(text) || urlIn(title);
  if (!f) return;
  const set = (n, v) => {
    const i = f.elements[n];
    if (i && v && !i.value) i.value = v;
  };
  if (u) {
    f.elements.url.value = u;
    ukLinkChanged();
  }
  const tt = titleIn(text, u) || titleIn(title, u);
  if (tt && !/^https?:/.test(tt)) set('titel', tt);
  if (INVITE.test(text + ' ' + title) && f.elements.schon) {
    f.elements.schon.checked = true;
    set('notiz', String(text).replace(u, '').trim());
  }
}
function ukLinkChanged() {
  const f = $('#mf');
  if (!f || !f.elements.url) return;
  const raw = f.elements.url.value,
    u = urlIn(raw);
  if (!u) return;
  // Nur einen geänderten Link auswerten, sonst würde z. B. das Verlassen des Feldes eine bewusst gewählte Reise überschreiben.
  if (raw === f.dataset.ukLast) return;
  f.dataset.ukLast = raw;
  // Ganzer geteilter Text (z. B. Einladung mit Link) ins Feld eingefügt: Text auswerten, Link übernehmen.
  if (raw.trim() !== u && /\s/.test(raw.trim())) {
    f.elements.url.value = u;
    ukFillFromText(raw, '');
    return;
  }
  if (u !== f.elements.url.value) f.elements.url.value = u;
  const li = linkInfo(u);
  f.elements.plattform.value = li.plattform || '';
  ['anreise', 'abreise'].forEach(k => {
    if (li[k] && !f.elements[k].value) f.elements[k].value = li[k];
  });
  if (li.anreise && f.elements.reise) {
    const r = guessTrip(li.anreise, li.abreise);
    if (r) {
      f.elements.reise.value = r;
      ukTripSel();
    }
  }
  $('#ukhint').textContent = li.plattform
    ? `Erkannt: ${li.plattform}${li.anreise ? `, ${fmtK(li.anreise)} – ${li.abreise ? fmtK(li.abreise) : '?'}` : ''}.`
    : '';
  if (li.plattform) ukFormPreview(u);
}
function ukTripSel() {
  const f = $('#mf'),
    nr = f && f.querySelector('.nr');
  if (nr) nr.hidden = f.elements.reise.value !== '_neu';
}
/* Dialog: Buchung festhalten */
function ukBookForm(x) {
  const ru = get('urlaub', x.reise) || {},
    e0 = x.anreise || (isDate(ru.von) ? ru.von : ''),
    a0 = x.abreise || (isDate(ru.von) ? endOf(ru) : ''),
    nn = nights(e0, a0),
    b = {
      ein: e0,
      aus: a0,
      preis: x.preis && x.preisArt === 'nacht' ? (nn ? Number(x.preis) * nn : '') : x.preis || '',
      bezahlt: 'offen',
      ...(x.buchung || {})
    },
    fs = Array.isArray(b.dateien) ? b.dateien : [];
  modal(
    x.status === 'gebucht' ? 'Buchung bearbeiten' : `Gebucht: ${ukName(x)}`,
    `<div class="two">${fld('Check-in', inp('ein', b.ein, 'type="date" required'))}${fld('ab Uhrzeit', inp('einZeit', b.einZeit, 'type="time"'))}</div><div class="two">${fld('Check-out', inp('aus', b.aus, 'type="date" required'))}${fld('bis Uhrzeit', inp('ausZeit', b.ausZeit, 'type="time"'))}</div>` +
      fld('Adresse', `<textarea name="adresse" style="min-height:56px">${esc(b.adresse)}</textarea>`) +
      `<div class="two">${fld('Buchungsnummer', inp('nr', b.nr, 'autocomplete="off"'))}${fld('Preis gesamt €', inp('preis', b.preis, 'type="number" step="any" min="0" inputmode="decimal"'))}</div>` +
      `<div class="two">${fld(
        'Bezahlt?',
        `<select name="bezahlt">${[
          ['offen', 'noch nicht'],
          ['anzahlung', 'angezahlt'],
          ['bezahlt', 'vollständig bezahlt'],
          ['vorort', 'Zahlung vor Ort']
        ]
          .map(([k, l]) => `<option value="${k}" ${b.bezahlt === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>`
      )}${fld('Restzahlung fällig am', inp('rest', b.rest, 'type="date"'))}</div>` +
      fld('Kostenlos stornierbar bis', inp('storno', b.storno, 'type="date"')) +
      fld('Gastgeber / Kontakt', inp('kontakt', b.kontakt, 'placeholder="Name, Telefon"')) +
      fld(
        'Link zur Buchung (aus der Bestätigungsmail)',
        inp('link', b.link, 'type="url" inputmode="url" placeholder="https://…"')
      ) +
      fld(
        'Notiz',
        `<textarea name="notiz" style="min-height:56px" placeholder="z. B. Schlüsselbox-Code, Parkplatz, Endreinigung">${esc(b.notiz)}</textarea>`
      ) +
      `<div class="fld"><span>Buchungsbestätigung (PDF oder Foto)</span>${fs.length ? `<div class="files">${fs.map(f => `<label class="cb"><input type="checkbox" name="keep" value="${esc(f.id)}" checked> ${esc(f.name)} <span class="mut">${f.groesse ? Math.round(f.groesse / 1024) + ' KB' : ''}</span></label>`).join('')}</div>` : ''}<input type="file" name="dateien" multiple accept="application/pdf,image/*"><span class="mut">PDF bis ca. 700 KB, Fotos werden automatisch verkleinert. Der Haken entfernt einen Anhang.</span></div>` +
      `<p class="mut">Der Aufenthalt erscheint mit Check-in und Check-out im Kalender. ${'Für die Storno-Frist und die Restzahlung legt der Planer Erinnerungen an.'}</p>`,
    fd => {
      const nb = {
        ...b,
        ein: g(fd, 'ein'),
        einZeit: g(fd, 'einZeit'),
        aus: g(fd, 'aus'),
        ausZeit: g(fd, 'ausZeit'),
        adresse: g(fd, 'adresse'),
        nr: g(fd, 'nr'),
        preis: g(fd, 'preis') === '' ? '' : Number(g(fd, 'preis').replace(',', '.')) || '',
        bezahlt: g(fd, 'bezahlt'),
        rest: g(fd, 'rest'),
        storno: g(fd, 'storno'),
        kontakt: g(fd, 'kontakt'),
        link: g(fd, 'link'),
        notiz: g(fd, 'notiz')
      };
      if (!isDate(nb.ein)) return false;
      if (!isDate(nb.aus) || nb.aus < nb.ein) nb.aus = nb.ein;
      const keep = new Set(fd.getAll('keep'));
      fs.filter(f => !keep.has(f.id)).forEach(
        f => app.store && app.store.delFile && app.store.delFile(f.id).catch(() => {})
      );
      nb.dateien = fs.filter(f => keep.has(f.id));
      const files = fd.getAll('dateien').filter(f => f && f.size);
      const part = { status: 'gebucht', buchung: nb, gebuchtAm: x.gebuchtAm || today() };
      ukMerge(x.id, part);
      const o = { ...x, ...part };
      ukSideEffects(o);
      ui.trip = o.reise;
      ui.tTab = 'unterkunft';
      render();
      if (files.length) ukUpload(o.id, files);
    },
    x.status === 'gebucht'
      ? () => {
          ukMerge(x.id, { status: 'idee' });
          ukSideEffects({ ...x, status: 'idee' });
        }
      : null,
    'Doch nicht gebucht'
  );
}

// Nach dem Buchen: Erinnerungen für Storno-Frist und Restzahlung, Budgetposten, Aufgabe „Unterkunft buchen“ abhaken.
function ukSideEffects(x) {
  const b = x.buchung || {},
    on = x.status === 'gebucht',
    u = get('urlaub', x.reise),
    nm = ukName(x),
    rt = u ? ` (${u.titel || u.ziel || 'Reise'})` : '';
  const rem = (rid, date, text) => {
    const old = get('erinnerungen', rid);
    if (on && isDate(date)) {
      const f = ds(addD(pd(date), -3));
      if (!old || old.text !== text || old.faellig !== f)
        put('erinnerungen', {
          id: rid,
          text,
          faellig: f,
          wer: '',
          erledigt: old ? old.erledigt && old.faellig === f : false,
          unterkunft: x.id
        });
    } else if (old) del('erinnerungen', rid);
  };
  rem(
    'uk-storno-' + x.id,
    b.storno,
    `Storno-Frist: ${nm}${rt} ist nur bis ${isDate(b.storno) ? fmtK(b.storno) : ''} kostenlos stornierbar`
  );
  rem(
    'uk-rest-' + x.id,
    b.bezahlt === 'bezahlt' || b.bezahlt === 'vorort' ? '' : b.rest,
    `Restzahlung für ${nm}${rt} fällig am ${isDate(b.rest) ? fmtK(b.rest) : ''}`
  );
  if (!u) return;
  tripMut(u.id, o => {
    const P = posten(o),
      i = P.findIndex(p => p.unterkunft === x.id),
      pr = Number(b.preis) || 0;
    if (on && pr) {
      const it = {
        text: 'Unterkunft: ' + nm,
        geplant: pr,
        ist: b.bezahlt === 'bezahlt' ? pr : i >= 0 ? P[i].ist : '',
        unterkunft: x.id
      };
      if (i >= 0) P[i] = it;
      else {
        const e = P.findIndex(p => p.text === 'Unterkunft' && !p.geplant && !p.ist && !p.unterkunft);
        if (e >= 0) P[e] = it;
        else P.push(it);
      }
    } else if (i >= 0) P.splice(i, 1);
    if (on)
      (o.aufgaben || []).forEach(a => {
        if (/^unterkunft buchen$/i.test(a.text || '')) a.erledigt = true;
      });
  });
}
export function ukRemove(id) {
  const x = get('unterkuenfte', id);
  if (!x) return;
  ((x.buchung || {}).dateien || []).forEach(
    f => app.store && app.store.delFile && app.store.delFile(f.id).catch(() => {})
  );
  ukSideEffects({ ...x, status: 'weg' });
  del('unterkuenfte', id);
}

/* Anhänge: als Daten in Firestore (ohne kostenpflichtigen Firebase-Speicher). Ein Dokument darf höchstens 1 MB groß sein. */
const MAXF = 950000;
const readURL = f =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(f);
  });
async function shrink(f) {
  const url = await readURL(f);
  if (!/^image\//.test(f.type) || f.type === 'image/gif') return url;
  const img = await new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = url;
  });
  for (const [m, q] of [
    [1800, 0.82],
    [1400, 0.75],
    [1100, 0.7]
  ]) {
    const s = Math.min(1, m / Math.max(img.width, img.height)),
      c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q);
    if (d.length < MAXF) return d;
  }
  return url;
}
async function ukUpload(id, files) {
  const done = [],
    bad = [];
  ui.ukMsg = 'Anhang wird gespeichert …';
  render();
  for (const f of files) {
    try {
      const data = await shrink(f);
      if (data.length > MAXF) {
        bad.push(f.name);
        continue;
      }
      const fid = uid(),
        typ = data.slice(5, data.indexOf(';')) || f.type,
        name = /^image\//.test(typ) && !/\.(jpe?g)$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, '') + '.jpg' : f.name;
      await app.store.putFile(fid, { name, typ, data, unterkunft: id, ts: Date.now() });
      done.push({ id: fid, name, typ, groesse: Math.round(data.length * 0.75) });
    } catch (e) {
      console.error(e);
      bad.push(f.name);
    }
  }
  const x = get('unterkuenfte', id);
  if (x && done.length) {
    const b = x.buchung || {};
    ukMerge(id, { buchung: { dateien: (Array.isArray(b.dateien) ? b.dateien : []).concat(done) } });
  }
  ui.ukMsg = bad.length
    ? `Nicht gespeichert (zu groß oder unlesbar): ${bad.join(', ')}. Tipp: Ein Screenshot der Bestätigung ist meist klein genug.`
    : done.length
      ? `${done.length} Anhang${done.length > 1 ? 'e' : ''} gespeichert.`
      : '';
  render();
  if (ui.ukMsg && !bad.length)
    setTimeout(() => {
      ui.ukMsg = '';
      render();
    }, 3500);
}
async function ukFile(fid, name) {
  hiPaint(`<h2 id="hit">${esc(name || 'Anhang')}</h2><p class="mut">Wird geladen …</p>`, 'datei');
  let d = null;
  try {
    d = await app.store.getFile(fid);
  } catch (e) {
    console.error(e);
  }
  if (!d || !d.data) {
    hiPaint(
      `<h2 id="hit">${esc(name || 'Anhang')}</h2><p>Der Anhang konnte nicht geladen werden. Bitte Verbindung prüfen.</p><div class="acts"><span class="sp"></span><button type="button" class="btn" data-hi="ok">Schließen</button></div>`,
      'datei'
    );
    return;
  }
  const bin = atob(d.data.split(',')[1] || ''),
    arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([arr], { type: d.typ || 'application/octet-stream' }));
  hiPaint(
    `<h2 id="hit">${esc(d.name || name || 'Anhang')}</h2>${/^image\//.test(d.typ) ? `<img class="fprev" src="${url}" alt="">` : /pdf/.test(d.typ) && innerWidth >= 900 ? `<iframe class="fprev" src="${url}" title="${esc(d.name)}"></iframe>` : ''}
    <div class="acts"><a class="btn g" href="${url}" target="_blank" rel="noopener" download="${esc(d.name || 'anhang')}">Öffnen / Sichern</a><span class="sp"></span><button type="button" class="btn" data-hi="ok">Schließen</button></div>`,
    'datei'
  );
}

/* Kalender: Check-in, Check-out und „ihr wohnt hier“ */
export const ukDay = (d, all) => {
  const out = [];
  UKS().forEach(x => {
    const b = x.buchung || {};
    if (x.status !== 'gebucht' || !isDate(b.ein)) return;
    const u = get('urlaub', x.reise);
    if (!all && u && !fOK(u.teilnehmer)) return;
    const a = isDate(b.aus) ? b.aus : b.ein;
    if (d === b.ein) out.push([x, 'ein']);
    else if (d === a) out.push([x, 'aus']);
    else if (d > b.ein && d < a) out.push([x, 'da']);
  });
  return out;
};
export const ukCol = x => {
  const u = get('urlaub', x.reise);
  return u ? tripCol(u) : TRIPCOL[0];
};
export const ukHtml = ([x, k]) => {
  const b = x.buchung || {};
  return `<button type="button" class="item ev" data-act="ukGo" data-id="${esc(x.id)}" style="--c:${ukCol(x)}"><span class="time">${k === 'ein' ? 'Check-in' : k === 'aus' ? 'Check-out' : 'Unterkunft'}</span><span class="b"><span class="t">${esc(ukName(x))}</span><span class="mut">${[k === 'ein' && b.einZeit ? 'ab ' + esc(b.einZeit) : '', k === 'aus' && b.ausZeit ? 'bis ' + esc(b.ausZeit) : '', b.adresse ? esc(b.adresse.split('\n')[0]) : '', b.nr && k === 'ein' ? 'Nr. ' + esc(b.nr) : ''].filter(Boolean).join(' · ')}</span></span></button>`;
};
export const ukLabs = d =>
  ukDay(d)
    .filter(([, k]) => k !== 'da')
    .map(
      ([x, k]) =>
        `<span class="lab" style="--c:${ukCol(x)}">${k === 'ein' ? 'Check-in' : 'Check-out'} ${esc(ukName(x))}</span>`
    );

/* Geteilter Link: ?url=…&text=…&title=… (Teilen-Menü auf Android, Kurzbefehl auf dem iPhone) */
let shared = null;
let shT;
export function sharedCheck() {
  if (!shared) return;
  clearTimeout(shT);
  shT = setTimeout(() => {
    if (
      !shared ||
      cur ||
      app.state !== 'ok' ||
      !loaded.has('urlaub') ||
      !loaded.has('unterkuenfte') ||
      (app.store && app.store.mode === 'firebase' && !app.store.user)
    )
      return;
    const s = shared;
    shared = null;
    hiClose();
    const dup = UKS().find(x => x.url === s.url);
    if (dup) {
      ui.trip = dup.reise;
      ui.tTab = 'unterkunft';
      go('urlaub');
      ui.ukMsg = 'Diesen Link habt ihr schon gemerkt.';
      render();
      return;
    }
    const li = linkInfo(s.url);
    const inv = INVITE.test(s.text + ' ' + s.title);
    ukForm(null, {
      url: s.url,
      plattform: li.plattform,
      anreise: li.anreise,
      abreise: li.abreise,
      titel: titleIn(s.text, s.url) || titleIn(s.title, s.url),
      schonGebucht: inv,
      notiz: inv
        ? String(s.text || s.title)
            .replace(s.url, '')
            .trim()
        : ''
    });
  }, 400);
}

export function initUnterkuenfte() {
  actions({
    ukNew: (b, id) => ukForm(null, { reise: id }),
    ukEdit: (b, id) => ukForm(get('unterkuenfte', id)),
    ukBook: (b, id) => {
      const x = get('unterkuenfte', id);
      x && ukBookForm(x);
    },
    ukOff: (b, id) => ukMerge(id, { status: 'verworfen' }),
    ukBack: (b, id) => ukMerge(id, { status: 'idee' }),
    ukVote: (b, id, k) => {
      const m = me();
      if (!m) {
        hiWho();
        return;
      }
      const x = get('unterkuenfte', id),
        v = +k;
      if (x) ukMerge(id, { stimmen: { [m]: ((x.stimmen || {})[m] || 0) === v ? 0 : v } });
    },
    ukKomAll: (b, id) => {
      ukOpen.add(id);
      render();
    },
    ukKomDel: (b, id, k) => ukMerge(id, { kommentare: { [k]: null } }),
    ukCopy: (b, id, k) => copy(k, 'Buchungsnummer kopiert.'),
    ukFile: (b, id, k) => {
      const x = get('unterkuenfte', id),
        f = (((x && x.buchung) || {}).dateien || []).find(f => f.id === k);
      ukFile(k, f && f.name);
    },
    ukTripDates: (b, id) => {
      const x = get('unterkuenfte', id),
        bu = (x && x.buchung) || {};
      if (x && isDate(bu.ein)) {
        const u = get('urlaub', x.reise);
        if (u)
          tripMut(u.id, o => {
            if (!isDate(o.von) || bu.ein < o.von) o.von = bu.ein;
            const e = isDate(bu.aus) ? bu.aus : bu.ein;
            if (!isDate(o.bis) || e > o.bis) o.bis = e;
          });
      }
    },
    ukGo: (b, id) => {
      const x = get('unterkuenfte', id);
      if (x) {
        ui.tTab = 'unterkunft';
        showTrip(x.reise);
      }
    }
  });
  forms({
    ukKom: (f, t) => {
      const m = me();
      if (!m) {
        f.querySelector('input[name=t]').value = t;
        hiWho();
        return;
      }
      ukOpen.add(f.dataset.id);
      ukMerge(f.dataset.id, { kommentare: { [uid()]: { wer: m, text: t, ts: Date.now() } } });
      setTimeout(() => {
        const i = document.getElementById('kom-' + f.dataset.id);
        i && i.focus();
      }, 0);
    }
  });

  $('#mb').addEventListener('input', e => {
    if (e.target.name === 'url') ukLinkChanged();
  });
  // iOS meldet Einfügen nicht immer als input: zusätzlich nach paste und beim Verlassen des Feldes auswerten.
  $('#mb').addEventListener('paste', e => {
    if (e.target.name === 'url') setTimeout(ukLinkChanged, 0);
  });
  $('#mb').addEventListener('focusout', e => {
    if (e.target.name === 'url') ukLinkChanged();
  });
  $('#mb').addEventListener('change', e => {
    if (e.target.name === 'reise') ukTripSel();
  });
  {
    const q = new URLSearchParams(location.search);
    const u = q.get('url') || '',
      t = q.get('text') || '',
      ti = q.get('title') || '';
    if (urlIn(u) || urlIn(t) || urlIn(ti)) shared = { url: urlIn(u) || urlIn(t) || urlIn(ti), text: t, title: ti };
    if (q.has('url') || q.has('text') || q.has('title')) {
      q.delete('url');
      q.delete('text');
      q.delete('title');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
  }
}
