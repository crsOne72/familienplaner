// Hält die installierte App (Home-Bildschirm) aktuell.
// Das iPhone lässt eine Home-Bildschirm-App oft tagelang im Speicher, ohne die Seite neu zu laden.
// Darum fragt der Planer beim Zurückkehren in die App und alle 30 Minuten bei GitHub Pages nach,
// ob sich eine seiner Dateien geändert hat (ETag/Last-Modified). Wenn ja, lädt er sich neu,
// sofern gerade kein Dialog offen ist und niemand tippt; sonst erscheint ein Hinweis zum Antippen.
(function () {
  if (location.protocol !== 'https:') return;
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}));
  }
  const FILES = ['./', 'js/app.js', 'js/store.js', 'css/style.css', 'sw.js'];
  let base = null, busy = false, last = 0, shown = false;
  const stamp = async () => {
    const r = await Promise.all(FILES.map(f => fetch(f, { method: 'HEAD', cache: 'no-store' })
      .then(x => x.ok ? (x.headers.get('etag') || x.headers.get('last-modified') || '') : '').catch(() => null)));
    return r.includes(null) ? null : r.join('|');   // offline: nichts entscheiden
  };
  const idle = () => {
    const ov = document.getElementById('ov'), a = document.activeElement;
    return !(ov && ov.classList.contains('on')) && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName));
  };
  const banner = () => {
    if (shown) return; shown = true;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'upd'; b.textContent = 'Neue Version verfügbar · Tippen zum Laden';
    b.onclick = () => location.reload();
    document.body.append(b);
  };
  async function check() {
    if (busy || !navigator.onLine) return; busy = true; last = Date.now();
    try {
      const s = await stamp();
      if (s === null) return;
      if (base === null) { base = s; return; }
      if (s !== base) { if (document.visibilityState === 'visible' && idle()) location.reload(); else banner(); }
    } finally { busy = false; }
  }
  addEventListener('load', () => setTimeout(check, 3000));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 60000) check(); });
  setInterval(() => { if (document.visibilityState === 'visible') check(); }, 30 * 60000);
})();
