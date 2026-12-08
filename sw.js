// Service Worker: macht den Familienplaner als App installierbar und offline nutzbar.
// Eigene Dateien: erst Netz (immer aktuell), bei fehlender Verbindung aus dem Speicher.
// Schrift und Firebase-Bibliothek: erst Speicher (ändern sich nicht).
// Die Daten selbst puffert Firestore getrennt davon im Browser.
const CACHE = 'familienplaner-v7';
const SHELL = ['./', './index.html', './css/style.css', './js/app.js', './js/icons.js', './js/store.js', './js/config.js', './js/update.js', './favicon.svg', './manifest.webmanifest', './icons/icon-192.png'];
const LONG = ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/', 'https://www.gstatic.com/firebasejs/'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = r.url;
  if (LONG.some(p => url.startsWith(p))) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
      return res;
    })));
    return;
  }
  if (new URL(url).origin !== self.location.origin) return;
  // cache: 'no-cache' fragt GitHub Pages jedes Mal nach der neuesten Fassung (sonst bis zu 10 Minuten alt).
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(hit => hit || (r.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
