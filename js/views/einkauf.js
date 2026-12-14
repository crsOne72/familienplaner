// Bereich Einkaufszettel.
import { S, del, get, put } from '../core/data.js';
import { copy } from '../core/dialog.js';
import { actions, forms } from '../core/events.js';
import { ui } from '../core/ui.js';
import { esc } from '../core/util.js';

export function vEinkauf() {
  const o = S.einkauf.filter(x => !x.erledigt).sort((a, b) => (a.ts || 0) - (b.ts || 0)),
    d = S.einkauf.filter(x => x.erledigt);
  const it = x =>
    `<div class="item"><button class="chk${x.erledigt ? ' on' : ''}" data-act="shop" data-id="${esc(x.id)}" aria-label="${esc(x.text)} ${x.erledigt ? 'wieder offen' : 'abhaken'}">${x.erledigt ? '✓' : ''}</button><span class="grow${x.erledigt ? ' done' : ''}">${esc(x.text)}</span><button class="ib" data-act="shopDel" data-id="${esc(x.id)}" aria-label="${esc(x.text)} entfernen">×</button></div>`;
  return `<h2>Einkaufszettel</h2><div class="split even"><section class="card"><form class="add" data-form="shop"><input id="neu-einkauf" name="t" placeholder="z. B. 2 l Milch" autocomplete="off" aria-label="Neuer Artikel"><button class="btn">Dazu</button></form>
  <div class="list">${o.length ? o.map(it).join('') : '<p class="empty">Alles eingekauft.</p>'}</div></section>
  <section class="card"><div class="bar"><h3 class="sp" style="margin:0">Im Wagen (${d.length})</h3>${d.length ? '<button class="btn g s" data-act="shopClear">Erledigte löschen</button>' : ''}</div><div class="list">${d.map(it).join('')}</div>
  <p><button class="btn g s" data-act="shopCopy">Liste kopieren</button> <span class="mut" role="status">${esc(ui.cpyMsg)}</span></p><p class="mut">Mit „Liste kopieren“ kannst du den Zettel z. B. per Nachricht verschicken.</p></section></div>`;
}

export function initEinkauf() {
  actions({
    shop: (b, id) => {
      const x = get('einkauf', id);
      x && put('einkauf', { ...x, erledigt: !x.erledigt });
    },
    shopDel: (b, id) => del('einkauf', id),
    shopClear: () => S.einkauf.filter(x => x.erledigt).forEach(x => del('einkauf', x.id)),
    shopCopy: () =>
      copy(
        'Einkaufszettel\n' +
          S.einkauf
            .filter(x => !x.erledigt)
            .map(x => '- ' + x.text)
            .join('\n'),
        'Kopiert.'
      )
  });
  forms({ shop: (f, t) => put('einkauf', { text: t, erledigt: false, ts: Date.now() }) });
}
