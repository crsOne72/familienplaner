// Testet widget/familienplaner-widget.js ohne iPhone: Die Scriptable-Umgebung (Request, Keychain, ListWidget …)
// ist hier nachgebaut, Firestore antwortet mit den Beispieldaten aus fixture.json.
//   node --test tests/widget.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

process.env.TZ = 'Europe/Berlin';
const QUELLE = await readFile(new URL('../widget/familienplaner-widget.js', import.meta.url), 'utf8');
const FIXTURE = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));
const KEY = 'familienplaner-widget';
const ZUGANG = { token: 'geheim', apiKey: 'k', projekt: 'p', familie: 'familie', person: 'christian' };
export const CODE = 'FPW1.' + Buffer.from(JSON.stringify(ZUGANG)).toString('base64');

// JavaScript-Wert -> Firestore-REST-Format
const fs = v =>
  v === null ? { nullValue: null }
  : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : Array.isArray(v) ? { arrayValue: v.length ? { values: v.map(fs) } : {} }
  : typeof v === 'object' ? { mapValue: { fields: fsF(v) } }
  : { stringValue: v };
const fsF = o => Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'id').map(([k, v]) => [k, fs(v)]));
const roh = v => ('arrayValue' in v ? v.arrayValue.values.map(roh) : Object.values(v)[0]);
const passt = (o, w) => {
  if (!w) return true;
  if (w.compositeFilter) return w.compositeFilter.filters.every(f => passt(o, f));
  const { field, op, value } = w.fieldFilter, a = o[field.fieldPath], b = roh(value);
  if (a === undefined || (op !== 'IN' && typeof a !== typeof b)) return false;
  return { EQUAL: a === b, GREATER_THAN_OR_EQUAL: a >= b, LESS_THAN: a < b, IN: Array.isArray(b) && b.includes(a) }[op];
};

