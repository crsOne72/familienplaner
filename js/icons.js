// Eigenes Icon-Set „Gedruckt von Hand“: zittrige Tuschelinie, darunter ein versetzter oranger Markerstrich.
// Die Icons werden automatisch an Menü, Knöpfe und Symbole gehängt, ohne dass app.js sie kennen muss.
(function(){
const NS='http://www.w3.org/2000/svg';
// [Linie, Akzent] auf einem 24er-Raster
const I={
  uebersicht:['<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>','<rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/>'],
  kalender:['<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>','<rect x="13.5" y="13.5" width="3" height="3" rx=".8"/>'],
  urlaub:['<path d="M3 17c2 0 2.5-1.5 4.5-1.5S10 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17M6 20.5c1.5 0 2-1 3-1s1.5 1 3 1 2-1 3-1 1.5 1 3 1M12 3v1.8M5.6 5.6l1.2 1.2M18.4 5.6l-1.2 1.2"/>','<path d="M7 12.5a5 5 0 0 1 10 0"/>'],
  essen:['<path d="M3.5 3v5.5a1.5 1.5 0 0 0 3 0V3M5 9.5V21M20.5 21V3c-1.7 1-2.5 3-2.5 6v4h2.5"/>','<circle cx="12" cy="12" r="4"/>'],
  einkauf:['<path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/>','<path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>'],
  merkzettel:['<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/>','<path d="M10 20.5a2 2 0 0 0 4 0"/>'],
  notiz:['<path d="M5 3.5h10l4 4v13H5zM15 3.5v4h4M8.5 15.5h5"/>','<path d="M8.5 12h7"/>'],
  kontakte:['<rect x="4.5" y="3.5" width="14" height="17" rx="2"/><path d="M20.5 8v2M20.5 14v2M7.5 17a4 4 0 0 1 8 0"/>','<circle cx="11.5" cy="10" r="2.5"/>'],
  geburtstag:['<path d="M4 20.5h16M5.5 20.5v-7A1.5 1.5 0 0 1 7 12h10a1.5 1.5 0 0 1 1.5 1.5v7M5.5 16c1.2 1 2.4 1 3.2 0s2.1-1 3.3 0 2.1 1 3.3 0 2-1 3.2 0M12 12V8.8"/>','<path d="M12 3.5c1.4 1.5 1.7 2.7.9 3.6a1.2 1.2 0 0 1-1.8 0c-.8-.9-.5-2.1.9-3.6z"/>'],
  familie:['<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/>','<circle cx="17" cy="10" r="2.3"/><path d="M15.5 15a4 4 0 0 1 5.5 3.7V20"/>'],
  einstellungen:['<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="9" cy="17" r="2"/>','<circle cx="15" cy="7" r="2"/>'],
  plus:['<circle cx="12" cy="12" r="8.5"/>','<path d="M12 8v8M8 12h8"/>'],
  bearbeiten:['<path d="M15.5 4.5l4 4L9 19H5v-4zM13 7l4 4"/>','<path d="M13 21h7"/>'],
  loeschen:['<path d="M4 6.5h16M9.5 6.5v-2h5v2M6.5 6.5l1 13a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-13"/>','<path d="M10.5 10.5v6M13.5 10.5v6"/>'],
  erledigt:['<circle cx="12" cy="12" r="8.5"/>','<path d="M8 12.3l2.7 2.7L16 9.5"/>'],
  sicherung:['<path d="M7.5 18.5H7a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.8-1 4.3 4.3 0 0 1 .3 9h-1"/>','<path d="M12 20.5V12M9.5 14.5L12 12l2.5 2.5"/>'],
  suchen:['<circle cx="10.5" cy="10.5" r="6.5"/>','<path d="M15.5 15.5l5 5"/>'],
  mehr:['<circle cx="5.5" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/>','<circle cx="12" cy="12" r="1.7"/>'],
  haken:['','<path d="M6 12.5l4 4L18 8"/>']
};
const DEFS='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+
 '<filter id="fp-w1" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="1.3"/></filter>'+
 '<filter id="fp-w2" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="8"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter></defs></svg>';
// marker=false: ohne orangen Strich (z. B. auf orangem Grund)
function icon(name,marker){const d=I[name];if(!d)return '';
  return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+
   (marker===false?'':'<g class="mk" stroke="var(--orange,#ff5a00)" stroke-width="4" opacity=".85" transform="translate(1.1 1.2)" filter="url(#fp-w2)">'+d[1]+'</g>')+
   '<g stroke="currentColor" stroke-width="1.6" filter="url(#fp-w1)">'+d[0]+d[1]+'</g></svg>'}
window.ICON=icon;

// Bereich (#adresse) → Icon
const TAB={woche:'uebersicht',monat:'kalender',urlaub:'urlaub',essen:'essen',einkauf:'einkauf',erinnerungen:'merkzettel',notizen:'notiz',geburtstage:'geburtstag',kontakte:'kontakte',mehr:'mehr'};
function addIcon(el,name,opts){el.dataset.ico=name;el.insertAdjacentHTML('afterbegin',icon(name,opts&&opts.marker));el.classList.add('has-ico')}
function deco(root){
  // Menü (Seitenleiste, Handy-Leisten): Links auf #bereich
  for(const a of root.querySelectorAll('#bnav a[href^="#"]:not([data-ico])')){const k=a.getAttribute('href').slice(1);if(TAB[k])addIcon(a,TAB[k])}
  for(const b of root.querySelectorAll('#pop button:not([data-ico])'))if(/^Familie/.test(b.textContent.trim()))addIcon(b,'familie');
  const fam=document.getElementById('fam');if(fam&&!fam.dataset.ico)addIcon(fam,'familie');
  // Knöpfe „+ …“
  for(const b of root.querySelectorAll('.btn:not([data-ico])')){
    const t=b.firstChild;
    if(t&&t.nodeType===3&&/^\+\s/.test(t.nodeValue)){t.nodeValue=t.nodeValue.replace(/^\+\s*/,'');addIcon(b,'plus')}
    else if(/Sicherung/.test(b.textContent))addIcon(b,'sicherung');
    else if(/^Erledigte löschen|^Reise löschen/.test(b.textContent.trim()))addIcon(b,'loeschen');
  }
  // Kleine Symbolknöpfe × und ✎
  for(const b of root.querySelectorAll('.ib:not([data-ico])')){const t=b.textContent.trim();
    if(t==='×'){b.textContent='';addIcon(b,'loeschen')}else if(t==='✎'){b.textContent='';addIcon(b,'bearbeiten')}}
  // Abhak-Kreise
  for(const c of root.querySelectorAll('.chk.on:not([data-ico])')){if(c.textContent.trim()==='✓'){c.textContent='';addIcon(c,'haken',{marker:false})}}
}
function start(){document.body.insertAdjacentHTML('afterbegin',DEFS);deco(document);
  let q=false;new MutationObserver(()=>{if(q)return;q=true;queueMicrotask(()=>{q=false;deco(document)})}).observe(document.body,{childList:true,subtree:true,characterData:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
