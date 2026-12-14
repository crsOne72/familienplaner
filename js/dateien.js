// Alle Dateien der App. Genutzt vom Service Worker (sw.js, für offline) und von update.js
// (merkt, wenn auf GitHub eine neue Fassung liegt). Neue Datei unter js/ angelegt? Hier eintragen.
// Der Kurztest (tests/smoke.mjs) meldet, wenn eine Datei fehlt.
self.FP_DATEIEN = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/store.js',
  'js/config.js',
  'js/icons.js',
  'js/update.js',
  'js/dateien.js',
  'js/core/data.js',
  'js/core/dialog.js',
  'js/core/events.js',
  'js/core/kalender.js',
  'js/core/nav.js',
  'js/core/personen.js',
  'js/core/termine.js',
  'js/core/ui.js',
  'js/core/util.js',
  'js/views/einkauf.js',
  'js/views/essen.js',
  'js/views/kalender.js',
  'js/views/kontakte.js',
  'js/views/merkzettel.js',
  'js/views/uebersicht.js',
  'js/views/urlaub.js',
  'js/features/familie.js',
  'js/features/meintag.js',
  'js/features/push.js',
  'js/features/unterkuenfte.js'
];
