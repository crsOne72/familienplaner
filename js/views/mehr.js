// Bereich Mehr (Handy): Kacheln für alles, was nicht in der unteren Leiste steht, mit kurzer Vorschau.
import { S } from '../core/data.js';
import { esc, isDate, today } from '../core/util.js';
import { mealOf } from './essen.js';
import { bdTile } from './geburtstage.js';

export function vMehr() {
  const t = today(),
    m = mealOf(t),
    shop = S.einkauf.filter(x => !x.erledigt).length,
    rem = S.erinnerungen.filter(r => !r.erledigt),
    due = rem.filter(r => isDate(r.faellig) && r.faellig <= t).length;
  const tile = (href, title, text) => `<a class="tile" href="#${href}"><b>${title}</b><span>${esc(text)}</span></a>`;
  return `<h2>Mehr</h2><div class="tiles">
  ${tile('essen', 'Essensplan', m.gericht ? 'Heute: ' + m.gericht : 'Heute noch nichts geplant')}
  ${tile('einkauf', 'Einkaufszettel', shop ? shop + ' offen' : 'Alles eingekauft')}
  ${tile('erinnerungen', 'Erinnerungen', due ? due + ' fällig' : rem.length ? rem.length + ' offen' : 'Nichts offen')}
  ${tile('notizen', 'Notizen', S.notizen.length + (S.notizen.length === 1 ? ' Notiz' : ' Notizen'))}
  ${tile('geburtstage', 'Geburtstage', bdTile())}
  ${tile('kontakte', 'Kontakte', S.kontakte.length + (S.kontakte.length === 1 ? ' Kontakt' : ' Kontakte'))}
  <button type="button" class="tile" data-act="fam"><b>Familie & Sicherung</b><span>Namen, Push, Sicherung</span></button></div>`;
}