export async function starte({ jetzt, familie = 'medium', parameter = null, daten = FIXTURE, netz = 'ok', keychain = { [KEY]: JSON.stringify(ZUGANG) }, dateien = {}, app = null }) {
  const log = { anfragen: [], widget: null, meldungen: [], paste: app && app.paste, keychain, dateien };
  class Knoten {
    constructor(art, text) { this.art = art; this.text = text; this.kinder = []; }
    addText(t) { assert.equal(typeof t, 'string'); return this.neu('text', t); }
    addStack() { return this.neu('stack'); }
    addSpacer(n) { return this.neu('spacer', n); }
    neu(a, t) { const k = new Knoten(a, t); this.kinder.push(k); return k; }
    setPadding(...p) { this.padding = p; }
    layoutVertically() { this.vertikal = true; }
    centerAlignContent() { this.ausrichtung = 'center'; }
    bottomAlignContent() { this.ausrichtung = 'flex-end'; }
    centerAlignText() { this.mitte = true; }
    async presentMedium() { log.widget = this; }
    async presentSmall() { log.widget = this; }
    async presentLarge() { log.widget = this; }
  }
  class Request {
    constructor(url) { this.url = url; this.method = 'GET'; }
    async loadJSON() {
      log.anfragen.push({ url: this.url, method: this.method, body: this.body });
      if (netz === 'aus') throw new Error('offline');
      const antwort = (statusCode, j) => { this.response = { statusCode }; return j; };
      if (this.url.startsWith('https://securetoken.googleapis.com/')) {
        if (netz === 'abgelaufen') return antwort(400, { error: { message: 'TOKEN_EXPIRED' } });
        assert.match(this.body, /refresh_token=geheim/);
        return antwort(200, { id_token: 'ausweis', refresh_token: 'geheim' });
      }
      assert.equal(this.headers.Authorization, 'Bearer ausweis');
      const pfad = this.url.split('/documents/planer/familie')[1];
      if (netz === 'gesperrt') return antwort(403, pfad === ':runQuery' ? [{ error: {} }] : { error: {} });
      if (pfad === ':runQuery') {
        const q = JSON.parse(this.body).structuredQuery, c = q.from[0].collectionId;
        const t = (daten[c] || []).filter(o => passt(o, q.where));
        return antwort(200, t.length ? t.map(o => ({ document: { name: 'x/' + c + '/' + o.id, fields: fsF(o) } })) : [{ readTime: 'x' }]);
      }
      const [, c, id] = pfad.split('/'), o = (daten[c] || []).find(x => x.id === id);
      return o ? antwort(200, { fields: fsF(o) }) : antwort(404, { error: {} });
    }
  }
  class Color { constructor(hex) { this.hex = hex; } static dynamic(hell, dunkel) { return { hell, dunkel }; } }
  class Datum extends Date { constructor(...a) { a.length ? super(...a) : super(jetzt); } }
  class Alert {
    addAction() {} addCancelAction() {}
    async presentAlert() { log.meldungen.push(this.title); return app.antworten.shift() ?? -1; }
  }
  const umgebung = {
    Request, Color, Alert, Date: Datum,
    ListWidget: class extends Knoten { constructor() { super('widget'); this.vertikal = true; } },
    Size: class { constructor(width, height) { Object.assign(this, { width, height }); } },
    Font: Object.fromEntries(['regular', 'light', 'semibold'].map(a => [a + 'SystemFont', n => ({ art: a, groesse: n })])),
    Keychain: { contains: k => k in keychain, get: k => keychain[k], set: (k, v) => { keychain[k] = v; }, remove: k => { delete keychain[k]; } },
    FileManager: { local: () => ({ libraryDirectory: () => '/l', joinPath: (a, b) => a + '/' + b, fileExists: f => f in dateien, remove: f => { delete dateien[f]; },
      readString: f => { if (!(f in dateien)) throw new Error('fehlt'); return dateien[f]; }, writeString: (f, s) => { dateien[f] = s; } }) },
    Data: { fromBase64String: s => ({ toRawString: () => Buffer.from(s, 'base64').toString() }) },
    Pasteboard: { paste: () => log.paste, copy: s => { log.paste = s; } },
    Safari: { open() {} },
    Script: { setWidget: w => { log.widget = w; }, complete() {} },
    config: { runsInWidget: !app, widgetFamily: app ? null : familie },
    args: { widgetParameter: parameter },
    console: { warn() {} }
  };
  const Async = (async () => {}).constructor;
  await new Async(...Object.keys(umgebung), QUELLE)(...Object.values(umgebung));
  return log;
}
export const texte = k => (k.art === 'text' ? [k.text] : k.kinder.flatMap(texte));
const um = s => new Date(s);

