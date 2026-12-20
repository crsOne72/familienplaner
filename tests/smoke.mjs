// Kurztest für den Familienplaner: startet die App mit Beispieldaten (nur lokal, ohne Firebase),
// öffnet jeden Bereich und die wichtigsten Dialoge auf Computer- und Handybreite und meldet JavaScript-Fehler.
//
//   node tests/smoke.mjs                 Test laufen lassen
//   node tests/smoke.mjs --save DIR      zusätzlich das gerenderte HTML jedes Schritts in DIR ablegen
//   node tests/smoke.mjs --compare DIR   gerendertes HTML mit einer früheren Ablage vergleichen
//
// Braucht Playwright mit Chromium (im Ordner tests: npm ci && npx playwright install chromium).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));
const PORT = 4173;
const NOW = new Date('2026-12-14T08:00:00+01:00'); // Montag, KW 51
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const SAVE = arg('--save'), COMPARE = arg('--compare');

// Bereiche und Schritte. Jeder Schritt: Name, Ziel-Adresse (#…), optional Klicks danach, welcher Teil
// verglichen wird (Standard #main) und ob der Schritt nur auf 'desktop' oder 'handy' läuft.
const STEPS = [
  ['woche', '#woche'],
  ['woche-tag-mi', '#woche', ['[data-act="wkDay"][data-d="2026-12-16"]'], '#main', 'handy'],
  ['woche-liste', '#woche', ['[data-act="wkMode"][data-k="liste"]'], '#main', 'handy'],
  ['woche-filter', '#woche', ['[data-act="flt"][data-k="frau"]']],
  ['woche-weiter', '#woche', ['[data-act="wk"][data-n="7"]']],
  ['monat', '#monat'],
  ['monat-tag', '#monat', ['[data-act="day"][data-d="2026-12-16"]']],
  ['monat-filter', '#monat', ['[data-act="flt"][data-k="frau"]']],
  ['monat-zur-woche', '#monat', ['[data-act="day"][data-d="2026-12-22"]', '[data-act="wkShow"]']],
  ['jahr', '#monat', ['[data-act="calV"][data-k="jahr"]']],
  ['urlaub', '#urlaub'],
  ['reise', '#urlaub', ['[data-act="tripSel"][data-id="u1"]']],
  ['reise-notizen', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="tTab"][data-k="notizen"]']],
  ['reise-pack', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="tTab"][data-k="pack"]']],
  ['reise-budget', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="tTab"][data-k="budget"]']],
  ['reise-aufgaben', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="tTab"][data-k="aufg"]']],
  ['essen', '#essen'],
  ['essen-weiter', '#essen', ['[data-act="wk"][data-n="7"]']],
  ['einkauf', '#einkauf'],
  ['erinnerungen', '#erinnerungen'],
  ['notizen', '#notizen'],
  ['kontakte', '#kontakte'],
  ['geburtstage', '#geburtstage'],
  ['geburtstage-gruppe', '#geburtstage', ['[data-act="bdG"][data-k="Familie"]']],
  ['alte-adresse-geburtstag', '#geburtstag'],
  ['mehr', '#mehr'],
  ['alte-adresse', '#uebersicht'],
  // Dialoge
  ['dlg-termin-neu', '#monat', ['[data-act="newEv"]'], '#mb'],
  ['dlg-termin', '#monat', ['[data-act="day"][data-d="2026-12-14"]', '[data-act="ev"][data-id="t1"]'], '#mb'],
  ['dlg-termin-zeile', '#woche', ['[data-act="newEv"][data-w="tochter"]'], '#mb'],
  ['dlg-essen', '#woche', ['[data-act="meal"]'], '#mb'],
  ['dlg-erinnerung', '#erinnerungen', ['[data-act="remNew"]'], '#mb'],
  ['dlg-notiz', '#notizen', ['[data-act="noteNew"]'], '#mb'],
  ['dlg-kontakt', '#kontakte', ['[data-act="ctNew"]'], '#mb'],
  ['dlg-geburtstag-neu', '#geburtstage', ['[data-act="bdNew"]'], '#mb'],
  ['dlg-geburtstag', '#geburtstage', ['[data-act="bd"][data-id="b1"]'], '#mb'],
  ['dlg-geburtstag-woche', '#woche', ['[data-act="bd"][data-id="b2"]'], '#mb'],
  ['dlg-geburtstag-monat', '#monat', ['[data-act="day"][data-d="2026-12-16"]', '.bdl [data-act="bd"][data-id="b3"]'], '#mb'],
  ['dlg-urlaub', '#urlaub', ['[data-act="auNew"]'], '#mb'],
  ['dlg-reise', '#urlaub', ['[data-act="tripNew"]'], '#mb'],
  ['dlg-unterkunft', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="ukNew"]'], '#mb'],
  ['dlg-buchung', '#urlaub', ['[data-act="tripSel"][data-id="u1"]', '[data-act="ukBook"][data-id="x1"]'], '#mb'],
  ['dlg-familie', '#woche', ['#fam'], '#mb'],
  ['mein-tag', '#woche', ['[data-act="meinTag"]'], '#hib'],
  ['plus', '#woche', ['#fab, #neu'], '#pop'],
];


