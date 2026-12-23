// Familienplaner – Widget für den Home- und Sperrbildschirm des iPhones.
// Läuft in der kostenlosen App „Scriptable“. Einrichten: im Planer unter Familie > iPhone-Widget.
//
// Das Skript enthält keine Zugangsdaten. Beim Verbinden legt es den Schlüssel aus dem Planer in den
// Schlüsselbund von Scriptable. Damit meldet es sich bei Firebase an und liest (nur lesend) die Einträge.
// Wer etwas sehen darf, entscheiden weiterhin die Firestore-Regeln.
//
// Widget-Einstellung „Parameter“ (Widget gedrückt halten > Widget bearbeiten):
//   leer = deine Einträge und alles Gemeinsame · alle = ganze Familie

const SCHLUESSEL = 'familienplaner-widget';
const PLANER = 'https://crsone72.github.io/familienplaner/';
const TAGE = 7; // so weit schaut das Widget voraus

/* ---------- Datum ---------- */
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const pad = n => String(n).padStart(2, '0');
const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const plus = (s, n) => {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return ds(d);
};
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isTime = s => /^\d{2}:\d{2}$/.test(s || '');
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// Dokument-Name im Essensplan, z. B. 2026-W52 (wie wkId() in js/core/util.js)
function woche(s) {
  const t = pd(s);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3);
  const y = t.getFullYear(),
    f = new Date(y, 0, 4);
  return `${y}-W${pad(1 + Math.round(((t - f) / 864e5 - 3 + ((f.getDay() + 6) % 7)) / 7))}`;
}

/* ---------- Was steht an? ---------- */
// wie occ() in js/core/termine.js
function findetStatt(e, d) {
  if (!isDate(e.datum) || d < e.datum) return false;
  const w = e.wdh || 'keine';
  if (w === 'keine') return d <= (isDate(e.bis) && e.bis >= e.datum ? e.bis : e.datum);
  const a = pd(e.datum),
    b = pd(d);
  if (w === 'woche') return a.getDay() === b.getDay();
  if (w === 'monat') return a.getDate() === b.getDate();
  if (w === 'jahr') return a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
  return false;
}
// Geburtstag im Jahr y; der 29. Februar zählt in anderen Jahren als 28. (wie bdIn() in js/core/geburtstage.js)
function geburtstagIn(b, y) {
  const schalt = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return `${y}-${pad(+b.monat)}-${pad(+b.tag === 29 && +b.monat === 2 && !schalt ? 28 : +b.tag)}`;
}
// Ende eines Termins als Uhrzeit; ohne Ende eine Stunde nach Beginn. Geht er über Mitternacht, gilt er bis 24 Uhr.
function endzeit(e) {
  if (isTime(e.ende)) return e.ende > e.zeit ? e.ende : '24:00';
  const h = +e.zeit.slice(0, 2) + 1;
  return h > 23 ? '24:00' : pad(h) + e.zeit.slice(2);
}
// Liste ab jetzt: [{ d (Tag), zeit, text, farbe, art }], je Tag Geburtstage, Termine, Erinnerungen. Vergangenes von heute fällt weg.
function vorschau(daten, person, jetzt) {
  const heute = ds(jetzt),
    uhr = hm(jetzt),
    leute = daten.personen || [],
    alle = person === 'alle' || !person,
    fuerMich = w => {
      w = (Array.isArray(w) ? w : [w]).filter(Boolean);
      return alle || !w.length || w.includes(person);
    },
    farbe = w => (w && w.length === 1 && (leute.find(p => p.k === w[0]) || {}).col) || '';
  const out = [];
  for (let i = 0; i < TAGE; i++) {
    const d = plus(heute, i);
    for (const b of daten.geburtstage)
      if (b.name && +b.tag && +b.monat && geburtstagIn(b, +d.slice(0, 4)) === d) {
        const alter = +b.jahr > 1800 ? +d.slice(0, 4) - +b.jahr : 0;
        out.push({ d, zeit: '', text: `${b.name} ${alter > 0 ? 'wird ' + alter : 'hat Geburtstag'}`, farbe: '', art: 'geburtstag' });
      }
    daten.termine
      .filter(e => e.titel && findetStatt(e, d) && fuerMich(e.wer))
      .map(e => {
        const mehrtaegig = (e.wdh || 'keine') === 'keine' && isDate(e.bis) && e.bis > e.datum,
          zeit = !e.ganz && isTime(e.zeit) && (!mehrtaegig || d === e.datum) ? e.zeit : '';
        return { d, zeit, text: e.titel, farbe: farbe(e.wer), art: 'termin', bis: zeit && !mehrtaegig ? endzeit(e) : '' };
      })
      .filter(e => i || !e.bis || e.bis > uhr)
      .sort((a, b) => a.zeit.localeCompare(b.zeit))
      .forEach(e => out.push(e));
    daten.erinnerungen
      .filter(r => !r.erledigt && isDate(r.faellig) && fuerMich(r.wer) && (i ? r.faellig === d : r.faellig <= d))
      .sort((a, b) => a.faellig.localeCompare(b.faellig))
      .forEach(r => out.push({ d, zeit: r.faellig === d && isTime(r.zeit) ? r.zeit : '', text: r.text, farbe: '', art: 'erinnerung' }));
  }
  return out;
}
// Mittagessen: bis 15 Uhr das von heute, danach das von morgen
function mittag(daten, jetzt) {
  const morgen = jetzt.getHours() >= 15,
    d = plus(ds(jetzt), morgen ? 1 : 0),
    w = daten.essen[woche(d)] || {},
    m = (w.tage || {})[(pd(d).getDay() + 6) % 7] || {};
  return { titel: morgen ? 'Mittagessen morgen' : 'Mittagessen', kurz: morgen ? 'Morgen' : 'Mittags', gericht: m.gericht || '' };
}
const tagName = (d, heute) => (d === heute ? 'Heute' : d === plus(heute, 1) ? 'Morgen' : `${WDL[pd(d).getDay()]}, ${pd(d).getDate()}.`);
// Zeilen mit Tagesüberschriften, höchstens max. Eine Überschrift steht nie allein am Ende.
function zeilen(liste, heute, max) {
  const out = [];
  let tag = heute;
  if (!liste.some(x => x.d === heute)) out.push({ leer: 'Heute nichts mehr' });
  for (const x of liste) {
    const neu = x.d !== tag;
    if (out.length + (neu ? 2 : 1) > max) break;
    if (neu) out.push({ kopf: tagName(x.d, heute) });
    tag = x.d;
    out.push(x);
  }
  return out;
}
// Wann soll iOS neu laden? In 30 Minuten, oder früher, wenn ein Termin endet oder ein neuer Tag beginnt.
function naechstesLaden(liste, jetzt) {
  const heute = ds(jetzt),
    t = [new Date(jetzt.getTime() + 30 * 60000), new Date(pd(plus(heute, 1)).getTime() + 60000)];
  for (const x of liste)
    if (x.d === heute && x.bis && x.bis !== '24:00') {
      const e = pd(heute);
      e.setHours(+x.bis.slice(0, 2), +x.bis.slice(3));
      t.push(e);
    }
  return new Date(Math.min(...t.filter(x => x > jetzt)));
}

