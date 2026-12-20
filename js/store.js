// Speicher für den Familienplaner.
// Zwei Varianten mit derselben Schnittstelle:
//  - lokal:    Daten bleiben im Browser dieses Geräts (localStorage)
//  - firebase: Daten liegen in Firestore, alle angemeldeten Familienmitglieder sehen dieselben Daten live
import { CONFIG } from './config.js';

export const COLS = ['termine','essen','einkauf','notizen','erinnerungen','kontakte','urlaub','arbeitsurlaub','familie','unterkuenfte','geburtstage'];
// Anhänge (z. B. Buchungsbestätigungen) liegen in einer eigenen Sammlung "dateien" und werden nur bei Bedarf geladen.
const FILES = 'dateien';

// Verschmilzt b in a (verschachtelte Objekte werden zusammengeführt, alles andere ersetzt).
export function deepMerge(a, b) {
  const o = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) {
    o[k] = v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? deepMerge(o[k], v) : v;
  }
  return o;
}
const FIREBASE_VERSION = '13.4.0';

// onData(sammlung, liste) wird bei jeder Änderung aufgerufen.
// onState(zustand, fehler) meldet: 'ok', 'login' (Anmeldung nötig), 'denied' (Konto nicht freigeschaltet), 'error'.
export async function createStore(onData, onState) {
  const fb = CONFIG.firebase || {};
  if (fb.apiKey && fb.projectId) {
    try { return await firebaseStore(onData, onState); }
    catch (e) { console.error(e); onState('error', e); }
  }
  return localStore(onData, onState);
}

function localStore(onData, onState) {
  const KEY = 'familienplaner-v1';
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { raw = {}; }
  const S = {};
  COLS.forEach(c => { S[c] = Array.isArray(raw[c]) ? raw[c] : []; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { onState('error', e); } };
  setTimeout(() => { COLS.forEach(c => onData(c, S[c].slice())); onState('ok'); }, 0);
  return {
    mode: 'lokal',
    label: 'Nur auf diesem Gerät gespeichert',
    async put(c, id, body, quiet) {
      const a = S[c], i = a.findIndex(x => x.id === id), v = { ...body, id };
      if (i >= 0) a[i] = v; else a.push(v);
      save(); if (!quiet) onData(c, a.slice());
    },
    async del(c, id) { S[c] = S[c].filter(x => x.id !== id); save(); onData(c, S[c].slice()); },
    // Teil-Änderung: nur die übergebenen Felder (auch verschachtelt) werden überschrieben.
    async merge(c, id, part) {
      const a = S[c], i = a.findIndex(x => x.id === id), v = { ...deepMerge(i >= 0 ? a[i] : {}, part), id };
      if (i >= 0) a[i] = v; else a.push(v);
      save(); onData(c, a.slice());
    },
    async putFile(id, body) { localStorage.setItem('familienplaner-datei-' + id, JSON.stringify(body)); },
    async getFile(id) { try { return JSON.parse(localStorage.getItem('familienplaner-datei-' + id) || 'null'); } catch (e) { return null; } },
    async delFile(id) { localStorage.removeItem('familienplaner-datei-' + id); }
  };
}

async function firebaseStore(onData, onState) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
  const [{ initializeApp }, A, F] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')
  ]);
  const app = initializeApp(CONFIG.firebase);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() });
  const fam = CONFIG.familie || 'familie';
  const col = c => F.collection(db, 'planer', fam, c);
  let unsubs = [];
  const store = {
    mode: 'firebase',
    label: 'Verbinde …',
    user: null,
    // Popup klappt fast überall; wenn ein Browser oder die Handy-App es blockiert, per Weiterleitung anmelden.
    login: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(e => {
      if (e && /popup-blocked|operation-not-supported/.test(e.code || '')) return A.signInWithRedirect(auth, new A.GoogleAuthProvider());
      throw e;
    }),
    logout: () => A.signOut(auth),
    async put(c, id, body) { await F.setDoc(F.doc(col(c), id), body); },
    async del(c, id) { await F.deleteDoc(F.doc(col(c), id)); },
    // Teil-Änderung: Firestore führt verschachtelte Felder zusammen. So überschreiben sich zwei Personen nicht,
    // wenn sie gleichzeitig abstimmen oder kommentieren.
    async merge(c, id, part) { await F.setDoc(F.doc(col(c), id), part, { merge: true }); },
    async putFile(id, body) { await F.setDoc(F.doc(col(FILES), id), body); },
    async getFile(id) { const d = await F.getDoc(F.doc(col(FILES), id)); return d.exists() ? d.data() : null; },
    async delFile(id) { await F.deleteDoc(F.doc(col(FILES), id)); },
    // Push-Nachrichten: Geräte-Kennung (Token) von Firebase Cloud Messaging holen bzw. löschen.
    // reg ist die Anmeldung von sw.js, der die Nachrichten anzeigt.
    async pushToken(reg) {
      const M = await import(base + 'firebase-messaging.js');
      if (!(await M.isSupported())) throw new Error('Push wird von diesem Browser nicht unterstützt');
      return M.getToken(M.getMessaging(app), { vapidKey: CONFIG.vapidKey, serviceWorkerRegistration: reg });
    },
    async pushDelete() {
      const M = await import(base + 'firebase-messaging.js');
      try { await M.deleteToken(M.getMessaging(app)); } catch (e) { console.warn(e); }
    }
  };
  // Einmalige Übernahme: Was vor der Firebase-Einrichtung nur lokal in diesem Browser gespeichert war,
  // wird beim ersten Anmelden hochgeladen. Einträge, die es in Firebase schon gibt, bleiben unverändert.
  // Die lokale Kopie bleibt als Sicherung im Browser liegen.
  async function migrateLocal() {
    const KEY = 'familienplaner-v1', DONE = 'familienplaner-v1-uebernommen';
    if (localStorage.getItem(DONE)) return;
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return; }
    let n = 0;
    for (const c of COLS) {
      const list = Array.isArray(raw[c]) ? raw[c].filter(x => x && x.id) : [];
      if (!list.length) continue;
      const have = new Set((await F.getDocsFromServer(col(c))).docs.map(d => d.id));
      for (const x of list) {
        if (have.has(x.id)) continue;
        const { id, ...body } = x;
        await F.setDoc(F.doc(col(c), String(id)), body); n++;
      }
    }
    localStorage.setItem(DONE, new Date().toISOString());
    if (n) console.info(`${n} lokale Einträge nach Firebase übernommen`);
  }

  A.onAuthStateChanged(auth, user => {
    unsubs.forEach(f => f()); unsubs = [];
    store.user = user;
    if (!user) { store.label = 'Bitte anmelden'; COLS.forEach(c => onData(c, [])); onState('login'); return; }
    store.label = 'Gemeinsam gespeichert · ' + (user.email || '');
    let denied = false;
    migrateLocal().catch(e => console.error('Übernahme lokaler Daten', e));
    COLS.forEach(c => unsubs.push(F.onSnapshot(col(c),
      snap => { onData(c, snap.docs.map(d => ({ ...d.data(), id: d.id }))); if (!denied) onState('ok'); },
      err => { if (err && err.code === 'permission-denied') { denied = true; onState('denied', err); } else onState('error', err); }
    )));
  });
  return store;
}
