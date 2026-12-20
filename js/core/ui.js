// Zustand der Bedienoberfläche: welcher Bereich offen ist, welche Woche, welcher Tag, welcher Filter …
// Nur Anzeige-Zustand, nichts davon wird gespeichert. Alle Module lesen und ändern ihn über `ui.x`.
import { monday, now, today } from './util.js';

export const ui = {
  tab: 'woche', // offener Bereich (#…)
  flt: 'alle', // Personenfilter: 'alle' oder Personen-Kürzel
  sel: today(), // gewählter Tag (JJJJ-MM-TT)
  wk: monday(now), // Montag der angezeigten Woche (Wochentafel, Essensplan)
  wkMode: 'tag', // Wochentafel auf dem Handy: 'tag' oder 'liste'
  calM: new Date(now.getFullYear(), now.getMonth(), 1), // angezeigter Monat im Kalender
  calV: 'monat', // Kalender: 'monat' oder 'jahr'
  yr: now.getFullYear(), // Jahresansicht
  bdG: 'alle', // Geburtstage: Gruppenfilter
  q: '', // Suche in den Kontakten
  trip: null, // gewählte Reise (id)
  tTab: 'unterkunft', // Reiter in der Reise
  packF: 'alle', // Personenfilter der Packliste
  tlS: new Date(now.getFullYear(), now.getMonth(), 1), // Zeitleiste: Monat, zu dem gesprungen wird
  tlD: null, // Zeitleiste: Scrollposition in Tagen (null = zu tlS springen)
  auY: now.getFullYear(), // Jahr bei „Urlaub beim Arbeitgeber“
  shopMsg: '', // kurze Meldungen
  cpyMsg: '',
  ukMsg: ''
};