/* ---------- Firebase (REST) ---------- */
class Fehler extends Error {}
function wert(v) {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v) return felder(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(wert);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
function felder(f) {
  return Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, wert(v)]));
}
async function anfrage(url, opt) {
  const r = new Request(url);
  r.timeoutInterval = 15;
  Object.assign(r, opt);
  const j = await r.loadJSON();
  return { status: r.response.statusCode, j };
}
// Aus dem dauerhaften Schlüssel wird ein Ausweis, der eine Stunde gilt.
async function anmelden(z) {
  const { status, j } = await anfrage(`https://securetoken.googleapis.com/v1/token?key=${z.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(z.token)}`
  });
  if (status === 400) throw new Fehler('Bitte neu verbinden');
  if (status !== 200) throw new Error('Anmeldung: ' + status);
  if (j.refresh_token && j.refresh_token !== z.token) Keychain.set(SCHLUESSEL, JSON.stringify({ ...z, token: j.refresh_token }));
  return j.id_token;
}
async function laden(z, jetzt) {
  const ausweis = await anmelden(z),
    basis = `https://firestore.googleapis.com/v1/projects/${z.projekt}/databases/(default)/documents/planer/${encodeURIComponent(z.familie)}`,
    headers = { Authorization: 'Bearer ' + ausweis, 'Content-Type': 'application/json' },
    heute = ds(jetzt);
  const pruefe = s => {
    if (s === 401 || s === 403) throw new Fehler('Kein Zugriff');
    if (s !== 200) throw new Error('Firestore: ' + s);
  };
  const doc = async pfad => {
    const { status, j } = await anfrage(`${basis}/${pfad}`, { headers });
    if (status === 404) return null;
    pruefe(status);
    return felder(j.fields);
  };
  // filter: [Feld, Vergleich, Wert]. Nur das Nötige laden, das spart Akku und Firestore-Kontingent.
  const suche = async (sammlung, ...filter) => {
    const f = filter.map(([feld, op, value]) => ({ fieldFilter: { field: { fieldPath: feld }, op, value } })),
      q = { from: [{ collectionId: sammlung }] };
    if (f.length) q.where = f.length > 1 ? { compositeFilter: { op: 'AND', filters: f } } : f[0];
    const { status, j } = await anfrage(basis + ':runQuery', { method: 'POST', headers, body: JSON.stringify({ structuredQuery: q }) });
    pruefe(status);
    return j.filter(x => x.document).map(x => ({ ...felder(x.document.fields), id: x.document.name.split('/').pop() }));
  };
  const s = x => ({ stringValue: x }),
    offen = ['erledigt', 'EQUAL', { booleanValue: false }],
    wochen = [...new Set([woche(heute), woche(plus(heute, 1))])];
  const [bald, laufend, wdh, erinnerungen, einkauf, geburtstage, personen, ...essen] = await Promise.all([
    suche('termine', ['datum', 'GREATER_THAN_OR_EQUAL', s(heute)], ['datum', 'LESS_THAN', s(plus(heute, TAGE))]),
    suche('termine', ['bis', 'GREATER_THAN_OR_EQUAL', s(heute)]),
    suche('termine', ['wdh', 'IN', { arrayValue: { values: ['woche', 'monat', 'jahr'].map(s) } }]),
    suche('erinnerungen', offen),
    suche('einkauf', offen),
    suche('geburtstage'),
    doc('familie/personen'),
    ...wochen.map(w => doc('essen/' + w))
  ]);
  return {
    stand: jetzt.getTime(),
    termine: [...new Map([...bald, ...laufend, ...wdh].map(e => [e.id, e])).values()],
    erinnerungen,
    einkauf: einkauf.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map(x => x.text),
    geburtstage,
    // Nur Kürzel und Farbe, keine Adressen: mehr braucht das Widget nicht.
    personen: ((personen && personen.list) || []).map(p => ({ k: p.k, col: p.col })),
    essen: Object.fromEntries(wochen.map((w, i) => [w, essen[i]]))
  };
}

