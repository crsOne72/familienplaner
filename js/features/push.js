// Push-Nachrichten aufs Handy einschalten (Firebase Cloud Messaging). Verschickt wird von push/send.mjs.

// Jedes Gerät, auf dem Push eingeschaltet ist, legt in Firestore unter push/<geraet> seine Kennung (Token)
// von Firebase Cloud Messaging und die Person ab. Verschickt wird von GitHub aus (push/send.mjs, alle 15 Minuten).
import { CONFIG } from '../config.js';
import { app, loaded } from '../core/data.js';
import { me, pName } from '../core/personen.js';
import { $, esc, ls, uid } from '../core/util.js';

const PUSH_KEY = 'familienplaner-push';
const DEV_KEY = 'familienplaner-geraet';
const devId = () => {
  let d = ls(DEV_KEY);
  if (!d) {
    d = 'g' + uid();
    ls(DEV_KEY, d);
  }
  return d;
};
const devName = () => {
  const u = navigator.userAgent;
  return /iPhone/.test(u)
    ? 'iPhone'
    : /iPad|Macintosh.*Mobile/.test(u)
      ? 'iPad'
      : /Android/.test(u)
        ? 'Android'
        : /Windows/.test(u)
          ? 'Windows'
          : /Mac/.test(u)
            ? 'Mac'
            : 'Gerät';
};
export const pushOk = () => !!(CONFIG.vapidKey && app.store && app.store.mode === 'firebase' && app.store.user);
const pushCan = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isIOS = () =>
  /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
export const pushIsOn = () => pushCan() && Notification.permission === 'granted' && ls(PUSH_KEY) === 'an';
const swReg = async () => {
  await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
};
export function pushSect() {
  if (!pushOk()) return '';
  const k = me();
  let body,
    btn = '';
  if (isIOS() && !standalone())
    body =
      'Auf dem iPhone kommen Push-Nachrichten nur an, wenn der Planer als App auf dem Home-Bildschirm liegt: in Safari auf Teilen und „Zum Home-Bildschirm“ tippen, dann den Planer über das neue Symbol öffnen und hier einschalten.';
  else if (!pushCan()) body = 'Dieser Browser kann keine Push-Nachrichten empfangen.';
  else if (Notification.permission === 'denied')
    body =
      'Mitteilungen sind für den Planer auf diesem Gerät blockiert. Erlaube sie in den Einstellungen des Geräts (iPhone: Einstellungen › Mitteilungen › Familie) und öffne den Planer dann neu.';
  else if (pushIsOn()) {
    body = `Auf diesem Gerät eingeschaltet${k ? ' für ' + esc(pName(k)) : ''}.`;
    btn = `<button type="button" class="btn g s" data-x="pushProbe">Probe-Nachricht schicken</button><button type="button" class="btn g s" data-x="pushAus">Ausschalten</button>`;
  } else {
    body = 'Auf diesem Gerät ausgeschaltet.';
    btn = `<button type="button" class="btn s" data-x="pushAn">Auf diesem Gerät einschalten</button>`;
  }
  return `<div class="sect" id="psect"><h3>Push-Nachrichten</h3><p class="mut">Erinnerungen kommen am Fälligkeitstag (ohne Uhrzeit um 8 Uhr), Termine so, wie beim Termin unter „Push-Erinnerung“ eingestellt. Jede Person bekommt nur, was sie selbst oder alle betrifft. Die Nachricht kann bis zu etwa 15 Minuten später ankommen.</p><p>${body}</p>${btn ? `<div class="acts" style="justify-content:flex-start">${btn}</div>` : ''}<p class="mut" id="pmsg" role="status"></p></div>`;
}
export function pushPaint(msg) {
  const s = $('#psect');
  if (!s) return;
  s.outerHTML = pushSect();
  if (msg) $('#pmsg').textContent = msg;
}
async function pushSave(token) {
  const k = me();
  await app.store.merge('push', devId(), {
    person: k,
    token,
    uid: app.store.user.uid,
    geraet: devName(),
    ts: Date.now()
  });
}
// Wichtig fürs iPhone: Die Erlaubnis muss direkt beim Antippen angefragt werden, also vor jedem await.
export async function pushOn() {
  const m = $('#pmsg');
  if (!me()) {
    m.textContent =
      'Der Planer weiß noch nicht, wer du bist. Trag oben bei deiner Person deine Google-Adresse ein, speichere und öffne „Familie“ noch einmal.';
    return;
  }
  let perm;
  try {
    perm = await Notification.requestPermission();
  } catch (_) {
    perm = Notification.permission;
  }
  if (perm !== 'granted') {
    pushPaint(perm === 'denied' ? '' : 'Ohne deine Erlaubnis geht es nicht. Tippe noch einmal und wähle „Erlauben“.');
    return;
  }
  m.textContent = 'Wird eingeschaltet …';
  try {
    const token = await app.store.pushToken(await swReg());
    await pushSave(token);
    ls(PUSH_KEY, 'an');
    pushPaint('Eingeschaltet. Tippe auf „Probe-Nachricht schicken“, um es auszuprobieren.');
  } catch (err) {
    console.error(err);
    m.textContent = 'Das hat nicht geklappt: ' + ((err && err.message) || err);
  }
}
export async function pushOff() {
  ls(PUSH_KEY, 'aus');
  try {
    await app.store.del('push', devId());
  } catch (_) {}
  try {
    await app.store.pushDelete();
  } catch (_) {}
}
export async function pushProbe() {
  const m = $('#pmsg');
  try {
    const r = await swReg();
    await r.showNotification('Familienplaner', {
      body: 'So sieht eine Nachricht aus. Eine Probe über den Server folgt in den nächsten 15 Minuten.',
      icon: 'icons/icon-192.png',
      tag: 'probe-lokal'
    });
    await app.store.merge('push', devId(), { probe: Date.now() });
    m.textContent =
      'Eine Nachricht sollte gleich erscheinen. Die zweite kommt in den nächsten 15 Minuten über den Server. Wenn auch sie ankommt, ist alles eingerichtet.';
  } catch (err) {
    console.error(err);
    m.textContent = 'Das hat nicht geklappt: ' + ((err && err.message) || err);
  }
}
// Beim Start: Token und Person auffrischen (Firebase tauscht Tokens gelegentlich aus).
// Auch wenn sich die Person dieses Geräts ändert („Nicht …?“ oder neue Google-Adresse), wird neu gespeichert.
let pushSyncedFor = '';
export function pushSync() {
  const k = me();
  if (!pushOk() || !pushIsOn() || !k || k === pushSyncedFor || !loaded.has('familie')) return;
  pushSyncedFor = k;
  swReg()
    .then(r => app.store.pushToken(r))
    .then(pushSave)
    .catch(err => {
      pushSyncedFor = '';
      console.warn('Push auffrischen', err);
    });
}

// Jedes Google-Konto wird einmal einer Person zugeordnet. Die Zuordnung liegt in Firestore unter
// familie/konto-<uid> und gilt damit auf allen Geräten dieses Kontos. Ohne Anmeldung (nur lokal)
// merkt sich der Browser die Person. E-Mail-Adressen werden dafür nirgends gespeichert.
// Das Fenster erscheint einmal pro Tag und Gerät und nur, wenn für die Person heute etwas ansteht.
