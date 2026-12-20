// Verschickt fällige Erinnerungen, Termine und Geburtstage als Push-Nachricht aufs Handy.
// Läuft alle 15 Minuten als GitHub-Auftrag (.github/workflows/push.yml).
// Zugang: Dienstkonto-Schlüssel aus der Firebase-Konsole im GitHub-Secret FIREBASE_SERVICE_ACCOUNT.
//
// Firestore unter planer/<familie>/…:
//   push/<geraet>           {person, token, uid, geraet, ts, probe?}  von jedem Gerät, das Push eingeschaltet hat
//   pushlog/<schluessel>    {ts}                                      schon verschickt (gegen Doppelversand)
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { faellig } from './plan.mjs';

const FAMILIE = process.env.FAMILIE || 'familie';
const TROCKEN = process.argv.includes('--trocken'); // nur anzeigen, nichts senden
const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { console.log('Kein Secret FIREBASE_SERVICE_ACCOUNT hinterlegt – nichts zu tun.'); process.exit(0); }

initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();
const fcm = getMessaging();
const col = c => db.collection('planer').doc(FAMILIE).collection(c);
const docs = async c => (await col(c).get()).docs.map(d => ({ ...d.data(), id: d.id }));

const [termine, erinnerungen, geburtstage, geraete] = await Promise.all([docs('termine'), docs('erinnerungen'), docs('geburtstage'), docs('push')]);
const aktiv = geraete.filter(g => g.token);
console.log(`${aktiv.length} Gerät(e) mit Push, ${termine.length} Termine, ${erinnerungen.length} Erinnerungen, ${geburtstage.length} Geburtstage`);

// Ungültige Geräte (App gelöscht, Erlaubnis entzogen) werden aus der Liste entfernt.
const WEG = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

async function senden(ziele, msg) {
  if (TROCKEN) { console.log('  (trocken)', ziele.map(g => g.person).join(', '), '|', msg.titel, '|', msg.text); return { ok: ziele.length, fehl: [] }; }
  const res = await fcm.sendEach(ziele.map(g => ({
    token: g.token,
    // Nur Daten: Die Anzeige übernimmt sw.js im Planer (gleich auf iPhone, Android und PC).
    data: { titel: msg.titel, text: msg.text, ziel: msg.ziel || '', tag: msg.key },
    webpush: { headers: { Urgency: 'high', TTL: String(6 * 3600) } }
  })));
  let ok = 0; const fehl = [];
  await Promise.all(res.responses.map(async (r, i) => {
    if (r.success) { ok++; return; }
    const code = r.error && r.error.code;
    console.log(`  Fehler bei Gerät ${ziele[i].id}: ${code}`);
    if (WEG.has(code)) await col('push').doc(ziele[i].id).delete();
    else fehl.push(ziele[i]);
  }));
  return { ok, fehl };
}

let n = 0;
for (const msg of faellig({ termine, erinnerungen, geburtstage })) {
  let ziele = aktiv.filter(g => !msg.personen.length || msg.personen.includes(g.person));
  if (!ziele.length) continue;
  // Pro Gerät erst den Eintrag anlegen: create() schlägt fehl, wenn es ihn schon gibt. So geht nichts doppelt raus,
  // auch wenn sich zwei Läufe überschneiden. Ging die Zustellung schief, wird der Eintrag wieder gelöscht,
  // damit der nächste Lauf es für dieses Gerät noch einmal versucht.
  const log = g => col('pushlog').doc(`${msg.key}__${g.id}`);
  if (!TROCKEN) ziele = (await Promise.all(ziele.map(g => log(g).create({ ts: Date.now() }).then(() => g, () => null)))).filter(Boolean);
  if (!ziele.length) continue;
  console.log(`Sende ${msg.key} an ${ziele.length} Gerät(e)`);
  let fehl;
  try { const r = await senden(ziele, msg); n += r.ok; fehl = r.fehl; }
  catch (e) { console.log('  Versand fehlgeschlagen:', e.message); fehl = ziele; }
  if (!TROCKEN) await Promise.all(fehl.map(g => log(g).delete().catch(() => {})));
}

// Probe-Nachricht: im Planer unter Familie > Benachrichtigungen angefordert
for (const g of aktiv.filter(g => g.probe && !(g.probeGesendet >= g.probe))) {
  console.log(`Probe an Gerät ${g.id}`);
  try {
    const r = await senden([g], { key: 'probe-' + g.id, titel: 'Familienplaner', text: 'Probe angekommen. Push-Nachrichten funktionieren auf diesem Gerät.', ziel: '#woche' });
    if (!TROCKEN && r.ok) await col('push').doc(g.id).set({ probeGesendet: Date.now() }, { merge: true });
    n += r.ok;
  } catch (e) { console.log('  Probe fehlgeschlagen:', e.message); }
}

// Aufräumen: Versand-Einträge älter als 14 Tage löschen
if (!TROCKEN) {
  const alt = await col('pushlog').where('ts', '<', Date.now() - 14 * 864e5).get();
  await Promise.all(alt.docs.map(d => d.ref.delete()));
}
console.log(`Fertig: ${n} Nachricht(en) verschickt.`);