/* ---------- Zwischenspeicher: letzter Stand auf dem iPhone, falls kein Netz da ist ---------- */
const fm = FileManager.local();
const datei = fm.joinPath(fm.libraryDirectory(), SCHLUESSEL + '.json');
function gemerkt() {
  try {
    return JSON.parse(fm.readString(datei));
  } catch (_) {
    return null;
  }
}
async function holen(jetzt) {
  try {
    if (!Keychain.contains(SCHLUESSEL)) throw new Fehler('Noch nicht verbunden');
    const z = JSON.parse(Keychain.get(SCHLUESSEL)),
      daten = { ...(await laden(z, jetzt)), person: z.person };
    fm.writeString(datei, JSON.stringify(daten));
    return { daten };
  } catch (e) {
    console.warn(e.message);
    if (e instanceof Fehler) return { fehler: e.message };
    const alt = gemerkt();
    if (alt && jetzt - alt.stand < 3 * 864e5) return { daten: alt };
    return { fehler: 'Keine Verbindung' };
  }
}

/* ---------- Darstellung ---------- */
const F = {
  grund: Color.dynamic(new Color('#ffffff'), new Color('#0b0b0b')),
  text: Color.dynamic(new Color('#111111'), new Color('#ffffff')),
  leise: Color.dynamic(new Color('#6b6b6b'), new Color('#a0a0a0')),
  orange: new Color('#ff5a00')
};
function schreibe(st, text, groesse, farbe, art = 'regular', zeilenMax = 1) {
  const t = st.addText(text);
  t.font = Font[art + 'SystemFont'](groesse);
  if (farbe) t.textColor = farbe;
  t.lineLimit = zeilenMax;
  return t;
}
function zeile(st, x, breiteZeit, groesse) {
  if (x.kopf) return schreibe(st, x.kopf, groesse - 2, F.orange, 'semibold');
  if (x.leer) return schreibe(st, x.leer, groesse, F.leise);
  const r = st.addStack();
  r.centerAlignContent();
  // Punkt: Farbe der Person, schwarz = gemeinsam, orange = Geburtstag; Ring = Erinnerung
  const c = x.art === 'geburtstag' ? F.orange : /^#[0-9a-f]{6}$/i.test(x.farbe) ? new Color(x.farbe) : F.text,
    p = r.addStack();
  p.size = new Size(7, 7);
  p.cornerRadius = 3.5;
  if (x.art === 'erinnerung') {
    p.borderWidth = 1.5;
    p.borderColor = F.orange;
  } else p.backgroundColor = c;
  r.addSpacer(6);
  if (x.zeit) {
    const z = r.addStack();
    z.size = new Size(breiteZeit, 0);
    schreibe(z, x.zeit, groesse, F.leise);
    z.addSpacer();
  }
  schreibe(r, x.text, groesse, F.text);
  return r;
}
function datum(st, jetzt, gross) {
  schreibe(st, WDL[jetzt.getDay()], 12, F.orange, 'semibold');
  schreibe(st, String(jetzt.getDate()), gross, F.text, 'light');
}
function bauen(groesse, erg, person, jetzt) {
  const w = new ListWidget();
  w.url = PLANER;
  const sperre = groesse.startsWith('accessory');
  if (!sperre) {
    w.backgroundColor = F.grund;
    w.setPadding(14, 14, 14, 14);
  }
  if (!erg.daten) {
    w.refreshAfterDate = new Date(jetzt.getTime() + 15 * 60000);
    if (!sperre) {
      schreibe(w, 'Familienplaner', 13, F.orange, 'semibold');
      w.addSpacer(6);
    }
    schreibe(w, erg.fehler, sperre ? 12 : 15, sperre ? null : F.text, 'regular', 2);
    if (!sperre && erg.fehler !== 'Keine Verbindung') {
      w.addSpacer(4);
      schreibe(w, 'Planer öffnen: Familie › iPhone-Widget', 11, F.leise, 'regular', 3);
      w.addSpacer();
    }
    return w;
  }
  const daten = erg.daten,
    heute = ds(jetzt),
    liste = vorschau(daten, person || daten.person, jetzt),
    essen = mittag(daten, jetzt),
    alt = jetzt - daten.stand > 2 * 36e5 ? `Stand ${daten.stand < pd(heute) ? WD[new Date(daten.stand).getDay()] + ' ' : ''}${hm(new Date(daten.stand))}` : '';
  w.refreshAfterDate = naechstesLaden(liste, jetzt);

  if (sperre) {
    const n = liste[0],
      wann = n && [n.d === heute ? '' : n.d === plus(heute, 1) ? 'Morgen' : WD[pd(n.d).getDay()], n.zeit].filter(Boolean).join(' ');
    if (groesse === 'accessoryInline') schreibe(w, n ? [wann, n.text].filter(Boolean).join(' ') : 'Nichts geplant', 12);
    else if (groesse === 'accessoryCircular') {
      w.addAccessoryWidgetBackground = true;
      w.addSpacer();
      const z = schreibe(w, String(liste.filter(x => x.d === heute).length), 22, null, 'semibold');
      z.centerAlignText();
      schreibe(w, 'heute', 10).centerAlignText();
      w.addSpacer();
    } else {
      schreibe(w, n ? wann || 'Heute' : 'Diese Woche', 12, null, 'semibold');
      schreibe(w, n ? n.text : 'Nichts geplant', 14, null, 'regular', essen.gericht ? 1 : 2);
      if (essen.gericht) schreibe(w, `${essen.kurz}: ${essen.gericht}`, 12);
    }
    return w;
  }

  const tagesliste = (st, max, breite, gr, abstand) =>
    zeilen(liste, heute, max).forEach((x, i) => {
      if (i) st.addSpacer(abstand);
      zeile(st, x, breite, gr);
    });

  if (groesse === 'small') {
    datum(w, jetzt, 30);
    w.addSpacer(4);
    tagesliste(w, 3, 39, 12, 3);
    w.addSpacer();
    if (alt || essen.gericht) schreibe(w, alt || `${essen.kurz}: ${essen.gericht}`, 11, F.leise);
  } else if (groesse === 'medium') {
    const r = w.addStack();
    const l = r.addStack();
    l.layoutVertically();
    l.size = new Size(98, 0);
    datum(l, jetzt, 38);
    l.addSpacer();
    schreibe(l, alt || essen.titel, 10, F.leise);
    schreibe(l, essen.gericht || 'noch offen', 13, essen.gericht ? F.text : F.leise, 'regular', 2);
    r.addSpacer(14);
    const re = r.addStack();
    re.layoutVertically();
    tagesliste(re, 6, 42, 13, 5);
    re.addSpacer();
    r.addSpacer();
  } else {
    const k = w.addStack();
    k.bottomAlignContent();
    const l = k.addStack();
    l.layoutVertically();
    datum(l, jetzt, 40);
    k.addSpacer();
    schreibe(k, alt || `${MON[jetzt.getMonth()]} ${jetzt.getFullYear()}`, 12, F.leise);
    w.addSpacer(10);
    tagesliste(w, 9, 45, 14, 6);
    w.addSpacer();
    schreibe(w, essen.titel, 11, F.leise);
    schreibe(w, essen.gericht || 'noch offen', 14, essen.gericht ? F.text : F.leise);
    w.addSpacer(6);
    const n = daten.einkauf.length;
    schreibe(w, n ? `Einkaufszettel · ${n}` : 'Einkaufszettel', 11, F.leise);
    schreibe(w, n ? daten.einkauf.join(', ') : 'Alles eingekauft', 14, n ? F.text : F.leise);
  }
  return w;
}

