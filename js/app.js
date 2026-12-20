// Familienplaner – Einstieg
// Lädt die Module, verbindet die Bedienelemente und startet den Speicher (lokal oder Firebase, siehe store.js).
//
// Aufbau:
//   core/      Grundlagen: Hilfsfunktionen, Daten, Personen, Termine, Dialog, Navigation, Klick-Aktionen
//   views/     eine Datei pro Bereich (Woche, Monat, Urlaub, Essen, Einkauf, Erinnerungen/Notizen, Geburtstage, Kontakte, Mehr)
//   features/  größere Funktionen: Unterkünfte, Push-Nachrichten, „Mein Tag“, Familie & Sicherung
import { S, app, get, loaded, pend, status } from './core/data.js';
import { initDialog } from './core/dialog.js';
import { initEvents } from './core/events.js';
import { initNav, render, route } from './core/nav.js';
import { initTermine } from './core/termine.js';
import { initFamilie } from './features/familie.js';
import { hiCheck, hiReset, initMeintag } from './features/meintag.js';
import { pushSync } from './features/push.js';
import { initUnterkuenfte, sharedCheck } from './features/unterkuenfte.js';
import { createStore } from './store.js';
import { initEinkauf } from './views/einkauf.js';
import { initEssen } from './views/essen.js';
import { initGeburtstage } from './views/geburtstage.js';
import { initKalender } from './views/kalender.js';
import { initKontakte } from './views/kontakte.js';
import { initMerkzettel } from './views/merkzettel.js';
import { initUrlaub } from './views/urlaub.js';
import { initWoche } from './views/woche.js';

function start() {
  route();
  // Ohne Anmeldung meldet store.js erst leere Listen und dann 'login', das leert loaded wieder.
  createStore(
    (c, list) => {
      S[c] = list.map(x => (pend[c + '/' + x.id] ? get(c, x.id) || x : x));
      loaded.add(c);
      render();
      sharedCheck();
      hiCheck();
      pushSync();
    },
    (st, e) => {
      app.state = st;
      if (st === 'login' || st === 'denied') {
        loaded.clear();
        hiReset();
      }
      if (st === 'ok') status(app.store ? app.store.label : 'Gespeichert');
      else if (st === 'login') status('Bitte anmelden');
      else if (st === 'denied') status('Kein Zugriff für dieses Konto');
      else status('Verbindung gestört – Änderungen evtl. nicht gespeichert');
      render();
      sharedCheck();
      hiCheck();
    }
  ).then(s => {
    app.store = s;
    if (app.state === 'ok' || app.state === 'lade') status(s.label);
    render();
    sharedCheck();
    hiCheck();
  });
}

initDialog();
initFamilie();
initMeintag();
initUnterkuenfte();
initEvents();
initTermine();
initKalender();
initEssen();
initEinkauf();
initMerkzettel();
initKontakte();
initGeburtstage();
initUrlaub();
initWoche();
initNav();
start();