test('Montagmorgen: eigene Termine, fällige Erinnerung, Geburtstag, Mittagessen', async () => {
  const { widget } = await starte({ jetzt: um('2026-12-14T08:00:00') }), t = texte(widget);
  for (const x of ['Montag', '14', 'Mia wird 18', 'Kfz-Versicherung kündigen', '09:30', 'Zahnarzt', 'Linsensuppe']) assert.ok(t.includes(x), x + ' fehlt: ' + t);
  assert.ok(!t.includes('Altpapier'), 'Erinnerung der Frau gehört nicht hierher');
});
test('Parameter „alle“ zeigt die ganze Familie', async () => {
  const { widget } = await starte({ jetzt: um('2026-12-14T08:00:00'), familie: 'large', parameter: ' Alle ' }), t = texte(widget);
  assert.ok(t.includes('Altpapier'));
  assert.ok(t.includes('Milch, Brot'), 'nur Offenes auf dem Einkaufszettel');
});
test('Wöchentlicher Termin erscheint am richtigen Tag', async () => {
  const { widget } = await starte({ jetzt: um('2026-12-15T08:00:00'), parameter: 'alle' }), t = texte(widget);
  assert.ok(t.includes('Sport') && t.includes('Morgen') && t.indexOf('Sport') < t.indexOf('Morgen'), String(t));
});
test('Vergangenes verschwindet, ab 15 Uhr zählt das Essen von morgen', async () => {
  const { widget } = await starte({ jetzt: um('2026-12-14T16:00:00') }), t = texte(widget);
  assert.ok(!t.includes('Zahnarzt'));
  assert.ok(t.includes('Mittagessen morgen') && t.includes('Spaghetti'));
});
test('Neu laden, sobald ein Termin endet, sonst nach 30 Minuten', async () => {
  assert.equal(+(await starte({ jetzt: um('2026-12-14T09:45:00') })).widget.refreshAfterDate, +um('2026-12-14T10:00:00'));
  assert.equal(+(await starte({ jetzt: um('2026-12-14T08:00:00') })).widget.refreshAfterDate, +um('2026-12-14T08:30:00'));
  assert.equal(+(await starte({ jetzt: um('2026-12-14T23:50:00') })).widget.refreshAfterDate, +um('2026-12-15T00:01:00'));
});
test('Mehrtägiges, das schon läuft, und Kalenderwoche über den Jahreswechsel', async () => {
  const daten = { ...FIXTURE, termine: [{ id: 'a', titel: 'Skifahren', datum: '2026-12-28', bis: '2027-01-03', zeit: '09:00', wer: [], wdh: 'keine' }],
    essen: [{ id: '2026-W53', tage: { 4: { gericht: 'Raclette' } } }], geburtstage: [], erinnerungen: [] };
  const t = texte((await starte({ jetzt: um('2027-01-01T12:00:00'), daten })).widget);
  assert.ok(t.includes('Skifahren') && t.includes('Raclette') && !t.includes('09:00'));
});
test('Fragt nur lesend ab', async () => {
  const { anfragen } = await starte({ jetzt: um('2026-12-14T08:00:00') });
  for (const a of anfragen.slice(1)) assert.ok(a.method === 'GET' || a.url.endsWith(':runQuery'), a.method + ' ' + a.url);
});
test('Ohne Netz: letzter Stand mit Hinweis, nach 3 Tagen nicht mehr', async () => {
  const dateien = {};
  await starte({ jetzt: um('2026-12-14T08:00:00'), dateien });
  assert.ok(!JSON.stringify(dateien).includes('geheim'), 'kein Schlüssel im Zwischenspeicher');
  const t = texte((await starte({ jetzt: um('2026-12-14T11:00:00'), dateien, netz: 'aus' })).widget);
  assert.ok(t.includes('Stand 08:00') && t.includes('Linsensuppe'));
  assert.ok(texte((await starte({ jetzt: um('2026-12-18T11:00:00'), dateien, netz: 'aus' })).widget).includes('Keine Verbindung'));
});
test('Abgelaufener Schlüssel, gesperrtes Konto, nicht verbunden', async () => {
  const jetzt = um('2026-12-14T08:00:00');
  assert.ok(texte((await starte({ jetzt, netz: 'abgelaufen' })).widget).includes('Bitte neu verbinden'));
  assert.ok(texte((await starte({ jetzt, netz: 'gesperrt' })).widget).includes('Kein Zugriff'));
  assert.ok(texte((await starte({ jetzt, keychain: {} })).widget).includes('Noch nicht verbunden'));
});
test('Alle Größen, auch mit leerem Planer', async () => {
  for (const daten of [FIXTURE, {}])
    for (const familie of ['small', 'medium', 'large', 'accessoryInline', 'accessoryRectangular', 'accessoryCircular'])
      assert.ok(texte((await starte({ jetzt: um('2026-12-14T08:00:00'), familie, daten })).widget).length, familie);
});
test('Verbinden in der App: Code einsetzen, Zwischenablage leeren; Trennen löscht alles', async () => {
  const jetzt = um('2026-12-14T08:00:00'), keychain = {}, dateien = {};
  const a = await starte({ jetzt, keychain, dateien, app: { paste: CODE, antworten: [0, 0] } });
  assert.deepEqual(a.meldungen, ['Widget verbinden', 'Verbunden']);
  assert.equal(JSON.parse(keychain[KEY]).token, 'geheim');
  assert.equal(a.paste, '');
  assert.ok(texte(a.widget).includes('Zahnarzt'));
  await starte({ jetzt, keychain, dateien, app: { antworten: [4, 0] } });
  assert.deepEqual([keychain, dateien], [{}, {}]);
  const c = await starte({ jetzt, keychain, dateien, app: { paste: 'irgendwas', antworten: [0, 0] } });
  assert.deepEqual(c.meldungen, ['Widget verbinden', 'Kein Code gefunden']);
});
