// Widgets fürs Handy: Anleitung im Dialog „Familie“, je nach Gerät für iPhone oder Android (Samsung).
// iPhone: widget/familienplaner-widget.js, läuft in der App Scriptable. Android: eigene kleine App im Ordner android/.
// Der Code zum Verbinden enthält den Anmeldeschlüssel dieses Kontos. Er wird erst beim Tippen erzeugt und nirgends gespeichert.
import { CONFIG } from '../config.js';
import { app } from '../core/data.js';
import { me } from '../core/personen.js';
import { $ } from '../core/util.js';
import { isIOS } from './push.js';

let skript = '';
const zugang = () => (app.store && app.store.mode === 'firebase' && app.store.user && app.store.user.refreshToken) || '';

const code = () => {
  const { apiKey, projectId } = CONFIG.firebase;
  return 'FPW1.' + btoa(JSON.stringify({ token: zugang(), apiKey, projekt: projectId, familie: CONFIG.familie || 'familie', person: me() }));
};

export function widgetSect() {
  if (!zugang()) return '';
  return isIOS() ? iphone() : /Android/.test(navigator.userAgent) ? android() : '';
}
function android() {
  return `<div class="sect"><h3>Widget für Samsung und andere Android-Handys</h3><p class="mut">Zeigt Termine, Erinnerungen, Geburtstage und das Mittagessen auf dem Startbildschirm. Dafür gibt es eine kleine eigene App, die nicht aus dem Play Store kommt.</p>
  <ol class="mut" style="padding-left:20px"><li><a href="android/familienplaner-widget.apk" download style="color:inherit">Widget-App herunterladen</a>, die Datei öffnen und die Installation für deinen Browser erlauben</li><li>Hier „Verbinden“ antippen und in der App bestätigen</li><li>In der App „Zum Startbildschirm hinzufügen“ antippen</li></ol>
  <p class="mut">Samsung blockiert die Installation? Dann unter Einstellungen › Sicherheit und Datenschutz › Automatische Sperre kurz ausschalten und danach wieder einschalten.</p>
  <div class="acts" style="justify-content:flex-start"><button type="button" class="btn s" data-x="wgVerbinden">Verbinden</button><button type="button" class="btn g s" data-x="wgCode">Code kopieren</button></div>
  <p class="mut">„Code kopieren“ brauchst du nur, wenn „Verbinden“ die App nicht öffnet. Der Code ist wie ein Schlüssel zu deinem Planer. Gib ihn nicht weiter.</p><p class="mut" id="wmsg" role="status"></p></div>`;
}
// Der Paketname sorgt dafür, dass nur unsere App den Code bekommt und keine andere, die sich für „familienplaner://“ anmeldet.
export function widgetVerbinden() {
  $('#wmsg').textContent = 'Die Widget-App öffnet sich. Falls nicht, installiere sie zuerst (Schritt 1).';
  location.href = `intent://verbinden?code=${encodeURIComponent(code())}#Intent;scheme=familienplaner;package=io.github.crsone72.familienplaner;end`;
}
function iphone() {
  // Vorab laden: Safari erlaubt das Kopieren nur direkt beim Antippen, nicht erst nach einer Netzabfrage.
  fetch('widget/familienplaner-widget.js')
    .then(r => (r.ok ? r.text() : ''))
    .then(t => (skript = t))
    .catch(() => {});
  return `<div class="sect"><h3>iPhone-Widget</h3><p class="mut">Zeigt Termine, Erinnerungen, Geburtstage und das Mittagessen auf dem Home- oder Sperrbildschirm. Dafür brauchst du die kostenlose App Scriptable.</p>
  <ol class="mut" style="padding-left:20px"><li><a href="https://apps.apple.com/de/app/scriptable/id1405459188" target="_blank" rel="noopener" style="color:inherit">Scriptable installieren</a></li><li>„Skript kopieren“ antippen, in Scriptable auf + tippen, einsetzen und oben „Familienplaner“ als Namen eintragen</li><li>Hier „Code kopieren“ antippen, dann in Scriptable das Skript starten und „Code einsetzen“ wählen</li><li>Home-Bildschirm gedrückt halten, Widget „Scriptable“ hinzufügen, das Widget gedrückt halten und unter „Widget bearbeiten“ das Skript auswählen</li></ol>
  <div class="acts" style="justify-content:flex-start"><button type="button" class="btn g s" data-x="wgSkript">Skript kopieren</button><button type="button" class="btn g s" data-x="wgCode">Code kopieren</button></div>
  <p class="mut">Der Code ist wie ein Schlüssel zu deinem Planer. Gib ihn nicht weiter.</p><p class="mut" id="wmsg" role="status"></p></div>`;
}
function kopieren(text, ok) {
  const m = $('#wmsg');
  navigator.clipboard.writeText(text).then(
    () => (m.textContent = ok),
    () => (m.textContent = 'Kopieren nicht möglich. Bitte noch einmal antippen.')
  );
}
export function widgetSkript() {
  if (skript) kopieren(skript, 'Skript kopiert. Jetzt in Scriptable einsetzen.');
  else $('#wmsg').textContent = 'Das Skript wird noch geladen. Bitte gleich noch einmal antippen.';
}
export function widgetCode() {
  kopieren(code(), isIOS() ? 'Code kopiert. Jetzt in Scriptable das Skript starten.' : 'Code kopiert. Jetzt in der Widget-App „Kopierten Code einsetzen“ antippen.');
}