// Abläufe: Name, Adresse, Bedienung, Prüfung im gespeicherten Stand
const FLOWS = [
  ['Einkauf dazu', '#einkauf', async p => { await p.fill('#neu-einkauf', 'Kaffee'); await p.press('#neu-einkauf', 'Enter'); },
    d => d.einkauf.some(x => x.text === 'Kaffee' && !x.erledigt)],
  ['Einkauf in der Woche', '#woche', async p => { await p.fill('#wk-einkauf', 'Tee'); await p.press('#wk-einkauf', 'Enter'); },
    d => d.einkauf.some(x => x.text === 'Tee')],
  ['Einkauf abhaken', '#einkauf', p => p.click('[data-act="shop"][data-id="e1"]'), d => d.einkauf.find(x => x.id === 'e1').erledigt],
  ['Termin anlegen', '#monat', async p => { await p.click('[data-act="newEv"]'); await p.fill('#mb [name=titel]', 'Elternabend'); await p.click('#mf [type=submit]'); },
    d => d.termine.some(x => x.titel === 'Elternabend' && x.datum === '2026-12-14')],
  ['Termin aus der Tafel', '#woche', async p => { await p.click('[data-act="newEv"][data-w="tochter"][data-d="2026-12-17"]'); await p.fill('#mb [name=titel]', 'Klausur'); await p.click('#mf [type=submit]'); },
    d => d.termine.some(x => x.titel === 'Klausur' && x.datum === '2026-12-17' && x.wer.join() === 'tochter')],
  ['Mittagessen aus der Tafel', '#woche', async p => { await p.click('[data-act="meal"][data-d="2026-12-18"]'); await p.fill('#mb [name=gericht]', 'Pfannkuchen'); await p.fill('#mb [name=zutaten]', 'Eier, Mehl'); await p.click('#mf [type=submit]'); },
    d => { const w = d.essen.find(x => x.id === '2026-W51'); return w.tage[4].gericht === 'Pfannkuchen' && w.tage[0].gericht === 'Linsensuppe'; }],
  ['Erinnerung erledigt', '#erinnerungen', p => p.click('[data-act="rem"][data-id="r1"]'), d => d.erinnerungen.find(x => x.id === 'r1').erledigt],
  ['Essen eintragen', '#essen', async p => { await p.fill('#m-g-2', 'Gulasch'); await p.locator('#m-g-2').blur(); },
    d => d.essen.find(x => x.id === '2026-W51').tage[2].gericht === 'Gulasch'],
  ['Zutaten auf den Zettel', '#essen', p => p.click('[data-act="toShop"]'), d => d.einkauf.some(x => x.text === 'Linsen')],
  ['Letzte Woche übernehmen', '#essen', p => p.click('[data-act="essCopy"]'), d => d.essen.find(x => x.id === '2026-W51').tage[4].gericht === 'Pfannkuchen'],
  ['Packliste dazu', '#urlaub', async p => { await p.click('[data-act="tripSel"][data-id="u1"]'); await p.click('[data-act="tTab"][data-k="pack"]'); await p.fill('form[data-form="trip"] [name=t]', 'Fernglas'); await p.press('form[data-form="trip"] [name=t]', 'Enter'); },
    d => d.urlaub.find(x => x.id === 'u1').packliste.some(x => x.text === 'Fernglas')],
  ['Unterkunft abstimmen', '#urlaub', async p => { await p.click('[data-act="tripSel"][data-id="u1"]'); await p.click('[data-act="tTab"][data-k="unterkunft"]'); await p.click('[data-act="ukVote"][data-id="x2"][data-k="1"]'); },
    d => d.unterkuenfte.find(x => x.id === 'x2').stimmen.christian === 1],
  ['Geburtstag anlegen', '#geburtstage', async p => { await p.click('[data-act="bdNew"]'); await p.fill('#mb [name=name]', 'Opa Heinz'); await p.selectOption('#mb [name=tag]', '7'); await p.selectOption('#mb [name=monat]', '3'); await p.fill('#mb [name=jahr]', '1944'); await p.click('#mf [type=submit]'); },
    d => d.geburtstage.some(x => x.name === 'Opa Heinz' && x.tag === 7 && x.monat === 3 && x.jahr === 1944)],
  ['Geschenk abhaken', '#geburtstage', p => p.click('[data-act="bdGift"][data-id="b2"]'), d => d.geburtstage.find(x => x.id === 'b2').besorgt === '2026'],
  ['Geburtstage aus Terminen', '#geburtstage', p => p.click('[data-act="bdImport"]'),
    d => !d.termine.some(x => x.id === 't4') && d.geburtstage.some(x => x.name === 'Tante Ute' && x.tag === 18 && x.monat === 12 && x.jahr === '' && x.push === '')],
  ['Kontakt suchen', '#kontakte', async p => { await p.fill('#ksuche', 'Notruf'); },
    d => true]
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = normalize(join(ROOT, p));
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(await readFile(f));
}).listen(PORT);

