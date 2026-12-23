// iPhone-Widget: Anleitung im Dialog „Familie“. Das Widget selbst ist widget/familienplaner-widget.js und läuft in der App Scriptable.
// Der Code zum Verbinden enthält den Anmeldeschlüssel dieses Kontos. Er wird erst beim Tippen erzeugt und nirgends gespeichert.
import { CONFIG } from '../config.js';
import { app } from '../core/data.js';
import { me } from '../core/personen.js';
import { $ } from '../core/util.js';
import { isIOS } from './push.js';

let skript = '';
const zugang = () => (app.store && app.store.mode === 'firebase' && app.store.user && app.store.user.refreshToken) || '';

export function widgetSect() {
  if (!isIOS() || !zugang()) return '';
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
  const { apiKey, projectId } = CONFIG.firebase;
  const z = { token: zugang(), apiKey, projekt: projectId, familie: CONFIG.familie || 'familie', person: me() };
  kopieren('FPW1.' + btoa(JSON.stringify(z)), 'Code kopiert. Jetzt in Scriptable das Skript starten.');
}