/* ---------- In der App: verbinden, Vorschau, trennen ---------- */
async function meldung(titel, text, knoepfe, abbruch) {
  const a = new Alert();
  a.title = titel;
  a.message = text;
  knoepfe.forEach(k => a.addAction(k));
  if (abbruch) a.addCancelAction(abbruch);
  return a.presentAlert();
}
function codeLesen(text) {
  const m = /^FPW1\.([A-Za-z0-9+/=]+)$/.exec(String(text || '').trim());
  if (!m) return null;
  try {
    const z = JSON.parse(Data.fromBase64String(m[1]).toRawString());
    return z.token && z.apiKey && z.projekt && z.familie ? z : null;
  } catch (_) {
    return null;
  }
}
function trennen() {
  if (Keychain.contains(SCHLUESSEL)) Keychain.remove(SCHLUESSEL);
  if (fm.fileExists(datei)) fm.remove(datei);
}
async function verbinden() {
  const i = await meldung(
    'Widget verbinden',
    'Tippe im Planer unter Familie › iPhone-Widget auf „Code kopieren“ und dann hier auf „Code einsetzen“.',
    ['Code einsetzen', 'Planer öffnen'],
    'Abbrechen'
  );
  if (i === 1) Safari.open(PLANER);
  if (i !== 0) return;
  const z = codeLesen(Pasteboard.paste());
  if (!z) return meldung('Kein Code gefunden', 'In der Zwischenablage liegt kein Code aus dem Planer. Kopiere ihn dort noch einmal.', ['OK']);
  trennen();
  Keychain.set(SCHLUESSEL, JSON.stringify(z));
  Pasteboard.copy(''); // der Code soll nicht in der Zwischenablage liegen bleiben
  const erg = await holen(new Date());
  if (!erg.daten) return meldung('Das hat nicht geklappt', erg.fehler, ['OK']);
  await meldung('Verbunden', 'Jetzt auf dem Home-Bildschirm ein Scriptable-Widget hinzufügen und darin dieses Skript auswählen.', ['Vorschau zeigen']);
  await bauen('medium', erg, '', new Date()).presentMedium();
}
async function menue() {
  if (!Keychain.contains(SCHLUESSEL)) return verbinden();
  const i = await meldung('Familienplaner-Widget', 'Das Widget ist verbunden.', ['Vorschau klein', 'Vorschau mittel', 'Vorschau groß', 'Neu verbinden', 'Verbindung trennen'], 'Schließen');
  if (i === 3) return verbinden();
  if (i === 4) {
    trennen();
    return meldung('Getrennt', 'Zugang und gemerkte Einträge sind von diesem iPhone gelöscht.', ['OK']);
  }
  if (i < 0) return;
  const g = ['small', 'medium', 'large'][i],
    jetzt = new Date(),
    w = bauen(g, await holen(jetzt), '', jetzt);
  await w['present' + g[0].toUpperCase() + g.slice(1)]();
}

if (config.runsInWidget) {
  const jetzt = new Date(),
    p = String(args.widgetParameter || '').trim().toLowerCase();
  Script.setWidget(bauen(config.widgetFamily || 'small', await holen(jetzt), p === 'alle' ? 'alle' : '', jetzt));
} else await menue();
Script.complete();