// Jede Datei unter js/ muss in js/dateien.js stehen, sonst fehlt sie offline und beim Selbst-Update.
const listed = new Function('self', (await readFile(join(ROOT, 'js/dateien.js'), 'utf8')) + ';return self.FP_DATEIEN')({});
const problems = [];
const walk = async d => (await readdir(join(ROOT, d), { withFileTypes: true })).flatMap(e => e.isDirectory() ? [] : [d + '/' + e.name]);
for (const d of ['js', 'js/core', 'js/views', 'js/features'])
  for (const f of existsSync(join(ROOT, d)) ? await walk(d) : []) if (f.endsWith('.js') && !listed.includes(f)) problems.push('fehlt in js/dateien.js: ' + f);

const browser = await chromium.launch();
const results = {};

async function run(label, ctxOpts) {
  const ctx = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin', ...ctxOpts });
  // Ohne Firebase: Der Planer speichert dann nur im Browser und nimmt die Beispieldaten.
  await ctx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG={familie:'familie',firebase:{},vapidKey:''};" }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(([data]) => {
    if (sessionStorage.getItem('fp-test')) return;
    sessionStorage.setItem('fp-test', '1');
    localStorage.setItem('familienplaner-v1', data);
    localStorage.setItem('familienplaner-ich', 'christian');
    localStorage.setItem('familienplaner-heute-gezeigt', '2026-12-14|christian');
  }, [JSON.stringify(FIXTURE)]);
  for (const [name, hash, clicks = [], sel = '#main', only] of STEPS) {
    if (only && only !== label) continue;
    const page = await ctx.newPage();
    await page.clock.setFixedTime(NOW);
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(`http://localhost:${PORT}/${hash}`);
    await page.waitForFunction(() => document.querySelector('#main .card, #main section, #main h2'), null, { timeout: 5000 }).catch(() => errs.push('Ansicht leer'));
    for (const c of clicks) {
      const el = page.locator(c).locator('visible=true').first();
      if (!(await el.count())) { errs.push('nicht gefunden: ' + c); break; }
      await el.click();
      await page.waitForTimeout(80);
    }
    const html = await page.locator(sel).first().innerHTML().catch(() => '');
    if (!html.trim()) errs.push('leer: ' + sel);
    if (errs.length) problems.push(`${label} ${name}: ${errs.join(' | ')}`);
    results[`${label}-${name}`] = html;
    await page.close();
  }
  await ctx.close();
}


// Abläufe mit Speichern: Es wird geprüft, ob die Einträge danach im Speicher stehen.
async function flows(label, ctxOpts) {
  const ctx = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin', ...ctxOpts });
  await ctx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG={familie:'familie',firebase:{},vapidKey:''};" }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(([data]) => {
    if (localStorage.getItem('familienplaner-v1')) return;
    localStorage.setItem('familienplaner-v1', data);
    localStorage.setItem('familienplaner-ich', 'christian');
    localStorage.setItem('familienplaner-heute-gezeigt', '2026-12-14|christian');
  }, [JSON.stringify(FIXTURE)]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('familienplaner-v1')));
  const step = async (name, fn, check) => {
    try { await fn(); await page.waitForTimeout(150); const d = await data(); if (!check(d)) errs.push('nicht gespeichert: ' + name); }
    catch (e) { errs.push(name + ': ' + e.message.split('\n')[0]); }
  };
  for (const [name, hash, fn, check] of FLOWS) {
    await page.goto(`http://localhost:${PORT}/${hash}`);
    await page.waitForSelector('#main section, #main .card');
    await step(name, () => fn(page), check);
  }
  if (errs.length) problems.push(`${label} Abläufe: ${errs.join(' | ')}`);
  await ctx.close();
}

await run('desktop', { viewport: { width: 1366, height: 900 } });
await run('handy', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await flows('desktop', { viewport: { width: 1366, height: 900 } });
await browser.close();
server.close();

if (SAVE) {
  await mkdir(SAVE, { recursive: true });
  for (const [k, v] of Object.entries(results)) await writeFile(join(SAVE, k + '.html'), v);
}
if (COMPARE) {
  for (const [k, v] of Object.entries(results)) {
    const f = join(COMPARE, k + '.html');
    const old = existsSync(f) ? await readFile(f, 'utf8') : null;
    if (old === null) console.log('neu:', k);
    else if (old !== v) problems.push(`abweichend: ${k}`);
  }
}
console.log(`${Object.keys(results).length} Schritte geprüft.`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('Alles in Ordnung.');
