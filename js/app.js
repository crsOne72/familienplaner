// Familienplaner – Hauptlogik
// Ansichten: Übersicht, Kalender (Monat/Jahr), Urlaub, Essensplan, Einkauf, Erinnerungen & Notizen, Kontakte.
// Daten kommen über js/store.js (lokal oder Firebase).
import { createStore, COLS, deepMerge } from './store.js';
import { CONFIG } from './config.js';

// Beschriftet Tabellenzellen für die gestapelte Handy-Ansicht.
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ds=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const today=()=>ds(new Date());
const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addD(x,-((x.getDay()+6)%7))};
const WD=['So','Mo','Di','Mi','Do','Fr','Sa'],WDL=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const fmt=s=>{const d=pd(s);return `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`};
const fmtL=s=>{const d=pd(s);return `${WDL[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]} ${d.getFullYear()}`};
const fmtK=s=>{const d=pd(s);return `${d.getDate()}.${d.getMonth()+1}.${String(d.getFullYear()).slice(2)}`};
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const endOf=o=>isDate(o.bis)&&o.bis>=o.von?o.bis:o.von;
const dayDiff=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
function isoWeek(d){const t=new Date(d.getFullYear(),d.getMonth(),d.getDate());t.setDate(t.getDate()-((t.getDay()+6)%7)+3);const y=t.getFullYear(),f=new Date(y,0,4);return {y,w:1+Math.round(((t-f)/864e5-3+((f.getDay()+6)%7))/7)}}
const wkId=d=>{const k=isoWeek(d);return `${k.y}-W${pad(k.w)}`};
const col=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#8a94a3';
const euro=n=>(Number(n)||0).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const SHARED='#111111'; // gemeinsame Termine: schwarz
const DEFP=[{k:'christian',name:'Christian',col:'#2f6fdd'},{k:'frau',name:'Ehefrau',col:'#12a594',ferienfrei:true},{k:'tochter',name:'Tochter',col:'#8a5cf0'}];
const PAL=['#2f6fdd','#12a594','#8a5cf0','#d9480f','#c2255c','#5c7cfa'];
const TRIPCOL=['#0b6e7f','#e2542f','#2f7d4f','#7a4fd1','#c2871a','#c2367a'];
const KAT=['Notfall','Ärzte & Gesundheit','Familie & Freunde','Schule & Arbeit','Handwerk & Haus','Behörden & Versicherung','Sonstiges'];
const STD_PACK=['Personalausweis / Reisepass','Krankenversicherungskarte','Führerschein','Medikamente','Ladekabel & Powerbank','Sonnencreme','Reiseapotheke','Bargeld & EC-Karte','Buchungsbestätigungen','Kulturbeutel'];
const STD_AUFG=['Unterkunft buchen','Anreise buchen','Urlaub beim Arbeitgeber beantragen','Ausweise auf Gültigkeit prüfen','Reiseversicherung prüfen','Pflanzen / Post versorgen lassen','Nachbarn Bescheid geben'];
const STD_BUD=['Anreise','Unterkunft','Essen & Trinken','Ausflüge','Sonstiges'];
const STAT=[['geplant','geplant, noch nicht beantragt'],['beantragt','beantragt'],['genehmigt','genehmigt'],['abgelehnt','abgelehnt']];

/* ---------- Schulferien & Feiertage NRW ---------- */
// Quelle: Ferienordnung NRW, Schulministerium NRW (letzter Ferientag jeweils eingeschlossen)
const FERIEN=[['Weihnachtsferien','2025-12-22','2026-01-06'],['Osterferien','2026-03-30','2026-04-11'],['Pfingstferien','2026-05-26','2026-05-26'],['Sommerferien','2026-07-20','2026-09-01'],['Herbstferien','2026-10-17','2026-10-31'],['Weihnachtsferien','2026-12-23','2027-01-06'],['Osterferien','2027-03-22','2027-04-03'],['Pfingstferien','2027-05-18','2027-05-18'],['Sommerferien','2027-07-19','2027-08-31'],['Herbstferien','2027-10-23','2027-11-06'],['Weihnachtsferien','2027-12-24','2028-01-08'],['Osterferien','2028-04-10','2028-04-22']];
const ferRow=d=>FERIEN.find(f=>d>=f[1]&&d<=f[2]);
const ferOn=d=>{const f=ferRow(d);return f?f[0]:''};
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return new Date(y,Math.floor(n/31)-1,n%31+1)}
const HC={};
function hols(y){if(HC[y])return HC[y];const E=easter(y),o={},a=(d,n)=>{o[ds(d)]=n};
  a(new Date(y,0,1),'Neujahr');a(addD(E,-2),'Karfreitag');a(addD(E,1),'Ostermontag');a(new Date(y,4,1),'Tag der Arbeit');a(addD(E,39),'Christi Himmelfahrt');a(addD(E,50),'Pfingstmontag');a(addD(E,60),'Fronleichnam');a(new Date(y,9,3),'Tag der Deutschen Einheit');a(new Date(y,10,1),'Allerheiligen');a(new Date(y,11,25),'1. Weihnachtstag');a(new Date(y,11,26),'2. Weihnachtstag');
  return HC[y]=Object.fromEntries(Object.entries(o).sort())}
const holOn=d=>hols(+d.slice(0,4))[d]||'';
const isWork=d=>{const w=pd(d).getDay();return w>0&&w<6&&!holOn(d)};
// Arbeitstage einer Person: ohne Schulferien, wenn sie dann ohnehin frei hat
const ffrei=k=>!!(pers().find(p=>p.k===k)||{}).ferienfrei;
const workDaysFor=(k,a,b)=>workDays(a,b).filter(d=>!(ffrei(k)&&ferRow(d)));
function workDays(a,b){if(!isDate(a))return [];b=isDate(b)&&b>=a?b:a;const out=[];let x=pd(a);for(let i=0;i<400&&ds(x)<=b;i++,x=addD(x,1)){const s=ds(x);if(isWork(s))out.push(s)}return out}

/* ---------- Speicher (siehe js/store.js) ---------- */
const S={};COLS.forEach(c=>S[c]=[]);
let store=null,state='lade';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function status(t){$('#st').textContent=t}
function fail(e){console.error(e);status('Konnte nicht speichern – bitte Verbindung prüfen.')}
function setLocal(c,id,b){const a=S[c],i=a.findIndex(x=>x.id===id);if(i>=0)a[i]={...b,id};else a.push({...b,id})}
async function put(c,o,quiet){const id=o.id||uid();const b=JSON.parse(JSON.stringify(o));delete b.id;setLocal(c,id,b);if(!store)return id;try{await store.put(c,id,b,quiet)}catch(e){fail(e)}return id}
async function del(c,id){S[c]=S[c].filter(x=>x.id!==id);if(!store)return;try{await store.del(c,id)}catch(e){fail(e)}}
const get=(c,id)=>S[c].find(x=>x.id===id);
/* verzögertes Speichern beim Tippen (Reisen) */
const pend={};
function saveSoon(c,o){setLocal(c,o.id,o);const k=c+'/'+o.id;clearTimeout(pend[k]);pend[k]=setTimeout(async()=>{const cur=get(c,o.id);delete pend[k];if(cur)await put(c,cur,true)},500)}

/* ---------- Personen ---------- */
// ferienfrei: Person hat in allen NRW-Schulferien frei (z. B. Lehrkraft). Für „frau“ vorbelegt, solange nichts anderes gespeichert ist.
const pers=()=>{const d=get('familie','personen'),l=d&&Array.isArray(d.list)&&d.list.length?d.list:DEFP;return l.map(p=>p.ferienfrei===undefined&&p.k==='frau'?{...p,ferienfrei:true}:p)};
const pOf=k=>pers().find(p=>p.k===k);
const pName=k=>(pOf(k)||{}).name||'';
const pCol=k=>col((pOf(k)||{}).col);
const chips=w=>(w||[]).map(k=>{const p=pOf(k);return p?`<span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span>`:''}).join('');
const evCol=e=>(e.wer||[]).length>1?SHARED:pCol((e.wer||[])[0]);
const picks=(sel,name='wer')=>`<div class="pick">${pers().map(p=>`<label class="pk" style="--c:${col(p.col)}"><input type="checkbox" name="${name}" value="${esc(p.k)}" ${sel.includes(p.k)?'checked':''}><span>${esc(p.name)}</span></label>`).join('')}</div>`;
const persOpts=(v,none='Alle / niemand')=>(none?`<option value="">${none}</option>`:'')+pers().map(p=>`<option value="${esc(p.k)}" ${v===p.k?'selected':''}>${esc(p.name)}</option>`).join('');

/* ---------- Termine, Reisen, Urlaub beim Arbeitgeber ---------- */
function occ(e,d){if(!isDate(e.datum)||d<e.datum)return false;const w=e.wdh||'keine';
  if(w==='keine')return d<=(isDate(e.bis)&&e.bis>=e.datum?e.bis:e.datum);
  const a=pd(e.datum),b=pd(d);
  if(w==='woche')return a.getDay()===b.getDay();
  if(w==='monat')return a.getDate()===b.getDate();
  if(w==='jahr')return a.getDate()===b.getDate()&&a.getMonth()===b.getMonth();return false}
const tkey=e=>e.ganz||!e.zeit?'':e.zeit;
const fOK=w=>flt==='alle'||(w||[]).includes(flt);
const evOn=(d,all)=>S.termine.filter(e=>occ(e,d)&&(all||fOK(e.wer))).sort((a,b)=>tkey(a).localeCompare(tkey(b)));
const tripOn=(d,all)=>S.urlaub.filter(u=>isDate(u.von)&&d>=u.von&&d<=endOf(u)&&(all||fOK(u.teilnehmer)));
const auOn=(d,all)=>S.arbeitsurlaub.filter(a=>isDate(a.von)&&a.status!=='abgelehnt'&&d>=a.von&&d<=endOf(a)&&(all||fOK([a.wer])));
const tripCol=u=>col(u.farbe||TRIPCOL[0]);
const stLab=s=>`<span class="st st-${esc(s||'geplant')}">${esc(s||'geplant')}</span>`;
const evHtml=e=>`<button type="button" class="item ev" data-act="ev" data-id="${esc(e.id)}" style="--c:${evCol(e)}"><span class="time">${e.ganz||!e.zeit?'ganzt.':esc(e.zeit)}</span><span class="b"><span class="t">${esc(e.titel)} ${(e.wer||[]).length>1?'<span class="tag">gemeinsam</span>':''}</span><span class="mut">${e.ende&&!e.ganz?'bis '+esc(e.ende)+' · ':''}${e.ort?esc(e.ort)+' · ':''}${e.wdh&&e.wdh!=='keine'?{woche:'wöchentlich',monat:'monatlich',jahr:'jährlich'}[e.wdh]+' · ':''}</span>${chips(e.wer)}</span></button>`;
const tripHtml=u=>`<button type="button" class="item ev" data-act="tripGo" data-id="${esc(u.id)}" style="--c:${tripCol(u)}"><span class="time">Reise</span><span class="b"><span class="t">${esc(u.titel||u.ziel||'Reise')}</span><span class="mut">${fmtK(u.von)} – ${fmtK(endOf(u))}${u.ziel&&u.titel?' · '+esc(u.ziel):''}</span> ${chips(u.teilnehmer)}</span></button>`;
const auHtml=a=>`<button type="button" class="item ev${a.status==='genehmigt'?'':' dash'}" data-act="au" data-id="${esc(a.id)}" style="--c:${pCol(a.wer)}"><span class="time">Urlaub</span><span class="b"><span class="t">${esc(pName(a.wer)||'?')} hat Urlaub ${stLab(a.status)}</span><span class="mut">${fmtK(a.von)} – ${fmtK(endOf(a))} · ${workDaysFor(a.wer,a.von,a.bis).length} Arbeitstage</span></span></button>`;
const dayInfo=d=>{const h=holOn(d),f=ferOn(d),fr=f?pers().filter(p=>p.ferienfrei):[];return (h?`<div class="hl">Feiertag: ${h}</div>`:'')+(f?`<div class="fl">${f} NRW${fr.length?` · ${fr.map(p=>esc(p.name)).join(', ')} ${fr.length>1?'haben':'hat'} frei`:''}</div>`:'')};

/* ---------- Zustand ---------- */
const TABS=[['uebersicht','Übersicht'],['kalender','Kalender'],['urlaub','Urlaub'],['essen','Essensplan'],['einkauf','Einkauf'],['merkzettel','Erinnerungen & Notizen'],['kontakte','Kontakte']];
const now=new Date();
let shopMsg='',tab='uebersicht',calM=new Date(now.getFullYear(),now.getMonth(),1),sel=today(),flt='alle',wk=monday(now),q='',calV='monat',yr=now.getFullYear(),tlS=new Date(now.getFullYear(),now.getMonth(),1),tlD=null,trip=null,tTab='unterkunft',packF='alle',auY=now.getFullYear(),cpyMsg='';
const mealOf=d=>{const x=pd(d),doc=get('essen',wkId(x));return doc&&doc.tage&&doc.tage[(x.getDay()+6)%7]||{}};
const nextFer=t=>FERIEN.find(f=>f[2]>=t);

/* ---------- Monatsraster ---------- */
function monthGrid(m,mini){const y=m.getFullYear(),mo=m.getMonth(),t=today(),off=(m.getDay()+6)%7,dim=new Date(y,mo+1,0).getDate(),n=Math.ceil((off+dim)/7)*7,st=addD(m,-off);let c='';
  for(let i=0;i<n;i++){const x=addD(st,i),d=ds(x),ev=evOn(d),tr=tripOn(d),au=auOn(d),h=holOn(d),fr=ferRow(d),f=fr?fr[0]:'';
    const fl=fr&&(d===fr[1]||x.getDate()===1||x.getDay()===1);
    const labs=[...(h?[`<span class="lab hl">${h}</span>`]:[]),...(fl?[`<span class="lab fl">${f}</span>`]:[]),...tr.map(u=>`<span class="lab fill" style="--c:${tripCol(u)}">${esc(u.titel||u.ziel||'Reise')}</span>`),...au.map(a=>`<span class="lab${a.status==='genehmigt'?'':' dash'}" style="--c:${pCol(a.wer)}">Urlaub ${esc(pName(a.wer))}</span>`),...ukLabs(d),...ev.map(e=>`<span class="lab" style="--c:${evCol(e)}">${e.zeit&&!e.ganz?esc(e.zeit)+' ':''}${esc(e.titel)}</span>`)];
    c+=`<button type="button" class="day${x.getDay()===0?' sun':''}${x.getMonth()!==mo?' out':''}${d===t?' today':''}${d===sel&&!mini?' sel':''}${f?' fer':''}${h?' hol':''}" data-act="${mini?'dayGo':'day'}" data-d="${d}" aria-label="${fmt(d)}${h?', '+h:''}${f?', '+f:''}, ${ev.length} Termine"><span class="n">${x.getDate()}</span><span class="rbs">${tr.map(u=>`<i class="rb" style="--c:${tripCol(u)}"></i>`).join('')}${au.map(a=>`<i class="rb${a.status==='genehmigt'?'':' dash'}" style="--c:${pCol(a.wer)}"></i>`).join('')}</span><span class="dots">${ev.slice(0,5).map(e=>`<i style="--c:${evCol(e)}"></i>`).join('')}</span><span class="labs">${labs.slice(0,4).join('')}${labs.length>4?`<span class="mut">+${labs.length-4}</span>`:''}</span></button>`}
  return `<div class="cal${mini?' mini':''}">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(w=>`<b>${w}</b>`).join('')}${c}</div>`}
const legend=()=>`<div class="legend"><button class="btn g s" data-act="flt" data-k="alle" aria-pressed="${flt==='alle'}">Alle</button>${pers().map(p=>`<button class="btn g s" data-act="flt" data-k="${esc(p.k)}" aria-pressed="${flt===p.k}"><span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span></button>`).join('')}<span class="chip" style="--c:${SHARED}">gemeinsam</span><span class="chip fer">Schulferien NRW</span><span class="chip hol">Feiertag</span><span class="mut">gestrichelt = Urlaub noch nicht genehmigt</span></div>`;

/* ---------- Ansichten ---------- */
// Sicherung: wann zuletzt heruntergeladen (für alle gemeinsam in familie/sicherung)
const BK_TAGE=30;
function backupNote(){const b=get('familie','sicherung'),n=COLS.reduce((x,c)=>x+(c==='familie'?0:S[c].length),0);if(n<5)return'';
  const age=b&&isDate(String(b.am||'').slice(0,10))?dayDiff(String(b.am).slice(0,10),today()):null;if(age!==null&&age<BK_TAGE)return'';
  return `<div class="note bk"><span>${age===null?'Es wurde noch keine Sicherung heruntergeladen.':`Die letzte Sicherung ist ${age} Tage alt${b.von?' ('+esc(b.von)+')':''}.`} Eine Sicherungsdatei schützt eure Einträge, falls aus Versehen etwas gelöscht wird.</span><button class="btn s" data-act="backup">Sicherung herunterladen</button></div>`}

function vUeb(){const t=today(),days=[...Array(7)].map((_,i)=>ds(addD(new Date(),i)));
  // Heute
  const evT=evOn(t,true),trT=tripOn(t,true),auT=auOn(t,true),m=mealOf(t),mm=mealOf(days[1]);
  const due=S.erinnerungen.filter(r=>!r.erledigt&&isDate(r.faellig)&&r.faellig<=t).sort(byF),shop=S.einkauf.filter(x=>!x.erledigt);
  const heute=`<section class="card today-card"><div class="bar"><h3 class="sp" style="margin:0">Heute</h3><button class="btn g s" data-act="meinTag">Mein Tag</button><button class="btn s" data-act="newEv" data-d="${t}">+ Termin</button></div>${dayInfo(t)}
    <div class="list">${trT.map(tripHtml).join('')}${ukDay(t,true).map(ukHtml).join('')}${auT.map(auHtml).join('')}${evT.length?evT.map(evHtml).join(''):'<p class="empty">Heute keine Termine.</p>'}</div>
    <div class="tgrid"><a href="#essen" class="tbox"><span class="mut">Mittagessen</span><b>${m.gericht?esc(m.gericht):'noch nichts geplant'}</b>${mm.gericht?`<span class="mut">morgen: ${esc(mm.gericht)}</span>`:''}</a>
    <a href="#einkauf" class="tbox"><span class="mut">Einkaufszettel</span><b>${shop.length?shop.length+' offen':'alles eingekauft'}</b>${shop.length?`<span class="mut">${esc(shop.slice(0,4).map(x=>x.text).join(', '))}${shop.length>4?' …':''}</span>`:''}</a></div>
    ${due.length?`<h3 style="margin-top:18px">Fällig</h3><div class="list">${due.map(remHtml).join('')}</div>`:''}</section>`;
  // nächste Tage (ab morgen)
  const up=days.slice(1).map((d,i)=>{const l=evOn(d,true),h=holOn(d),st=[...tripOn(d,true).filter(u=>u.von===d),...[]],uk=ukDay(d,true).filter(([,k])=>k!=='da');if(!l.length&&!h&&!st.length&&!uk.length)return'';return `<div class="dh">${i===0?'Morgen':fmt(d)}${h?` · <span class="hl">${h}</span>`:''}</div>`+st.map(tripHtml).join('')+uk.map(ukHtml).join('')+l.map(evHtml).join('')}).join('')||'<p class="empty">Keine Termine in den nächsten Tagen.</p>';
  const rem=S.erinnerungen.filter(r=>!r.erledigt&&!(isDate(r.faellig)&&r.faellig<=t)).sort(byF).slice(0,5);
  const nx=S.urlaub.filter(u=>isDate(u.von)&&endOf(u)>=t).sort((a,b)=>a.von.localeCompare(b.von))[0],nf=nextFer(t),pin=S.notizen.filter(n=>n.angeheftet).slice(0,2);
  const cm=new Date(now.getFullYear(),now.getMonth(),1);
  return `${get('familie','personen')?'':`<div class="note">Annahme: „Ehefrau“ und „Tochter“ sind Platzhalter. Tippe auf <b>Familie</b>, um die richtigen Namen und den Urlaubsanspruch einzutragen.</div>`}
  <h2>${esc(fmtL(t))}</h2><div class="split"><div class="grid" style="grid-template-columns:minmax(0,1fr)">${heute}${backupNote()}
  <section class="card"><h3>Die nächsten Tage</h3><div class="list">${up}</div></section>
  <section class="card nom"><div class="bar"><h3 class="sp" style="margin:0">${MON[cm.getMonth()]} ${cm.getFullYear()}</h3><a class="btn g s" href="#kalender" style="display:inline-flex;align-items:center;text-decoration:none">Ganzer Kalender</a></div>${monthGrid(cm,true)}</section></div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr)">
  <section class="card"><h3>Nächster Urlaub</h3>${nx?`<div class="big">${nx.von>t?'in '+dayDiff(t,nx.von)+' Tagen':'läuft gerade'}</div><div><b>${esc(nx.titel||nx.ziel)}</b> · ${fmtK(nx.von)} – ${fmtK(endOf(nx))}</div>`:'<p class="empty">Noch keine Reise geplant.</p>'}${nf?`<p class="mut" style="margin-bottom:0">${nf[1]<=t?'Gerade':'Nächste Schulferien'}: <span class="fl">${nf[0]}</span> ${fmtK(nf[1])} – ${fmtK(nf[2])}</p>`:''}<p style="margin-bottom:0"><a href="#urlaub" class="tag">Zur Urlaubsplanung</a></p></section>
  ${rem.length?`<section class="card"><h3>Demnächst erledigen</h3><div class="list">${rem.map(remHtml).join('')}</div><p style="margin-bottom:0"><a href="#merkzettel" class="tag">Alle Erinnerungen</a></p></section>`:''}
  ${pin.map(n=>`<section class="card"><h3>${esc(n.titel||'Notiz')}</h3><p style="margin:0;white-space:pre-wrap">${esc(n.text)}</p></section>`).join('')}</div></div>`}

function vKalender(){const tg=`<span role="group" aria-label="Ansicht" style="display:inline-flex;gap:4px"><button class="btn g s" data-act="calV" data-k="monat" aria-pressed="${calV==='monat'}">Monat</button><button class="btn g s" data-act="calV" data-k="jahr" aria-pressed="${calV==='jahr'}">Jahr</button></span>`;
  if(calV==='jahr')return vJahr(tg);
  const l=evOn(sel),tr=tripOn(sel),au=auOn(sel);
  return `<div class="bar"><button class="ib" data-act="mon" data-n="-1" aria-label="Voriger Monat">‹</button><h2 style="margin:0">${MON[calM.getMonth()]} ${calM.getFullYear()}</h2><button class="ib" data-act="mon" data-n="1" aria-label="Nächster Monat">›</button><button class="btn g s" data-act="mon" data-n="0">Heute</button>${tg}<span class="sp"></span><button class="btn" data-act="newEv" data-d="${sel}">+ Termin</button></div>${legend()}
  <div class="split">${monthGrid(calM)}<section class="card"><h3>${esc(fmtL(sel))}</h3>${dayInfo(sel)}<div class="list">${tr.map(tripHtml).join('')}${ukDay(sel).map(ukHtml).join('')}${au.map(auHtml).join('')}${l.length?l.map(evHtml).join(''):'<p class="empty">Keine Termine an diesem Tag.</p>'}</div><p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" data-act="newEv" data-d="${sel}">+ Termin</button><button class="btn g s" data-act="auNew" data-d="${sel}">+ Urlaub beim Arbeitgeber</button></p></section></div>`}

function vJahr(tg){const t=today();let ms='';
  for(let mo=0;mo<12;mo++){const m=new Date(yr,mo,1),off=(m.getDay()+6)%7,dim=new Date(yr,mo+1,0).getDate();let c='';for(let i=0;i<off;i++)c+='<span></span>';
    for(let dd=1;dd<=dim;dd++){const x=new Date(yr,mo,dd),d=ds(x),f=ferOn(d),h=holOn(d),w=x.getDay(),tr=tripOn(d),au=auOn(d),ev=evOn(d);
      const bars=[...tr.map(u=>[tripCol(u),false]),...au.map(a=>[pCol(a.wer),a.status!=='genehmigt'])].slice(0,2).map(([cc,dash],i)=>`<i class="yb${dash?' dash':''}" style="--c:${cc};bottom:${2+i*4}px"></i>`).join('');
      c+=`<button type="button" class="yd${f?' fer':''}${h?' hol':''}${w===0||w===6?' we':''}${d===t?' today':''}" data-act="dayM" data-d="${d}" title="${fmt(d)}${h?' – '+h:''}${f?' – '+f:''}" aria-label="${fmt(d)}${h?', '+h:''}${f?', '+f:''}">${dd}${ev.length?'<i class="ed"></i>':''}${bars}</button>`}
    ms+=`<div class="ym"><h3>${MON[mo]}</h3><div class="ymg">${['M','D','M','D','F','S','S'].map(w=>`<b>${w}</b>`).join('')}${c}</div></div>`}
  const fy=FERIEN.filter(f=>f[1].slice(0,4)==String(yr)||f[2].slice(0,4)==String(yr)),hy=Object.entries(hols(yr));
  return `<div class="bar"><button class="ib" data-act="yr" data-n="-1" aria-label="Voriges Jahr">‹</button><h2 style="margin:0">${yr}</h2><button class="ib" data-act="yr" data-n="1" aria-label="Nächstes Jahr">›</button>${tg}<span class="sp"></span><button class="btn g s" data-act="auNew">+ Urlaub beim Arbeitgeber</button><button class="btn s" data-act="tripNew">+ Reise</button></div>${legend()}
  <div class="yr">${ms}</div><p class="mut">Unter den Tagen: farbiger Strich = Reise bzw. Urlaub einer Person (gestrichelt, solange nicht genehmigt). Punkt = Termin. Tippe auf einen Tag für die Monatsansicht.</p>
  <div class="split even" style="margin-top:16px"><section class="card"><h3>Schulferien NRW ${yr}</h3>${fy.length?`<table><tbody>${fy.map(f=>`<tr><td>${f[0]}</td><td class="num">${fmtK(f[1])}${f[2]!==f[1]?' – '+fmtK(f[2]):''}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Für dieses Jahr sind noch keine Ferien hinterlegt.</p>'}<p class="mut">Quelle: Ferienordnung des Schulministeriums NRW. Bewegliche Ferientage legt jede Schule selbst fest.</p></section>
  <section class="card"><h3>Feiertage NRW ${yr}</h3><table><tbody>${hy.map(([d,n])=>`<tr><td>${n}</td><td class="num">${WD[pd(d).getDay()]}, ${fmtK(d)}</td></tr>`).join('')}</tbody></table></section></div>`}

function vEssen(){const id=wkId(wk),doc=get('essen',id),tg=doc&&doc.tage||{},k=isoWeek(wk),t=today();
  const dishes=[...new Set(S.essen.flatMap(e=>Object.values(e.tage||{}).map(x=>(x&&x.gericht||'').trim())).filter(Boolean))].sort();
  let rows='';for(let i=0;i<7;i++){const d=addD(wk,i),g=tg[i]||{},h=holOn(ds(d));
    rows+=`<div class="meal${ds(d)===t?' now':''}"><div class="md"><b>${WD[d.getDay()]}</b><span class="mut">${d.getDate()}.${d.getMonth()+1}.</span>${h?`<span class="hl" style="font-size:12px">${h}</span>`:''}</div><input id="m-g-${i}" data-m="g" data-i="${i}" list="dishes" placeholder="Gericht" value="${esc(g.gericht)}" aria-label="Gericht am ${WDL[d.getDay()]}"><input class="z" id="m-z-${i}" data-m="z" data-i="${i}" placeholder="Zutaten, mit Komma getrennt" value="${esc(g.zutaten)}" aria-label="Zutaten am ${WDL[d.getDay()]}"></div>`}
  return `<div class="bar"><button class="ib" data-act="wk" data-n="-7" aria-label="Vorige Woche">‹</button><h2 style="margin:0">KW ${k.w}</h2><button class="ib" data-act="wk" data-n="7" aria-label="Nächste Woche">›</button><span class="mut">${fmtK(ds(wk))} – ${fmtK(ds(addD(wk,6)))}</span><button class="btn g s" data-act="wk" data-n="0">Diese Woche</button><span class="sp"></span><button class="btn" data-act="toShop">Zutaten auf den Einkaufszettel</button>${shopMsg?`<span class="tag" role="status">${esc(shopMsg)}</span>`:''}</div>
  <section class="card">${rows}</section><p class="mut">Eingaben werden gespeichert, sobald du das Feld verlässt. Früher gekochte Gerichte werden beim Tippen vorgeschlagen.</p><datalist id="dishes">${dishes.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`}

function vEinkauf(){const o=S.einkauf.filter(x=>!x.erledigt).sort((a,b)=>(a.ts||0)-(b.ts||0)),d=S.einkauf.filter(x=>x.erledigt);
  const it=x=>`<div class="item"><button class="chk${x.erledigt?' on':''}" data-act="shop" data-id="${esc(x.id)}" aria-label="${esc(x.text)} ${x.erledigt?'wieder offen':'abhaken'}">${x.erledigt?'✓':''}</button><span class="grow${x.erledigt?' done':''}">${esc(x.text)}</span><button class="ib" data-act="shopDel" data-id="${esc(x.id)}" aria-label="${esc(x.text)} entfernen">×</button></div>`;
  return `<h2>Einkaufszettel</h2><div class="split even"><section class="card"><form class="add" data-form="shop"><input id="neu-einkauf" name="t" placeholder="z. B. 2 l Milch" autocomplete="off" aria-label="Neuer Artikel"><button class="btn">Dazu</button></form>
  <div class="list">${o.length?o.map(it).join(''):'<p class="empty">Alles eingekauft.</p>'}</div></section>
  <section class="card"><div class="bar"><h3 class="sp" style="margin:0">Im Wagen (${d.length})</h3>${d.length?'<button class="btn g s" data-act="shopClear">Erledigte löschen</button>':''}</div><div class="list">${d.map(it).join('')}</div>
  <p><button class="btn g s" data-act="shopCopy">Liste kopieren</button> <span class="mut" role="status">${esc(cpyMsg)}</span></p><p class="mut">Mit „Liste kopieren“ kannst du den Zettel z. B. per Nachricht verschicken.</p></section></div>`}

const byF=(a,b)=>(a.faellig||'9999').localeCompare(b.faellig||'9999');
const remHtml=r=>{const t=today(),late=!r.erledigt&&isDate(r.faellig)&&r.faellig<t;return `<div class="item"><button class="chk${r.erledigt?' on':''}" data-act="rem" data-id="${esc(r.id)}" aria-label="${r.erledigt?'Wieder öffnen':'Erledigt'}">${r.erledigt?'✓':''}</button><span class="grow"><span class="${r.erledigt?'done':''}">${esc(r.text)}</span><br><span class="mut ${late?'late':''}">${isDate(r.faellig)?(late?'überfällig seit ':r.faellig===t?'heute · ':'bis ')+fmt(r.faellig)+(r.zeit?', '+esc(r.zeit):''):'ohne Datum'}</span> ${chips(r.wer?[r.wer]:[])}</span><button class="ib" data-act="remEdit" data-id="${esc(r.id)}" aria-label="Bearbeiten">✎</button></div>`};
function vMerk(){const o=S.erinnerungen.filter(r=>!r.erledigt).sort(byF),d=S.erinnerungen.filter(r=>r.erledigt);
  const ns=[...S.notizen].sort((a,b)=>(b.angeheftet?1:0)-(a.angeheftet?1:0)||(b.ts||0)-(a.ts||0));
  return `<h2>Erinnerungen & Notizen</h2><div class="split even"><section class="card"><div class="bar"><h3 class="sp" style="margin:0">Wichtige Erinnerungen</h3><button class="btn s" data-act="remNew">+ Erinnerung</button></div>
  <div class="list">${o.length?o.map(remHtml).join(''):'<p class="empty">Keine offenen Erinnerungen.</p>'}</div>${d.length?`<details><summary>Erledigt (${d.length})</summary><div class="list">${d.map(remHtml).join('')}</div><button class="btn g s" data-act="remClear">Erledigte löschen</button></details>`:''}</section>
  <section><div class="bar"><h3 class="sp" style="margin:0">Notizen</h3><button class="btn s" data-act="noteNew">+ Notiz</button></div><div class="grid">${ns.length?ns.map(n=>`<button class="card nt" data-act="note" data-id="${esc(n.id)}"><b>${n.angeheftet?'<span class="tag">angeheftet</span> ':''}${esc(n.titel||'Notiz')}</b><p>${esc((n.text||'').slice(0,280))}${(n.text||'').length>280?' …':''}</p></button>`).join(''):'<p class="empty">Noch keine Notizen. Gut für WLAN-Passwort, Müllabfuhr-Tage, Ideen fürs Wochenende.</p>'}</div></section></div>`}

/* ---------- Urlaub ---------- */
// Zeitleiste: ein langer, seitwärts scrollbarer Streifen; die Namensspalte bleibt stehen.
// tlD = Scrollposition in Tagen ab Streifenbeginn (null: zu tlS springen).
const tlPX=()=>innerWidth<640?24:28; // Breite eines Tages in px
function tlRange(){const t=now,st=new Date(t.getFullYear(),t.getMonth()-3,1);let en=new Date(t.getFullYear(),t.getMonth()+19,1);
  [...S.urlaub,...S.arbeitsurlaub].forEach(o=>{if(isDate(o.von)){const e=pd(endOf(o)),x=new Date(e.getFullYear(),e.getMonth()+2,1);if(x>en&&x.getFullYear()<t.getFullYear()+6)en=x}});
  if(tlS<st)return [new Date(tlS.getFullYear(),tlS.getMonth(),1),en];return [st,en]}
function tlFix(){const sc=document.querySelector('.tlsc');if(!sc)return;const PX=tlPX(),st=pd(sc.dataset.st);
  sc.scrollLeft=(tlD!=null?tlD:dayDiff(ds(st),ds(tlS)))*PX;sc.onscroll=()=>{tlD=sc.scrollLeft/PX};
  // Mit Maus oder Stift ziehen wie mit dem Finger (Finger scrollt der Browser selbst).
  let dr=null;sc.onpointerdown=e=>{if(e.pointerType==='touch'||e.button!==0)return;dr={x:e.clientX,l:sc.scrollLeft,m:false,id:e.pointerId}};
  sc.onpointermove=e=>{if(!dr||e.pointerId!==dr.id)return;if(!(e.buttons&1)){if(dr.m)sc.classList.remove('drag');dr=null;return}const dx=e.clientX-dr.x;if(!dr.m&&Math.abs(dx)>5){dr.m=true;sc.setPointerCapture(dr.id);sc.classList.add('drag')}if(dr.m)sc.scrollLeft=dr.l-dx};
  sc.onpointerup=sc.onpointercancel=()=>{if(dr&&dr.m){sc.classList.remove('drag');const st=e=>{e.stopPropagation();e.preventDefault()};sc.addEventListener('click',st,{capture:true,once:true});setTimeout(()=>sc.removeEventListener('click',st,true),50)}dr=null}}
function tlGo(n){const sc=document.querySelector('.tlsc');if(!sc)return;const PX=tlPX();
  if(n)sc.scrollBy({left:n*30*PX*(innerWidth<640?1:2),behavior:'smooth'});else{const st=pd(sc.dataset.st);sc.scrollTo({left:Math.max(0,dayDiff(ds(st),today())-7)*PX,behavior:'smooth'})}}
function timeline(){const [st,en]=tlRange(),PX=tlPX(),N=dayDiff(ds(st),ds(en)),W=N*PX,pct=d=>dayDiff(ds(st),d)/N*100,t=today();
  const clip=(a,b)=>{const b1=ds(addD(pd(b),1));if(b1<=ds(st)||a>=ds(en))return null;const l=Math.max(0,pct(a));return [l,Math.min(100,pct(b1))-l]};
  let we='';for(let i=0;i<N;i++){const w=addD(st,i).getDay();if(w===0||w===6)we+=`<i class="we" style="left:${i/N*100}%;width:${100/N}%"></i>`}
  const inR=t>=ds(st)&&t<ds(en),nw=inR?`<i class="today" style="left:${pct(t)}%;width:${100/N}%"></i>`:'';
  let ms='';for(let d=new Date(st);d<en;d=new Date(d.getFullYear(),d.getMonth()+1,1)){ms+=`<span style="left:${pct(ds(d))}%">${MON[d.getMonth()]}${d.getMonth()===0||+d===+st?' '+d.getFullYear():''}</span>`}
  let fe='';FERIEN.forEach(f=>{const c=clip(f[1],f[2]);if(c)fe+=`<span class="tb fe" style="left:${c[0]}%;width:${c[1]}%" title="${f[0]}: ${fmtK(f[1])} – ${fmtK(f[2])}"><span>${f[0]}</span></span>`});
  for(let i=0;i<N;i++){const d=ds(addD(st,i)),h=holOn(d);if(h)fe+=`<i class="ho" style="left:${(i+.5)/N*100}%" title="${h}, ${fmtK(d)}"></i>`}
  let dr='';for(let i=0;i<N;i++){const x=addD(st,i),d=ds(x),w=x.getDay();dr+=`<span class="dd${w===0||w===6?' we':''}${holOn(d)?' ho':''}${d===t?' now':''}${x.getDate()===1?' m1':''}" style="left:${i*PX}px;width:${PX}px" title="${fmt(d)}${holOn(d)?', '+holOn(d):''}"><b>${x.getDate()}</b><i>${WD[w]}</i></span>`}
  let rows=`<div class="who"></div><div class="tlm">${ms}</div><div class="who"></div><div class="tld">${dr}</div><div class="who mut">Ferien NRW</div><div class="lane fl">${we}${nw}${fe}</div>`;
  for(const p of pers()){let b='';
    if(p.ferienfrei)FERIEN.forEach(f=>{const c=clip(f[1],f[2]);if(c)b+=`<span class="tb ff" style="left:${c[0]}%;width:${c[1]}%" title="${esc(p.name)} hat frei: ${f[0]} ${fmtK(f[1])} – ${fmtK(f[2])}"><span>frei · Ferien</span></span>`});
    S.urlaub.forEach(u=>{if(!isDate(u.von)||!(u.teilnehmer||[]).includes(p.k))return;const c=clip(u.von,endOf(u));if(c)b+=`<button type="button" class="tb trip${u.id===trip?' on':''}" data-act="tripSel" data-id="${esc(u.id)}" style="--c:${tripCol(u)};left:${c[0]}%;width:${c[1]}%" title="${esc(u.titel)}: ${fmtK(u.von)} – ${fmtK(endOf(u))}"><span>${esc(u.titel||u.ziel||'Reise')}</span></button>`});
    S.arbeitsurlaub.forEach(a=>{if(a.wer!==p.k||!isDate(a.von)||a.status==='abgelehnt')return;const c=clip(a.von,endOf(a));if(c)b+=`<button type="button" class="tb au st-${a.status==='genehmigt'?'ok':a.status==='beantragt'?'req':'pl'}" data-act="au" data-id="${esc(a.id)}" style="left:${c[0]}%;width:${c[1]}%" title="Urlaub ${esc(a.status||'geplant')}: ${fmtK(a.von)} – ${fmtK(endOf(a))}"><span>${a.status==='genehmigt'?'✓ genehmigt':a.status==='beantragt'?'? beantragt':'geplant'}</span></button>`});
    rows+=`<div class="who"><i style="--c:${col(p.col)}"></i>${esc(p.name)}</div><div class="lane">${we}${nw}${b}</div>`}
  const lg=`<div class="tlg"><span><i class="k-trip"></i>Reise</span><span><i class="k-ok"></i>Urlaub genehmigt</span><span><i class="k-req"></i>Urlaub beantragt</span><span><i class="k-au"></i>Urlaub geplant</span><span><i class="k-fe"></i>Schulferien</span>${pers().some(p=>p.ferienfrei)?'<span><i class="k-ff"></i>frei in den Ferien</span>':''}<span><i class="k-ho"></i>Feiertag</span></div>`;
  return `<section class="card"><div class="bar"><h3 class="sp" style="margin:0">Zeitleiste</h3><button class="ib" data-act="tl" data-n="-1" aria-label="Früher">‹</button><button class="btn g s" data-act="tl" data-n="0">Heute</button><button class="ib" data-act="tl" data-n="1" aria-label="Später">›</button></div><div class="tlsc" data-st="${ds(st)}" tabindex="0" aria-label="Zeitleiste, seitwärts scrollbar"><div class="tl" style="grid-template-columns:var(--tlw) ${W}px;--px:${PX}px">${rows}</div></div><p class="mut tlh">Zum Blättern seitwärts wischen oder scrollen.</p>${lg}</section>`}

function auSection(){const Y=String(auY),list=S.arbeitsurlaub.filter(a=>isDate(a.von)&&(a.von.slice(0,4)===Y||endOf(a).slice(0,4)===Y)).sort((a,b)=>a.von.localeCompare(b.von));
  const inY=a=>workDaysFor(a.wer,a.von,a.bis).filter(d=>d.slice(0,4)===Y).length;
  const sum=pers().map(p=>{const mine=list.filter(a=>a.wer===p.k),by=s=>mine.filter(a=>(a.status||'geplant')===s).reduce((n,a)=>n+inY(a),0),gg=by('genehmigt'),bb=by('beantragt'),pl=by('geplant'),an=Number(p.anspruch)||0,used=gg+bb+pl;
    if(!an&&!mine.length)return '';
    return `<div class="card" style="background:var(--bg)"><b><span class="chip" style="--c:${col(p.col)}">${esc(p.name)}</span></b><div class="nums"><div>Anspruch<b>${an?an+' Tage':'–'}</b></div><div>genehmigt<b>${gg}</b></div><div>beantragt<b>${bb}</b></div>${pl?`<div>geplant<b>${pl}</b></div>`:''}${an?`<div>noch frei<b class="${an-used<0?'hl':''}">${an-used}</b></div>`:''}</div>${an?`<div class="prog"><i class="${used>an?'over':''}" style="width:${Math.min(100,used/an*100)}%"></i></div>`:''}</div>`}).join('');
  return `<section class="card"><div class="bar head"><h3 class="sp" style="margin:0">Urlaub beim Arbeitgeber</h3><button class="ib" data-act="auY" data-n="-1" aria-label="Voriges Jahr">‹</button><b>${auY}</b><button class="ib" data-act="auY" data-n="1" aria-label="Nächstes Jahr">›</button><button class="btn s" data-act="auNew">+ Urlaub eintragen</button></div>
  ${sum?`<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));margin-bottom:12px">${sum}</div>`:''}${pers().some(p=>Number(p.anspruch))?'':`<p class="mut">Tipp: Trag unter <b>Familie</b> den Urlaubsanspruch pro Jahr ein, dann siehst du hier, wie viele Tage noch frei sind.</p>`}
  ${list.length?`<table class="stack"><thead><tr><th>Wer</th><th>Zeitraum</th><th class="num">Arbeitstage</th><th>Status</th><th>beantragt am</th><th></th></tr></thead><tbody>${list.map(a=>`<tr><td>${chips([a.wer])}</td><td>${fmtK(a.von)} – ${fmtK(endOf(a))}</td><td class="num">${workDaysFor(a.wer,a.von,a.bis).length}</td><td>${stLab(a.status)}</td><td>${isDate(a.beantragtAm)?fmtK(a.beantragtAm):''}</td><td><button class="btn g s" data-act="au" data-id="${esc(a.id)}">Ändern</button></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Für dieses Jahr ist noch kein Urlaub eingetragen.</p>'}
  <p class="mut" style="margin-bottom:0">Arbeitstage = Montag bis Freitag ohne Feiertage in NRW${pers().some(p=>p.ferienfrei)?`, bei ${pers().filter(p=>p.ferienfrei).map(p=>esc(p.name)).join(', ')} zusätzlich ohne Schulferien`:''}.</p></section>`}

function coverage(u){if(!isDate(u.von))return'';const wd=workDays(u.von,u.bis),fer=[...new Set(FERIEN.filter(f=>f[1]<=endOf(u)&&f[2]>=u.von).map(f=>f[0]))];
  const rows=(u.teilnehmer||[]).map(k=>{const wd=workDaysFor(k,u.von,u.bis);if(!wd.length)return `<div>${chips([k])} <span class="st st-genehmigt">${ffrei(k)?'frei (Schulferien)':'keine Arbeitstage'}</span></div>`;const mine=S.arbeitsurlaub.filter(a=>a.wer===k&&a.status!=='abgelehnt');const cov=s=>wd.filter(d=>mine.some(a=>(!s||a.status===s)&&d>=a.von&&d<=endOf(a))).length;const ok=cov('genehmigt'),any=cov();
    const msg=ok===wd.length?'<span class="st st-genehmigt">Urlaub genehmigt</span>':any===wd.length?'<span class="st st-beantragt">Urlaub eingetragen, noch nicht genehmigt</span>':`<span class="mut">${wd.length-any} von ${wd.length} Arbeitstagen ohne Urlaub</span> <button class="btn g s" data-act="auFor" data-id="${esc(u.id)}" data-k="${esc(k)}">Urlaub eintragen</button>`;
    return `<div>${chips([k])} ${msg}</div>`}).join('');
  return `<div class="cov">${fer.length?`<div><span class="chip fer">${fer.join(', ')}</span><span class="mut">liegt in den Schulferien NRW</span></div>`:''}${wd.length?rows:'<div class="mut">Keine Arbeitstage in diesem Zeitraum.</div>'}</div>`}

function tripDetail(u){if(!u)return `<section class="card"><h3>Keine Reise ausgewählt</h3><p class="mut">Wähle eine Reise aus der Liste oder leg mit „+ Reise planen“ eine neue an. Jede Reise erscheint in der Zeitleiste und im Kalender.</p></section>`;
  const id=esc(u.id),n=isDate(u.von)?dayDiff(u.von,endOf(u))+1:0,pk=u.packliste||[],au=u.aufgaben||[],bp=(u.budget&&u.budget.posten)||[];
  const cnt=L=>L.length?` (${L.filter(x=>x.erledigt).length}/${L.length})`:'';
  let body='';
  if(tTab==='unterkunft')body=ukTab(u);
  else if(tTab==='notizen')body=`<label class="fld"><span>Notizen zur Reise</span><textarea id="tf-notizen" data-tf="notizen" placeholder="Unterkunft, Adresse, Buchungsnummern, Ideen …">${esc(u.notizen)}</textarea></label>`;
  else if(tTab==='pack'||tTab==='aufg'){const k=tTab==='pack'?'packliste':'aufgaben',t=today();const L=(u[k]||[]).map((x,i)=>({...x,i})).filter(x=>k!=='packliste'||packF==='alle'||!x.person||x.person===packF).sort((a,b)=>k==='aufgaben'?((a.erledigt?1:0)-(b.erledigt?1:0)||(a.faellig||'9').localeCompare(b.faellig||'9')):0);
    body=(k==='packliste'?`<div class="legend"><button class="btn g s" data-act="packF" data-k="alle" aria-pressed="${packF==='alle'}">Alle</button>${pers().filter(p=>(u.teilnehmer||[]).includes(p.k)).map(p=>`<button class="btn g s" data-act="packF" data-k="${esc(p.k)}" aria-pressed="${packF===p.k}">${esc(p.name)}</button>`).join('')}</div>`:'')+
    `<div class="list">${L.length?L.map(x=>{const late=k==='aufgaben'&&!x.erledigt&&isDate(x.faellig)&&x.faellig<t;return `<div class="item"><button class="chk${x.erledigt?' on':''}" data-act="tripChk" data-id="${id}" data-k="${k}" data-i="${x.i}" aria-label="${esc(x.text)}">${x.erledigt?'✓':''}</button><span class="grow${x.erledigt?' done':''}">${esc(x.text)} ${chips(x.person?[x.person]:[])}${isDate(x.faellig)?`<span class="mut ${late?'late':''}"> ${late?'überfällig seit':'bis'} ${fmtK(x.faellig)}</span>`:''}</span><button class="ib" data-act="tripDel" data-id="${id}" data-k="${k}" data-i="${x.i}" aria-label="Entfernen">×</button></div>`}).join(''):`<p class="empty">${k==='packliste'?'Packliste ist leer.':'Keine Aufgaben.'}</p>`}</div>
    <form class="add" data-form="trip" data-id="${id}" data-k="${k}"><input id="add-${k}-${id}" name="t" placeholder="${k==='packliste'?'Was muss mit?':'Was ist zu erledigen?'}" aria-label="Neuer Eintrag">${k==='aufgaben'?'<input name="f" type="date" aria-label="Fällig bis" style="flex:0 1 160px">':''}<select name="p" aria-label="Für wen">${persOpts(k==='packliste'&&packF!=='alle'?packF:'','alle')}</select><button class="btn s">Dazu</button></form>
    <button class="btn g s" data-act="tripTpl" data-id="${id}" data-k="${k}">+ ${k==='packliste'?'Standard-Packliste':'typische Aufgaben'} einfügen</button>`}
  else{const sG=bp.reduce((s,x)=>s+(Number(x.geplant)||0),0),sI=bp.reduce((s,x)=>s+(Number(x.ist)||0),0);
    body=`<div class="nums"><div>Geplant<b>${euro(sG)}</b></div><div>Ausgegeben<b>${euro(sI)}</b></div><div>${sI>sG?'Darüber':'Noch frei'}<b class="${sI>sG?'hl':''}">${euro(Math.abs(sG-sI))}</b></div>${n?`<div>Pro Tag geplant<b>${euro(sG/n)}</b></div>`:''}</div><div class="prog"><i class="${sI>sG?'over':''}" style="width:${sG?Math.min(100,sI/sG*100):0}%"></i></div>
    ${bp.length?`<table class="stack"><thead><tr><th>Posten</th><th class="num">geplant €</th><th class="num">ausgegeben €</th><th></th></tr></thead><tbody>${bp.map((x,i)=>`<tr><td><input id="bu-${i}-text" data-bud="${i}:text" value="${esc(x.text)}" aria-label="Posten"></td><td class="num"><input id="bu-${i}-geplant" type="number" step="any" inputmode="decimal" data-bud="${i}:geplant" value="${esc(x.geplant)}" aria-label="geplant"></td><td class="num"><input id="bu-${i}-ist" type="number" step="any" inputmode="decimal" data-bud="${i}:ist" value="${esc(x.ist)}" aria-label="ausgegeben"></td><td><button class="ib" data-act="tripDel" data-id="${id}" data-k="budget" data-i="${i}" aria-label="Entfernen">×</button></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Noch keine Posten.</p>'}
    <form class="add" data-form="budget" data-id="${id}"><input id="add-bud-${id}" name="t" placeholder="Posten, z. B. Unterkunft" aria-label="Budgetposten"><input name="g" inputmode="decimal" placeholder="€ geplant" aria-label="geplant in Euro" style="flex:0 1 130px"><button class="btn s">Dazu</button></form><button class="btn g s" data-act="tripTpl" data-id="${id}" data-k="budget">+ typische Posten einfügen</button>`}
  const t=today();
  return `<section class="card"><div class="bar"><div class="big sp">${!isDate(u.von)?'':u.von>t?'in '+dayDiff(t,u.von)+' Tagen':endOf(u)>=t?'läuft gerade':'vorbei'}</div><button class="btn g s" data-act="tripClose">Schließen</button></div>
  <label class="fld"><span>Titel</span><input id="tf-titel" data-tf="titel" value="${esc(u.titel)}" placeholder="z. B. Sommerurlaub"></label>
  <div class="rowf"><label>Reiseziel<input id="tf-ziel" data-tf="ziel" value="${esc(u.ziel)}" placeholder="Ort, Land"></label><label>Von<input id="tf-von" type="date" data-tf="von" value="${esc(u.von)}"></label><label>Bis<input id="tf-bis" type="date" data-tf="bis" value="${esc(u.bis)}"></label></div>
  <p class="mut">${n>0?n+' Tage · '+(n-1)+' Nächte · '+workDays(u.von,u.bis).length+' Arbeitstage':'Zeitraum eintragen, damit die Reise im Kalender erscheint.'}</p>
  <h3>Wer fährt mit?</h3><div class="pick">${pers().map(p=>`<label class="pk" style="--c:${col(p.col)}"><input type="checkbox" data-tn="${esc(p.k)}" ${(u.teilnehmer||[]).includes(p.k)?'checked':''}><span>${esc(p.name)}</span></label>`).join('')}</div>
  ${coverage(u)}
  <h3 style="margin-top:12px">Farbe</h3><div class="pick">${TRIPCOL.map(c=>`<button type="button" class="sw${tripCol(u)===c?' on':''}" style="background:${c}" data-act="tripCol" data-id="${id}" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
  <div class="ttabs" role="tablist">${[['unterkunft','Unterkünfte'+(ukOf(u.id).filter(x=>x.status!=='verworfen').length?' ('+ukOf(u.id).filter(x=>x.status!=='verworfen').length+')':'')],['notizen','Notizen'],['pack','Packliste'+cnt(pk)],['budget','Budget'],['aufg','Aufgaben'+cnt(au)]].map(([k,l])=>`<button role="tab" data-act="tTab" data-k="${k}" aria-selected="${tTab===k}">${l}</button>`).join('')}</div>${body}
  <div class="acts" style="margin-top:20px"><button class="btn g s" data-act="ics" data-id="${id}">Als Kalendertermin kopieren</button><span class="sp"></span><button class="btn g s" data-act="tripDelete" data-id="${id}">Reise löschen</button></div><p class="mut" role="status">${esc(cpyMsg)}</p></section>`}

function vUrlaub(){const t=today(),all=S.urlaub.slice().sort((a,b)=>(a.von||'9').localeCompare(b.von||'9')),fut=all.filter(u=>!isDate(u.von)||endOf(u)>=t),past=all.filter(u=>isDate(u.von)&&endOf(u)<t).reverse();
  const it=u=>`<button class="trp${u.id===trip?' on':''}" style="--c:${tripCol(u)}" data-act="tripSel" data-id="${esc(u.id)}"><span class="tt"><b>${esc(u.titel||'Ohne Titel')}</b><span class="cd">${!isDate(u.von)?'':u.von>t?'in '+dayDiff(t,u.von)+' Tagen':endOf(u)>=t?'läuft gerade':'vorbei'}</span></span><small>${esc(u.ziel||'Ziel offen')} · ${isDate(u.von)?fmtK(u.von)+' – '+fmtK(endOf(u)):'Datum fehlt'}${(()=>{const L=ukOf(u.id),b=L.filter(x=>x.status==='gebucht').length,i=L.filter(x=>x.status==='idee'||!x.status).length;return b?` · Unterkunft gebucht`:i?` · ${i} Unterkunftsidee${i>1?'n':''}`:''})()}</small></button>`;
  return `<div class="bar head"><h2 class="sp" style="margin:0">Urlaubsplanung</h2><button class="btn g" data-act="auNew">+ Urlaub beim Arbeitgeber</button><button class="btn" data-act="tripNew">+ Reise planen</button></div>
  ${timeline()}<div class="split tsplit" style="margin-top:20px"><div><h3>Reisen</h3><div class="trips">${fut.length?fut.map(it).join(''):'<p class="empty">Noch keine Reise geplant.</p>'}</div>${past.length?`<details style="margin-top:10px"><summary>Vergangene Reisen (${past.length})</summary><div class="trips">${past.map(it).join('')}</div></details>`:''}</div>${tripDetail(get('urlaub',trip))}</div>
  <div style="margin-top:20px">${auSection()}</div>`}

function vKontakte(){const s=q.trim().toLowerCase();const l=S.kontakte.filter(c=>!s||[c.name,c.kat,c.tel,c.mail,c.adr,c.notiz].join(' ').toLowerCase().includes(s)).sort((a,b)=>(a.name||'').localeCompare(b.name||'','de'));
  const groups=[...KAT,...new Set(l.map(c=>c.kat).filter(k=>!KAT.includes(k)))].map(k=>[k,l.filter(c=>(c.kat||'Sonstiges')===k)]).filter(g=>g[1].length);
  const tel=t=>{const n=String(t).replace(/[^\d+]/g,'');return n?`<a href="tel:${n}">${esc(t)}</a>`:esc(t)};
  return `<div class="bar head"><h2 class="sp" style="margin:0">Wichtige Kontakte</h2><button class="btn" data-act="ctNew">+ Kontakt</button></div><input id="ksuche" type="search" placeholder="Suchen: Name, Telefon, Kategorie …" value="${esc(q)}" aria-label="Kontakte suchen" style="margin-bottom:16px">
  ${groups.length?groups.map(([k,cs])=>`<h3 style="margin-top:12px">${esc(k)}</h3><div class="grid">${cs.map(c=>`<div class="card ct"><div class="r"><b>${esc(c.name)}</b><button class="ib" data-act="ct" data-id="${esc(c.id)}" aria-label="${esc(c.name)} bearbeiten">✎</button></div>${c.tel?`<div>${tel(c.tel)}</div>`:''}${c.tel2?`<div>${tel(c.tel2)}</div>`:''}${c.mail?`<div>${esc(c.mail)}</div>`:''}${c.adr?`<div class="mut" style="white-space:pre-wrap">${esc(c.adr)}</div>`:''}${c.notiz?`<div class="mut">${esc(c.notiz)}</div>`:''}</div>`).join('')}</div>`).join(''):`<p class="empty">${s?'Nichts gefunden.':'Noch keine Kontakte. Notruf 112 und Polizei 110 sind gute erste Einträge.'}</p>`}`}

function vLogin(){const u=store&&store.user;
  if(state==='denied')return `<section class="card login"><h2>Kein Zugriff</h2><p>Das Konto ${esc(u&&u.email||'')} ist für diesen Planer noch nicht freigeschaltet. Bitte Christian, die Adresse in den Firestore-Regeln einzutragen (siehe README).</p><button class="btn" data-act="logout">Mit anderem Konto anmelden</button></section>`;
  return `<section class="card login"><h2>Familienplaner</h2><p>Melde dich mit deinem Google-Konto an. Danach siehst du alle Termine, Listen und Pläne der Familie.</p><button class="btn" data-act="login">Mit Google anmelden</button></section>`}
const V={uebersicht:vUeb,kalender:vKalender,urlaub:vUrlaub,essen:vEssen,einkauf:vEinkauf,merkzettel:vMerk,kontakte:vKontakte};
function render(){$('#nav').innerHTML=TABS.map(([k,l])=>`<a href="#${k}" class="${k===tab?'on':''}" ${k===tab?'aria-current="page"':''}>${l}</a>`).join('');
  const m=$('#main'),a=document.activeElement;let keep=null;if(a&&a.id&&m.contains(a))keep={id:a.id,v:a.value,s:a.selectionStart,e:a.selectionEnd};
  m.innerHTML=(state==='login'||state==='denied')?vLogin():V[tab]();
  if(keep){const n=document.getElementById(keep.id);if(n){if((n.tagName==='INPUT'&&n.type!=='checkbox')||n.tagName==='TEXTAREA')n.value=keep.v;n.focus({preventScroll:true});try{n.setSelectionRange(keep.s,keep.e)}catch(_){}}}
  tlFix()}
function route(){let h=location.hash.slice(1);if(h==='termine')h='kalender';tab=V[h]?h:'uebersicht';render();bnav();window.scrollTo(0,0)}
addEventListener('hashchange',route);
// Nur bei echter Breitenänderung neu zeichnen: Auf dem Handy löst schon das Ein- und Ausblenden der
// Adressleiste beim Wischen ein resize aus, und ein Neuzeichnen würde die Wischbewegung abbrechen.
let rz,rzW=innerWidth;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(innerWidth===rzW)return;rzW=innerWidth;if(tab==='urlaub')render()},200)});
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};

/* ---------- Dialog ---------- */
let cur=null;
function modal(title,body,onSave,onDel,delLabel){$('#mt').textContent=title;$('#mb').innerHTML=body;const d=$('#mdel');d.hidden=!onDel;d.textContent=delLabel||'Löschen';d.dataset.arm='';cur={onSave,onDel};$('#ov').classList.add('on');setTimeout(()=>{const f=$('#mb').querySelector('input:not([type=checkbox]),textarea');f&&f.focus()},30)}
function close(){$('#ov').classList.remove('on');cur=null}
$('#mx').addEventListener('click',close);
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')close()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&cur)close()});
$('#mdel').addEventListener('click',e=>{const b=e.currentTarget;if(!b.dataset.arm){b.dataset.arm='1';b.textContent='Wirklich löschen?';return}cur&&cur.onDel&&cur.onDel();close()});
$('#mf').addEventListener('submit',e=>{e.preventDefault();if(!cur)return;const fd=new FormData(e.target);if(cur.onSave(fd)!==false)close()});
const fld=(l,inner)=>`<label class="fld"><span>${l}</span>${inner}</label>`;
const inp=(n,v,ex='')=>`<input name="${n}" value="${esc(v)}" ${ex}>`;
const g=(fd,k)=>String(fd.get(k)||'').trim();

// Push vor einem Termin: Minuten vorher, 'vortag' = am Vortag um 18 Uhr. Ganztägig: um 8 Uhr am Tag (außer „am Vortag“).
const PUSHV=[['','keine'],['0','zum Beginn'],['15','15 Minuten vorher'],['30','30 Minuten vorher'],['60','1 Stunde vorher'],['120','2 Stunden vorher'],['vortag','am Vortag um 18 Uhr']];
function evForm(e,d){const n=!e;e=e||{datum:d||sel,wer:flt==='alle'?pers().map(p=>p.k):[flt],wdh:'keine',push:'60'};
  modal(n?'Neuer Termin':'Termin bearbeiten',fld('Was?',inp('titel',e.titel,'required placeholder="z. B. Zahnarzt"'))+`<div class="two">${fld('Datum',inp('datum',e.datum,'type="date" required'))}${fld('bis (mehrtägig)',inp('bis',e.bis,'type="date"'))}</div>
  <label class="cb"><input type="checkbox" name="ganz" ${e.ganz?'checked':''}> ganztägig</label><div class="two">${fld('Beginn',inp('zeit',e.zeit,'type="time"'))}${fld('Ende',inp('ende',e.ende,'type="time"'))}</div>
  <div class="fld"><span>Wer? (mehrere = gemeinsamer Termin)</span>${picks(e.wer||[])}</div>${fld('Ort',inp('ort',e.ort))}
  ${fld('Wiederholen',`<select name="wdh">${[['keine','nie'],['woche','jede Woche'],['monat','jeden Monat'],['jahr','jedes Jahr (z. B. Geburtstag)']].map(([k,l])=>`<option value="${k}" ${e.wdh===k?'selected':''}>${l}</option>`).join('')}</select>`)}${pushOk()?fld('Push-Erinnerung aufs Handy (ganztägig: um 8 Uhr)',`<select name="push">${PUSHV.map(([k,l])=>`<option value="${k}" ${String(e.push??'')===k?'selected':''}>${l}</option>`).join('')}</select>`):''}${fld('Notiz',`<textarea name="notiz" style="min-height:70px">${esc(e.notiz)}</textarea>`)}`,
  fd=>{const o={id:e.id,titel:g(fd,'titel'),datum:g(fd,'datum'),bis:g(fd,'bis'),ganz:fd.has('ganz'),zeit:g(fd,'zeit'),ende:g(fd,'ende'),wer:fd.getAll('wer'),ort:g(fd,'ort'),wdh:g(fd,'wdh')||'keine',notiz:g(fd,'notiz'),push:fd.has('push')?g(fd,'push'):(e.push??'')};if(!o.titel||!isDate(o.datum))return false;if(o.bis&&o.bis<o.datum)o.bis='';put('termine',o);sel=o.datum},n?null:()=>del('termine',e.id))}
function auForm(a,pre){const n=!a;a=a||{wer:flt!=='alle'?flt:pers()[0].k,von:sel,bis:sel,status:'beantragt',beantragtAm:today(),...(pre||{})};
  modal(n?'Urlaub beim Arbeitgeber':'Urlaub ändern',fld('Wer?',`<select name="wer" required>${persOpts(a.wer,'')}</select>`)+`<div class="two">${fld('Erster Urlaubstag',inp('von',a.von,'type="date" required'))}${fld('Letzter Urlaubstag',inp('bis',a.bis,'type="date" required'))}</div>`+
  fld('Status',`<select name="status">${STAT.map(([k,l])=>`<option value="${k}" ${(a.status||'geplant')===k?'selected':''}>${l}</option>`).join('')}</select>`)+`<div class="two">${fld('Beantragt am',inp('beantragtAm',a.beantragtAm,'type="date"'))}${fld('Genehmigt am',inp('genehmigtAm',a.genehmigtAm,'type="date"'))}</div>`+fld('Notiz (z. B. Vertretung, Antragsnummer)',inp('notiz',a.notiz))+`<p class="mut">Die Arbeitstage (Mo–Fr ohne Feiertage NRW) werden automatisch gezählt.</p>`,
  fd=>{const o={id:a.id,wer:g(fd,'wer'),von:g(fd,'von'),bis:g(fd,'bis'),status:g(fd,'status')||'geplant',beantragtAm:g(fd,'beantragtAm'),genehmigtAm:g(fd,'genehmigtAm'),notiz:g(fd,'notiz')};if(!o.wer||!isDate(o.von))return false;if(!isDate(o.bis)||o.bis<o.von)o.bis=o.von;if(o.status==='genehmigt'&&!o.genehmigtAm)o.genehmigtAm=today();put('arbeitsurlaub',o)},n?null:()=>del('arbeitsurlaub',a.id))}
function remForm(r){const n=!r;r=r||{};modal(n?'Neue Erinnerung':'Erinnerung bearbeiten',fld('Woran erinnern?',inp('text',r.text,'required placeholder="z. B. Kfz-Versicherung kündigen"'))+`<div class="two">${fld('Fällig am',inp('faellig',r.faellig,'type="date"'))}${fld('Für wen?',`<select name="wer">${persOpts(r.wer||'')}</select>`)}</div>`+(pushOk()?fld('Uhrzeit der Push-Nachricht (leer = 8 Uhr)',inp('zeit',r.zeit,'type="time"')):''),
  fd=>{if(!g(fd,'text'))return false;put('erinnerungen',{...r,text:g(fd,'text'),faellig:g(fd,'faellig'),zeit:fd.has('zeit')?g(fd,'zeit'):(r.zeit||''),wer:g(fd,'wer'),erledigt:!!r.erledigt})},n?null:()=>del('erinnerungen',r.id))}
function noteForm(x){const n=!x;x=x||{};modal(n?'Neue Notiz':'Notiz bearbeiten',fld('Titel',inp('titel',x.titel))+fld('Text',`<textarea name="text" rows="8">${esc(x.text)}</textarea>`)+`<label class="cb"><input type="checkbox" name="pin" ${x.angeheftet?'checked':''}> auf der Übersicht anheften</label>`,
  fd=>{if(!g(fd,'titel')&&!g(fd,'text'))return false;put('notizen',{...x,titel:g(fd,'titel'),text:String(fd.get('text')||''),angeheftet:fd.has('pin'),ts:Date.now()})},n?null:()=>del('notizen',x.id))}
function ctForm(c){const n=!c;c=c||{kat:'Sonstiges'};modal(n?'Neuer Kontakt':'Kontakt bearbeiten',fld('Name',inp('name',c.name,'required placeholder="z. B. Hausarzt Dr. …"'))+fld('Kategorie',`<select name="kat">${KAT.map(k=>`<option ${c.kat===k?'selected':''}>${k}</option>`).join('')}</select>`)+`<div class="two">${fld('Telefon',inp('tel',c.tel,'type="tel"'))}${fld('2. Telefon',inp('tel2',c.tel2,'type="tel"'))}</div>`+fld('E-Mail',inp('mail',c.mail,'type="email"'))+fld('Adresse',`<textarea name="adr" style="min-height:70px">${esc(c.adr)}</textarea>`)+fld('Notiz (z. B. Sprechzeiten)',inp('notiz',c.notiz)),
  fd=>{if(!g(fd,'name'))return false;put('kontakte',{id:c.id,name:g(fd,'name'),kat:g(fd,'kat'),tel:g(fd,'tel'),tel2:g(fd,'tel2'),mail:g(fd,'mail'),adr:g(fd,'adr'),notiz:g(fd,'notiz')})},n?null:()=>del('kontakte',c.id))}
function tripNew(){const a=sel>today()?sel:ds(addD(new Date(),30));const u={id:uid(),titel:'',ziel:'',von:a,bis:ds(addD(pd(a),6)),teilnehmer:pers().map(p=>p.k),farbe:TRIPCOL[S.urlaub.length%TRIPCOL.length],notizen:'',packliste:[],budget:{posten:[]},aufgaben:[],erstellt:new Date().toISOString()};
  modal('Reise planen',fld('Name der Reise',inp('titel','','required placeholder="z. B. Sommerurlaub"'))+fld('Ziel',inp('ziel','','placeholder="z. B. Usedom"'))+`<div class="two">${fld('von',inp('von',u.von,'type="date" required'))}${fld('bis',inp('bis',u.bis,'type="date" required'))}</div><div class="fld"><span>Wer fährt mit?</span>${picks(u.teilnehmer,'tn')}</div>`,
  fd=>{const o={...u,titel:g(fd,'titel'),ziel:g(fd,'ziel'),von:g(fd,'von'),bis:g(fd,'bis'),teilnehmer:fd.getAll('tn')};if(!o.titel||!isDate(o.von))return false;if(!isDate(o.bis)||o.bis<o.von)o.bis=o.von;trip=o.id;tTab='unterkunft';tlD=null;tlS=new Date(pd(o.von).getFullYear(),pd(o.von).getMonth(),1);put('urlaub',o);go('urlaub')})}
function famForm(){const l=pers();modal('Familie',`<p class="mut">Namen ändern sich überall im Planer. Die Farben ordnen Termine zu. Der Urlaubsanspruch (Tage pro Jahr beim Arbeitgeber) ist optional. An der Google-Adresse erkennt der Planer, wer ihn gerade benutzt.</p>`+l.map((p,i)=>`<div class="two" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">${fld(`<span class="chip" style="--c:${col(p.col)}">Person ${i+1}</span>`,inp('n'+i,p.name,i===0?'required':'placeholder="leer lassen zum Entfernen"'))}${fld('Urlaubstage/Jahr',inp('a'+i,p.anspruch??'','type="number" min="0" max="60" inputmode="numeric"'))}</div>${fld('Google-Adresse (zum Erkennen, mehrere mit Komma)',inp('m'+i,p.mail||'','type="text" inputmode="email" autocomplete="off" spellcheck="false" placeholder="name@gmail.com"'))}<label class="cb" style="margin:-4px 0 12px"><input type="checkbox" name="ff${i}" ${p.ferienfrei?'checked':''}> hat in den Schulferien frei (z. B. Lehrkraft)</label>`).join('')+fld('Weitere Person (optional)',inp('neu','','placeholder="Name"'))+pushSect()+(userMail()?'':`<div class="sect"><h3>Ich bin</h3>${fld('Damit dir beim Öffnen nur deine Termine und Erinnerungen angezeigt werden',`<select name="ich">${persOpts(me(),'Noch nicht gewählt')}</select>`)}</div>`)+dataSect(),
  fd=>{const out=l.map((p,i)=>({...p,ferienfrei:fd.has('ff'+i),name:g(fd,'n'+i),mail:g(fd,'m'+i),anspruch:g(fd,'a'+i)===''?'':Number(g(fd,'a'+i))})).filter(p=>p.name);const nn=g(fd,'neu');if(nn)out.push({k:'p'+uid(),name:nn,col:PAL.find(c=>!out.some(p=>p.col===c))||PAL[0],anspruch:''});if(!out.length)return false;const ich=g(fd,'ich');if(ich&&ich!==me())setMe(ich);put('familie',{id:'personen',list:out})})}
function ics(u){const a=pd(u.von),e=addD(pd(endOf(u)),1),f=d=>ds(d).replace(/-/g,''),x=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Familienplaner//Urlaub//DE','BEGIN:VEVENT','UID:'+u.id+'@familienplaner','DTSTAMP:'+f(new Date())+'T000000Z','DTSTART;VALUE=DATE:'+f(a),'DTEND;VALUE=DATE:'+f(e),'SUMMARY:'+x(u.titel),'LOCATION:'+x(u.ziel),'DESCRIPTION:'+x('Mit: '+(u.teilnehmer||[]).map(pName).join(', ')),'END:VEVENT','END:VCALENDAR'].join('\r\n')}
let fT;const flash=t=>{cpyMsg=t;render();clearTimeout(fT);fT=setTimeout(()=>{cpyMsg='';render()},3500)};
const copy=(txt,ok)=>{try{navigator.clipboard.writeText(txt).then(()=>flash(ok),()=>flash('Kopieren nicht möglich.'))}catch(_){flash('Kopieren nicht möglich.')}};


function dataSect(){return `<div class="sect"><h3>Daten</h3><p class="mut">${store&&store.mode==='firebase'?'Eure Daten liegen gemeinsam in Firebase. ':'Die Daten liegen nur in diesem Browser. '}Eine Sicherung ist eine Datei mit allen Einträgen, die du später wieder einspielen kannst.</p><div class="acts" style="justify-content:flex-start"><button type="button" class="btn g s" data-x="export">Sicherung herunterladen</button><label class="btn g s" style="display:inline-flex;align-items:center">Sicherung einspielen<input type="file" accept="application/json,.json" data-x="import" hidden></label>${store&&store.mode==='firebase'&&store.user?'<button type="button" class="btn g s" data-x="logout">Abmelden</button>':''}</div><p class="mut" id="xmsg" role="status"></p></div>`}
function exportData(){const me=store&&store.user&&(store.user.displayName||store.user.email)||'';put('familie',{id:'sicherung',am:new Date().toISOString(),von:me?String(me).split(' ')[0]:''});const data={app:'familienplaner',version:1,exportiert:new Date().toISOString(),daten:{}};COLS.forEach(c=>{data.daten[c]=S[c]});const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`familienplaner-${today()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function importData(file){const j=JSON.parse(await file.text()),d=j.daten||j;let n=0;for(const c of COLS){if(!Array.isArray(d[c]))continue;for(const o of d[c]){if(o&&typeof o==='object'&&o.id){await put(c,o,true);n++}}}render();return n}
$('#mb').addEventListener('click',async e=>{const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;if(x==='export')exportData();
  if(x==='pushAn')pushOn();if(x==='pushAus')pushOff().then(pushPaint);if(x==='pushProbe')pushProbe();
  if(x==='logout'){close();if(pushIsOn())await pushOff();store&&store.logout&&store.logout()}});
$('#mb').addEventListener('change',async e=>{const i=e.target;if(i.dataset.x!=='import'||!i.files[0])return;const m=$('#xmsg');try{const n=await importData(i.files[0]);m.textContent=n+' Einträge eingespielt.'}catch(err){m.textContent='Die Datei konnte nicht gelesen werden.'}i.value=''});

/* ---------- Push-Nachrichten aufs Handy ---------- */
// Jedes Gerät, auf dem Push eingeschaltet ist, legt in Firestore unter push/<geraet> seine Kennung (Token)
// von Firebase Cloud Messaging und die Person ab. Verschickt wird von GitHub aus (push/send.mjs, alle 15 Minuten).
const PUSH_KEY='familienplaner-push',DEV_KEY='familienplaner-geraet';
const devId=()=>{let d=ls(DEV_KEY);if(!d){d='g'+uid();ls(DEV_KEY,d)}return d};
const devName=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad|Macintosh.*Mobile/.test(u)?'iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows':/Mac/.test(u)?'Mac':'Gerät'};
const pushOk=()=>!!(CONFIG.vapidKey&&store&&store.mode==='firebase'&&store.user);
const pushCan=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const isIOS=()=>/iPhone|iPad/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const pushIsOn=()=>pushCan()&&Notification.permission==='granted'&&ls(PUSH_KEY)==='an';
const swReg=async()=>{await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});return navigator.serviceWorker.ready};
function pushSect(){if(!pushOk())return'';const k=me();let body,btn='';
  if(isIOS()&&!standalone())body='Auf dem iPhone kommen Push-Nachrichten nur an, wenn der Planer als App auf dem Home-Bildschirm liegt: in Safari auf Teilen und „Zum Home-Bildschirm“ tippen, dann den Planer über das neue Symbol öffnen und hier einschalten.';
  else if(!pushCan())body='Dieser Browser kann keine Push-Nachrichten empfangen.';
  else if(Notification.permission==='denied')body='Mitteilungen sind für den Planer auf diesem Gerät blockiert. Erlaube sie in den Einstellungen des Geräts (iPhone: Einstellungen › Mitteilungen › Familie) und öffne den Planer dann neu.';
  else if(pushIsOn()){body=`Auf diesem Gerät eingeschaltet${k?' für '+esc(pName(k)):''}.`;btn=`<button type="button" class="btn g s" data-x="pushProbe">Probe-Nachricht schicken</button><button type="button" class="btn g s" data-x="pushAus">Ausschalten</button>`}
  else{body='Auf diesem Gerät ausgeschaltet.';btn=`<button type="button" class="btn s" data-x="pushAn">Auf diesem Gerät einschalten</button>`}
  return `<div class="sect" id="psect"><h3>Push-Nachrichten</h3><p class="mut">Erinnerungen kommen am Fälligkeitstag (ohne Uhrzeit um 8 Uhr), Termine so, wie beim Termin unter „Push-Erinnerung“ eingestellt. Jede Person bekommt nur, was sie selbst oder alle betrifft. Die Nachricht kann bis zu etwa 15 Minuten später ankommen.</p><p>${body}</p>${btn?`<div class="acts" style="justify-content:flex-start">${btn}</div>`:''}<p class="mut" id="pmsg" role="status"></p></div>`}
function pushPaint(msg){const s=$('#psect');if(!s)return;s.outerHTML=pushSect();if(msg)$('#pmsg').textContent=msg}
async function pushSave(token){const k=me();await store.merge('push',devId(),{person:k,token,uid:store.user.uid,geraet:devName(),ts:Date.now()})}
// Wichtig fürs iPhone: Die Erlaubnis muss direkt beim Antippen angefragt werden, also vor jedem await.
async function pushOn(){const m=$('#pmsg');if(!me()){m.textContent='Der Planer weiß noch nicht, wer du bist. Trag oben bei deiner Person deine Google-Adresse ein, speichere und öffne „Familie“ noch einmal.';return}
  let perm;try{perm=await Notification.requestPermission()}catch(_){perm=Notification.permission}
  if(perm!=='granted'){pushPaint(perm==='denied'?'':'Ohne deine Erlaubnis geht es nicht. Tippe noch einmal und wähle „Erlauben“.');return}
  m.textContent='Wird eingeschaltet …';
  try{const token=await store.pushToken(await swReg());await pushSave(token);ls(PUSH_KEY,'an');pushPaint('Eingeschaltet. Tippe auf „Probe-Nachricht schicken“, um es auszuprobieren.')}
  catch(err){console.error(err);m.textContent='Das hat nicht geklappt: '+(err&&err.message||err)}}
async function pushOff(){ls(PUSH_KEY,'aus');try{await store.del('push',devId())}catch(_){}try{await store.pushDelete()}catch(_){}}
async function pushProbe(){const m=$('#pmsg');try{const r=await swReg();await r.showNotification('Familienplaner',{body:'So sieht eine Nachricht aus. Eine Probe über den Server folgt in den nächsten 15 Minuten.',icon:'icons/icon-192.png',tag:'probe-lokal'});
  await store.merge('push',devId(),{probe:Date.now()});m.textContent='Eine Nachricht sollte gleich erscheinen. Die zweite kommt in den nächsten 15 Minuten über den Server. Wenn auch sie ankommt, ist alles eingerichtet.'}
  catch(err){console.error(err);m.textContent='Das hat nicht geklappt: '+(err&&err.message||err)}}
// Beim Start: Token und Person auffrischen (Firebase tauscht Tokens gelegentlich aus).
// Auch wenn sich die Person dieses Geräts ändert („Nicht …?“ oder neue Google-Adresse), wird neu gespeichert.
let pushSyncedFor='';
function pushSync(){const k=me();if(!pushOk()||!pushIsOn()||!k||k===pushSyncedFor||!loaded.has('familie'))return;pushSyncedFor=k;
  swReg().then(r=>store.pushToken(r)).then(pushSave).catch(err=>{pushSyncedFor='';console.warn('Push auffrischen',err)})}

/* ---------- Mein Tag: beim Öffnen die heutigen Termine und fälligen Erinnerungen ---------- */
// Jedes Google-Konto wird einmal einer Person zugeordnet. Die Zuordnung liegt in Firestore unter
// familie/konto-<uid> und gilt damit auf allen Geräten dieses Kontos. Ohne Anmeldung (nur lokal)
// merkt sich der Browser die Person. E-Mail-Adressen werden dafür nirgends gespeichert.
// Das Fenster erscheint einmal pro Tag und Gerät und nur, wenn für die Person heute etwas ansteht.
const ME_KEY='familienplaner-ich',HI_KEY='familienplaner-heute-gezeigt',HI_SKIP='familienplaner-ich-spaeter';
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v)}catch(_){return''}};
const kontoId=()=>store&&store.mode==='firebase'&&store.user&&store.user.uid?'konto-'+store.user.uid:null;
// Erkennung über die Login-Adresse: Unter „Familie“ steht bei jeder Person ihre Google-Adresse (nur in Firestore,
// nicht im Code). gmail.com und googlemail.com gelten als dieselbe Adresse, Punkte vor dem @ zählen bei Gmail nicht.
const normMail=m=>{m=String(m||'').trim().toLowerCase().replace(/@googlemail\.com$/,'@gmail.com');const [a,d]=m.split('@');return d==='gmail.com'?a.replace(/\./g,'')+'@'+d:m};
const mailsOf=p=>String(p&&p.mail||'').split(/[\s,;]+/).map(normMail).filter(x=>x.includes('@'));
const userMail=()=>store&&store.mode==='firebase'&&store.user&&store.user.email?normMail(store.user.email):'';
function me(){const u=userMail(),pm=u&&pers().find(p=>mailsOf(p).includes(u));if(pm)return pm.k;
  const id=kontoId(),d=id&&get('familie',id),k=id?d&&d.person:ls(ME_KEY);return k&&pOf(k)?k:''}
// Mit Anmeldung: Die Adresse wird bei der gewählten Person eingetragen (und bei allen anderen entfernt).
function setMe(k){setTimeout(pushSync,0);const raw=store&&store.user&&store.user.email,u=userMail();if(!u){ls(ME_KEY,k);return}
  const list=pers().map(p=>{const own=String(p.mail||'').split(/[\s,;]+/).filter(x=>x&&normMail(x)!==u);if(p.k===k)own.push(raw);return{...p,mail:own.join(', ')}});
  put('familie',{id:'personen',list});
  // Zusätzlich eigenes Dokument pro Konto: Falls zwei gleichzeitig wählen und sich die Personenliste gegenseitig überschreibt, bleibt die Zuordnung erhalten.
  const id=kontoId();if(id)put('familie',{id,person:k,seit:today()})}
// Relevant: der Person zugeordnet, oder niemandem zugeordnet (gilt dann für alle).
const forMe=(w,k)=>{w=(Array.isArray(w)?w:[w]).filter(Boolean);return !w.length||w.includes(k)};
const myDay=k=>{const t=today();return{ev:S.termine.filter(e=>occ(e,t)&&forMe(e.wer,k)).sort((a,b)=>tkey(a).localeCompare(tkey(b))),
  rem:S.erinnerungen.filter(r=>!r.erledigt&&isDate(r.faellig)&&r.faellig<=t&&forMe(r.wer,k)).sort(byF)}};
const loaded=new Set();let hiDone=false,hiT,hiOpen='';
const hiReady=()=>state==='ok'&&store&&['termine','erinnerungen','familie'].every(c=>loaded.has(c))&&(store.mode!=='firebase'||store.user);
function hiCheck(){clearTimeout(hiT);hiT=setTimeout(()=>{if(hiDone||hiOpen||cur||!hiReady())return;
  const k=me(),t=today();
  if(!k){if(ls(HI_SKIP)===t)return;hiDone=true;hiWho();return}
  if(ls(HI_KEY)===t+'|'+k){hiDone=true;return}
  const d=myDay(k);hiDone=true;if(!d.ev.length&&!d.rem.length)return;
  ls(HI_KEY,t+'|'+k);hiShow()},900)}
const hiGreet=()=>{const h=new Date().getHours();return h<11?'Guten Morgen':h<18?'Hallo':'Guten Abend'};
function hiPaint(html,kind){hiOpen=kind;$('#hib').innerHTML=html;$('#hi').classList.add('on');setTimeout(()=>{const f=$('#hib').querySelector('[data-hi="ok"],[data-hi="pick"]');f&&f.focus()},30)}
function hiClose(){hiOpen='';$('#hi').classList.remove('on')}
function hiWho(){const k=me();
  hiPaint(`<h2 id="hit">Wer bist du?</h2><p class="mut">Dann zeigt dir der Planer beim Öffnen nur deine Termine und Erinnerungen und die, die alle betreffen.${userMail()?' Ich trage dafür deine Adresse unter <b>Familie</b> ein, dann erkennt dich der Planer auf jedem Gerät.':' Das gilt für diesen Browser.'}</p>
    <div class="who">${pers().map(p=>`<button type="button" class="btn g${p.k===k?' on':''}" data-hi="pick" data-k="${esc(p.k)}" style="--c:${col(p.col)}">${esc(p.name)}</button>`).join('')}</div>
    <div class="acts"><button type="button" class="btn g s" data-hi="spaeter">Später</button></div>`,'wer')}
function hiShow(){const k=me();if(!k)return hiWho();const d=myDay(k),t=today(),n=d.ev.length+d.rem.length;
  const evL=d.ev.map(e=>`<button type="button" class="item ev" data-hi="ev" data-id="${esc(e.id)}" style="--c:${evCol(e)}"><span class="time">${e.ganz||!e.zeit?'ganzt.':esc(e.zeit)}</span><span class="b"><span class="t">${esc(e.titel)} ${(e.wer||[]).length>1?'<span class="tag">gemeinsam</span>':''}</span>${e.ort?`<span class="mut">${esc(e.ort)}</span>`:''}</span></button>`).join('');
  hiPaint(`<p class="mut hid">${esc(fmtL(t))}</p><h2 id="hit">${hiGreet()}, ${esc(pName(k))}</h2>
    <p class="hisum">${n?`Heute ${n===1?'steht für dich eine Sache':'stehen für dich '+n+' Sachen'} an.`:'Heute steht für dich nichts an.'}</p>
    ${d.ev.length?`<h3>Termine</h3><div class="list">${evL}</div>`:''}
    ${d.rem.length?`<h3>Erinnerungen</h3><div class="list">${d.rem.map(remHtml).join('')}</div>`:''}
    <div class="acts"><button type="button" class="btn g s" data-hi="wer">Nicht ${esc(pName(k))}?</button><span class="sp"></span><button type="button" class="btn" data-hi="ok">Alles klar</button></div>`,'tag')}
$('#hi').addEventListener('click',e=>{if(e.target.id==='hi'){hiClose();return}
  const b=e.target.closest('[data-hi],[data-act]');if(!b)return;const a=b.dataset.hi||b.dataset.act,id=b.dataset.id;
  if(a==='ok')hiClose();
  else if(a==='spaeter'){ls(HI_SKIP,today());hiClose()}
  else if(a==='wer')hiWho();
  else if(a==='pick'){const k=b.dataset.k;setMe(k);ls(HI_KEY,today()+'|'+k);hiShow()}
  else if(a==='ev'){hiClose();evForm(get('termine',id))}
  else if(a==='remEdit'){hiClose();remForm(get('erinnerungen',id))}
  else if(a==='rem'){const r=get('erinnerungen',id);if(r){put('erinnerungen',{...r,erledigt:!r.erledigt});b.classList.toggle('on');b.closest('.item').querySelector('.grow>span').classList.toggle('done')}}});
addEventListener('keydown',e=>{if(e.key==='Escape'&&hiOpen)hiClose()});
// „Mein Tag“ später noch einmal öffnen (Knopf in der Übersicht)
function hiOpenNow(){me()?hiShow():hiWho()}

/* ---------- Unterkünfte: Ideen sammeln, abstimmen, Buchung festhalten ---------- */
// Sammlung „unterkuenfte“, ein Dokument pro Unterkunft, verknüpft über „reise“ mit einer Reise (urlaub).
// status: idee | gebucht | verworfen. stimmen {person: 1|-1|0}, kommentare {id: {wer,text,ts}} (als Objekte,
// damit gleichzeitige Stimmen und Kommentare per Teil-Änderung zusammengeführt werden statt sich zu überschreiben).
// buchung {ein,einZeit,aus,ausZeit,adresse,nr,preis,bezahlt,storno,rest,kontakt,link,notiz,dateien[{id,name,typ,groesse}]}
const PLAT=[[/booking\.com|^bkng\./,'Booking.com'],[/fewo-direkt|vrbo|homeaway|abritel|hmwy\.onelink|^vrbo\./,'Fewo-direkt'],[/airbnb\.|abnb\.me/,'Airbnb'],[/hometogo/,'HomeToGo'],[/holidu/,'Holidu'],[/traum-ferienwohnungen/,'Traum-Ferienwohnungen'],[/e-domizil/,'e-domizil'],[/novasol/,'Novasol'],[/interhome/,'Interhome'],[/belvilla/,'Belvilla'],[/expedia/,'Expedia'],[/hotels\.com/,'Hotels.com'],[/check24/,'Check24'],[/holidaycheck/,'HolidayCheck'],[/tui\./,'TUI'],[/google\./,'Google']];
const urlIn=s=>{const m=String(s||'').match(/https?:\/\/[^\s<>"']+/i);return m?m[0].replace(/[).,;!?]+$/,''):''};
const hostOf=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(_){return''}};
const platOf=u=>{const h=hostOf(u);if(!h)return'';const p=PLAT.find(([r])=>r.test(h));return p?p[1]:h};
// Zeitraum steht bei Booking, Airbnb und Fewo-direkt oft im Link selbst.
function linkInfo(u){const o={plattform:platOf(u)};let q;try{q=new URL(u).searchParams}catch(_){return o}
  const pick=ks=>{for(const k of ks){const v=q.get(k);if(isDate(v))return v}return''};
  o.anreise=pick(['checkin','check_in','checkIn','startDate','arrival','chkin','d1','start_date']);o.abreise=pick(['checkout','check_out','checkOut','endDate','departure','chkout','d2','end_date']);
  if(!o.anreise&&q.get('checkin_year'))o.anreise=`${q.get('checkin_year')}-${pad(q.get('checkin_month'))}-${pad(q.get('checkin_monthday'))}`;
  if(!o.abreise&&q.get('checkout_year'))o.abreise=`${q.get('checkout_year')}-${pad(q.get('checkout_month'))}-${pad(q.get('checkout_monthday'))}`;
  if(!isDate(o.anreise))o.anreise='';if(!isDate(o.abreise))o.abreise='';return o}
// Titel aus geteiltem Text: alles außer dem Link und typischen Floskeln der Apps.
// Einladungen und Buchungsbestätigungen aus den Apps: Der Text ist kein Name, deutet aber auf eine schon gebuchte Unterkunft.
const INVITE=/(hat mit dir|mit dir geteilt|einladung|eingeladen|invited you|shared .*(trip|details)|buchungsbestätigung|bestätigungsnummer|reservierung|bevorstehende[nr]? reise|your (upcoming )?(trip|booking|reservation))/i;
const titleIn=(t,u)=>INVITE.test(t||'')?'':String(t||'').replace(u||'@@','').replace(/https?:\/\/\S+/g,'').replace(/^[^:]{0,70}(gefunden|schau|sieh|check out|look at|anschauen|ansehen)[^:]*:\s*/i,'').replace(/\s+/g,' ').trim().slice(0,140);
// Vorschau (Titel, Bild) über den freien Dienst microlink.io: Die Portale erlauben kein direktes Auslesen im Browser.
// Es wird nur der Link der Unterkunft übertragen. Klappt es nicht, bleiben die Felder einfach zum Selbstausfüllen.
async function linkPreview(u){if(!u)return null;const ac=new AbortController(),t=setTimeout(()=>ac.abort(),9000);
  try{const r=await fetch('https://api.microlink.io/?url='+encodeURIComponent(u),{signal:ac.signal});const j=await r.json();if(j.status!=='success'||!j.data)return null;const d=j.data;
    return{titel:String(d.title||'').slice(0,140),bild:d.image&&d.image.url||'',beschreibung:String(d.description||'').slice(0,300),url:d.url||u}}catch(_){return null}finally{clearTimeout(t)}}
// Vorschau-Titel aufräumen: Zusätze der Portale weg, Ort herauslesen (z. B. Airbnb „Wohnung in Bremen · ★4,9 · 1 Schlafzimmer“).
const badTitle=t=>!t||/^(vrbo|fewo-?direkt|airbnb|booking\.com|hometogo|app store|google play|onelink|redirect|loading|just a moment|access denied|attention required|error|404)\b/i.test(t)||INVITE.test(t);
const cleanTitle=t=>String(t||'').replace(/\s*[|–-]\s*(airbnb|booking\.com|fewo-?direkt|vrbo|hometogo|holidu)\b.*$/i,'').replace(/\s*\((aktualisierte|updated) .*\)\s*$/i,'').replace(/\s*[–-]\s*(aktualisierte|updated) preise.*$/i,'').trim();
const nameOf=t=>cleanTitle(t).split(/\s+·\s+/)[0].trim();
function ortOf(t){t=cleanTitle(t);const a=t.split(/\s+·\s+/)[0],m=a.match(/\b(?:in|im|bei|am)\s+([A-ZÄÖÜ][\wÄÖÜäöüß.' -]{1,40})$/);if(m)return m[1].trim();const c=a.split(',');return c.length>1?c[c.length-1].trim().replace(/^\d{4,5}\s+/,''):''}
// Gleich im Dialog: Name, Ort und Bild holen, solange die Felder leer sind.
async function ukFormPreview(u){const f=$('#mf'),h=$('#ukhint');if(!f||!h)return;const pl=platOf(u);h.textContent=`Erkannt: ${pl}. Name und Bild werden geholt …`;
  const p=await linkPreview(u);const g=$('#mf');if(!g||!g.elements.url||urlIn(g.elements.url.value)!==u)return;const hh=$('#ukhint');
  if(!p||badTitle(p.titel)&&!p.bild){hh.textContent=`${pl} lässt sich gerade nicht automatisch auslesen. Bitte Name, Ort und Preis selbst eintragen.`;return}
  const nm=badTitle(p.titel)?'':nameOf(p.titel),ort=badTitle(p.titel)?'':ortOf(p.titel);
  if(nm&&!g.elements.titel.value)g.elements.titel.value=nm;if(ort&&!g.elements.ort.value)g.elements.ort.value=ort;if(p.bild&&g.elements.bild)g.elements.bild.value=p.bild;
  hh.innerHTML=`${p.bild&&safeUrl(p.bild)?`<img class="ukprev" src="${esc(p.bild)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`:''}Übernommen von ${esc(pl)}: ${[nm&&'Name',ort&&'Ort',p.bild&&'Bild'].filter(Boolean).join(', ')||'nichts'}. Den Preis zeigt ${esc(pl)} nicht öffentlich an, bitte selbst eintragen.`}
async function ukPreview(id){const x=get('unterkuenfte',id);if(!x||!x.url)return;const p=await linkPreview(x.url);if(!p)return;const cur=get('unterkuenfte',id);if(!cur)return;
  const part={vorschau:today()};const generic=!cur.titel||cur.titel===cur.plattform||INVITE.test(cur.titel),bad=badTitle(p.titel);if(p.titel&&!bad&&generic)part.titel=nameOf(p.titel);if(!bad&&!cur.ort&&ortOf(p.titel))part.ort=ortOf(p.titel);if(p.bild&&!cur.bild)part.bild=p.bild;
  if(p.url&&p.url!==cur.url){const li=linkInfo(p.url);if(!cur.anreise&&li.anreise){part.anreise=li.anreise;part.abreise=li.abreise}}
  ukMerge(id,part)}

const UKS=()=>S.unterkuenfte;
const ukOf=rid=>UKS().filter(x=>x.reise===rid);
const ukMerge=(id,part)=>{const o=get('unterkuenfte',id);if(!o)return;setLocal('unterkuenfte',id,deepMerge(o,part));render();if(store&&store.merge)store.merge('unterkuenfte',id,part).catch(fail);else put('unterkuenfte',get('unterkuenfte',id))};
const nights=(a,b)=>isDate(a)&&isDate(b)&&b>a?dayDiff(a,b):0;
const votes=x=>Object.entries(x.stimmen||{}).filter(([k,v])=>v&&pOf(k));
const score=x=>votes(x).reduce((s,[,v])=>s+v,0);
const koms=x=>Object.entries(x.kommentare||{}).filter(([,c])=>c&&c.text).map(([id,c])=>({...c,id})).sort((a,b)=>(a.ts||0)-(b.ts||0));
const ukPlat=x=>(x.url&&PLAT.some(([r])=>r.test(hostOf(x.url)))?platOf(x.url):'')||x.plattform||'';
const ukName=x=>(x.titel&&!INVITE.test(x.titel)?x.titel:'')||x.ort||(ukPlat(x)?'Unterkunft bei '+ukPlat(x):'Unterkunft');
const priceTxt=(x,n)=>{const p=Number(x.preis);if(!p)return'';if(x.preisArt==='nacht')return `${euro(p)} pro Nacht${n?' · '+euro(p*n)+' gesamt':''}`;return `${euro(p)} gesamt${n?' · '+euro(p/n)+' pro Nacht':''}`};
const mapsUrl=a=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(a);
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
let ukOpen=new Set(),ukMsg='';

function ukIdea(x,u){const id=esc(x.id),n=nights(x.anreise,x.abreise),k=me(),my=(x.stimmen||{})[k]||0,vs=votes(x),ks=koms(x),open=ukOpen.has(x.id),url=safeUrl(x.url),img=safeUrl(x.bild);
  const yes=vs.filter(([,v])=>v>0).map(([p])=>pName(p)),no=vs.filter(([,v])=>v<0).map(([p])=>pName(p));
  const out=u&&isDate(u.von)&&isDate(x.anreise)&&(x.anreise<u.von||(x.abreise||x.anreise)>endOf(u));
  return `<article class="uk${x.status==='verworfen'?' off':''}">
  <a class="ukimg" ${url?`href="${esc(url)}" target="_blank" rel="noopener"`:''} aria-label="${esc(ukName(x))} öffnen">${img?`<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:''}<span>${esc(ukPlat(x)||'Link')}</span></a>
  <div class="ukb"><div class="ukt"><b>${esc(ukName(x))}</b>${ukPlat(x)?`<span class="plat">${esc(ukPlat(x))}</span>`:''}</div>
  <div class="mut">${[x.ort&&x.titel?esc(x.ort):'',isDate(x.anreise)?`${fmtK(x.anreise)} – ${isDate(x.abreise)?fmtK(x.abreise):'?'}${n?` · ${n} ${n===1?'Nacht':'Nächte'}`:''}`:'',priceTxt(x,n)].filter(Boolean).join(' · ')}</div>
  ${out?'<div class="mut late">liegt nicht ganz im Reisezeitraum</div>':''}
  ${x.notiz?`<div class="uknote">${esc(x.notiz)}</div>`:''}
  ${x.status==='verworfen'?'':`<div class="votes"><button type="button" class="vote${my>0?' on':''}" data-act="ukVote" data-id="${id}" data-k="1" aria-pressed="${my>0}">Gefällt mir${yes.length?' · '+yes.length:''}</button><button type="button" class="vote no${my<0?' on':''}" data-act="ukVote" data-id="${id}" data-k="-1" aria-pressed="${my<0}">Eher nicht${no.length?' · '+no.length:''}</button>
  <span class="mut">${[yes.length?'dafür: '+esc(yes.join(', ')):'',no.length?'dagegen: '+esc(no.join(', ')):''].filter(Boolean).join(' · ')}</span></div>`}
  <div class="kom">${(open?ks:ks.slice(-1)).map(c=>`<div class="km"><b>${esc(pName(c.wer)||'?')}</b> ${esc(c.text)} <span class="mut">${c.ts?fmtK(ds(new Date(c.ts))):''}</span>${c.wer===k?` <button type="button" class="ib" data-act="ukKomDel" data-id="${id}" data-k="${esc(c.id)}" aria-label="Kommentar löschen">×</button>`:''}</div>`).join('')}
  ${ks.length>1&&!open?`<button type="button" class="lnk" data-act="ukKomAll" data-id="${id}">alle ${ks.length} Kommentare</button>`:''}
  <form class="add kadd" data-form="ukKom" data-id="${id}"><input id="kom-${id}" name="t" placeholder="Kommentar …" aria-label="Kommentar zu ${esc(ukName(x))}" autocomplete="off"><button class="btn g s">Senden</button></form></div>
  <div class="ukacts">${x.status==='verworfen'?`<button type="button" class="btn g s" data-act="ukBack" data-id="${id}">Wieder aufnehmen</button>`:`<button type="button" class="btn s" data-act="ukBook" data-id="${id}">Gebucht</button>`}${url?`<a class="btn g s" href="${esc(url)}" target="_blank" rel="noopener">Ansehen</a>`:''}<span class="sp"></span><button type="button" class="lnk" data-act="ukEdit" data-id="${id}">Bearbeiten</button>${x.status==='verworfen'?'':`<button type="button" class="lnk" data-act="ukOff" data-id="${id}">Verwerfen</button>`}</div>
  ${x.von?`<p class="mut by">gemerkt von ${esc(pName(x.von)||'?')}${x.ts?' am '+fmtK(ds(new Date(x.ts))):''}</p>`:''}</div></article>`}

function ukBooked(x,u){const b=x.buchung||{},id=esc(x.id),n=nights(b.ein,b.aus),t=today(),fs=Array.isArray(b.dateien)?b.dateien:[];
  const st=isDate(b.storno)?(b.storno>=t?`<span class="hl">kostenlos stornierbar bis ${fmtK(b.storno)}</span>`:`<span class="mut">Storno-Frist am ${fmtK(b.storno)} abgelaufen</span>`):'';
  const pay={offen:'noch nicht bezahlt',anzahlung:'angezahlt',bezahlt:'bezahlt',vorort:'Zahlung vor Ort'}[b.bezahlt]||'';
  const out=u&&isDate(b.ein)&&(!isDate(u.von)||b.ein<u.von||(b.aus||b.ein)>endOf(u));
  const row=(l,v)=>v?`<div class="kv"><span>${l}</span><span>${v}</span></div>`:'';
  return `<article class="uk booked"><div class="ukb">
  <div class="ukt"><span class="st st-genehmigt">gebucht</span><b>${esc(ukName(x))}</b>${ukPlat(x)?`<span class="plat">${esc(ukPlat(x))}</span>`:''}</div>
  <div class="kvs">${row('Check-in',isDate(b.ein)?esc(fmt(b.ein))+(b.einZeit?' ab '+esc(b.einZeit):''):'')}${row('Check-out',isDate(b.aus)?esc(fmt(b.aus))+(b.ausZeit?' bis '+esc(b.ausZeit):'')+(n?` · ${n} ${n===1?'Nacht':'Nächte'}`:''):'')}
  ${row('Adresse',b.adresse?`<a href="${mapsUrl(b.adresse)}" target="_blank" rel="noopener">${esc(b.adresse)}</a>`:'')}
  ${row('Buchungsnr.',b.nr?`<span class="sel">${esc(b.nr)}</span> <button type="button" class="lnk" data-act="ukCopy" data-k="${esc(b.nr)}">kopieren</button>`:'')}
  ${row('Preis',[Number(b.preis)?euro(b.preis):'',pay].filter(Boolean).join(' · '))}${row('Restzahlung',isDate(b.rest)&&b.bezahlt!=='bezahlt'?'fällig am '+fmtK(b.rest):'')}
  ${row('Storno',st)}${row('Gastgeber',b.kontakt?esc(b.kontakt).replace(/(\+?\d[\d \/-]{6,}\d)/g,m=>`<a href="tel:${m.replace(/[^\d+]/g,'')}">${m}</a>`):'')}
  ${row('Buchung',safeUrl(b.link)?`<a href="${esc(b.link)}" target="_blank" rel="noopener">in der ${esc(ukPlat(x)||'Buchungs')}-App öffnen</a>`:safeUrl(x.url)?`<a href="${esc(x.url)}" target="_blank" rel="noopener">Unterkunft ansehen</a>`:'')}
  ${row('Bestätigung',fs.map(f=>`<span class="file"><button type="button" class="lnk" data-act="ukFile" data-id="${id}" data-k="${esc(f.id)}">${esc(f.name||'Anhang')}</button></span>`).join(' '))}</div>
  ${b.notiz?`<div class="uknote">${esc(b.notiz)}</div>`:''}
  ${out?`<p class="mut late">Die Reise ist ${u&&isDate(u.von)?`für ${fmtK(u.von)} – ${fmtK(endOf(u))} eingetragen`:'noch ohne Datum'}. <button type="button" class="lnk" data-act="ukTripDates" data-id="${id}">Reisedaten an die Buchung anpassen</button></p>`:''}
  <div class="ukacts"><button type="button" class="btn g s" data-act="ukBook" data-id="${id}">Buchung bearbeiten</button>${koms(x).length?`<span class="mut">${koms(x).length} Kommentar${koms(x).length>1?'e':''} aus der Planung</span>`:''}</div></div></article>`}

function ukTab(u){const L=ukOf(u.id),bk=L.filter(x=>x.status==='gebucht').sort((a,b)=>((a.buchung||{}).ein||'9').localeCompare((b.buchung||{}).ein||'9')),
  id=L.filter(x=>x.status!=='gebucht'&&x.status!=='verworfen').sort((a,b)=>score(b)-score(a)||(b.ts||0)-(a.ts||0)),off=L.filter(x=>x.status==='verworfen');
  return `${bk.length?`<h3>Gebucht</h3><div class="uks">${bk.map(x=>ukBooked(x,u)).join('')}</div>`:''}
  <div class="bar" style="margin-top:${bk.length?18:0}px"><h3 class="sp" style="margin:0">${bk.length?'Weitere Ideen':'Ideen'}${id.length?' ('+id.length+')':''}</h3><button type="button" class="btn s" data-act="ukNew" data-id="${esc(u.id)}">+ Unterkunft merken</button></div>
  ${ukMsg?`<p class="mut" role="status">${esc(ukMsg)}</p>`:''}
  <div class="uks">${id.length?id.map(x=>ukIdea(x,u)).join(''):`<p class="empty">${bk.length?'Keine weiteren Ideen.':'Noch keine Unterkunft gemerkt. Füge einen Link von Booking, Fewo-direkt, Airbnb oder einer anderen Seite ein. Dann könnt ihr hier abstimmen und kommentieren.'}</p>`}</div>
  ${off.length?`<details style="margin-top:10px"><summary>Verworfen (${off.length})</summary><div class="uks">${off.map(x=>ukIdea(x,u)).join('')}</div></details>`:''}
  <details class="howto"><summary>Links direkt aus der Booking-, Airbnb- oder Fewo-App teilen</summary>
  <p><b>Android:</b> Den Planer einmal über das Browser-Menü „Zum Startbildschirm hinzufügen“ installieren. Danach erscheint „Familie“ im Teilen-Menü jeder App.</p>
  <p><b>iPhone:</b> Apple lässt Web-Apps nicht ins Teilen-Menü. Am schnellsten: In der App auf „Teilen“ und „Link kopieren“ tippen, dann hier „+ Unterkunft merken“. Der Link wird automatisch eingefügt. Wer es direkt im Teilen-Menü haben möchte, legt einmal einen Kurzbefehl an:</p>
  <ol><li>App „Kurzbefehle“ öffnen, mit + einen neuen Kurzbefehl anlegen und „Familienplaner“ nennen.</li><li>Oben auf das i tippen und „Im Share-Sheet anzeigen“ einschalten.</li><li>Aktion „URL-Codierung“ hinzufügen (Eingabe: Kurzbefehleingabe, Modus: Codieren).</li><li>Aktion „Text“ hinzufügen: <code>${esc(location.origin+location.pathname)}?text=</code> und dahinter die Variable „URL-codierter Text“.</li><li>Aktion „URLs öffnen“ hinzufügen.</li></ol>
  <p class="mut">Danach steht „Familienplaner“ im Teilen-Menü. Der Link öffnet sich in Safari, dort einmal mit Google anmelden.</p></details>`}

/* Dialog: Unterkunft merken oder bearbeiten */
function tripOpts(sel,allowNew){const t=today(),L=S.urlaub.slice().sort((a,b)=>(a.von||'9').localeCompare(b.von||'9'));const fut=L.filter(u=>!isDate(u.von)||endOf(u)>=t),past=L.filter(u=>isDate(u.von)&&endOf(u)<t);
  const o=u=>`<option value="${esc(u.id)}" ${u.id===sel?'selected':''}>${esc(u.titel||u.ziel||'Reise')}${isDate(u.von)?' · '+fmtK(u.von):''}</option>`;
  return fut.map(o).join('')+(past.some(u=>u.id===sel)?past.filter(u=>u.id===sel).map(o).join(''):'')+(allowNew?`<option value="_neu" ${!sel?'selected':''}>Neue Reise anlegen …</option>`:'')}
// Passende Reise zu einem Zeitraum: überlappend, sonst die nächste anstehende.
function guessTrip(a,b){const t=today(),L=S.urlaub.filter(u=>isDate(u.von));if(isDate(a)){const m=L.find(u=>a<=endOf(u)&&(isDate(b)?b:a)>=u.von);if(m)return m.id}
  if(trip&&get('urlaub',trip))return trip;const n=L.filter(u=>endOf(u)>=t).sort((x,y)=>x.von.localeCompare(y.von))[0];return n?n.id:''}
function ukForm(x,pre){const n=!x;x=x||{status:'idee',preisArt:'gesamt',...(pre||{})};const rid=x.reise||guessTrip(x.anreise,x.abreise);
  const canPaste=n&&!x.url&&navigator.clipboard&&navigator.clipboard.readText;
  modal(n?'Unterkunft merken':'Unterkunft bearbeiten',
  fld('Link (Booking, Fewo-direkt, Airbnb …)',`<div class="paste">${inp('url',x.url,'type="url" inputmode="url" autocomplete="off" placeholder="https://…"')}${canPaste?'<button type="button" class="btn g s" data-x="paste">Einfügen</button>':''}</div>`)+
  fld('Name',inp('titel',x.titel,'placeholder="wird aus dem Link geholt, wenn möglich"'))+
  `<div class="two">${fld('Ort',inp('ort',x.ort,'placeholder="z. B. Zinnowitz"'))}${fld('Reise',`<select name="reise">${tripOpts(rid,true)}</select>`)}</div>`+
  `<div class="fld nr" ${rid?'hidden':''}><span>Name der neuen Reise</span>${inp('neuReise','','placeholder="z. B. Sommerurlaub Ostsee"')}</div>`+
  `<div class="two">${fld('Anreise',inp('anreise',x.anreise,'type="date"'))}${fld('Abreise',inp('abreise',x.abreise,'type="date"'))}</div>`+
  `<div class="two">${fld('Preis €',inp('preis',x.preis,'type="number" step="any" min="0" inputmode="decimal"'))}${fld('Preis gilt',`<select name="preisArt"><option value="gesamt" ${x.preisArt!=='nacht'?'selected':''}>für den ganzen Aufenthalt</option><option value="nacht" ${x.preisArt==='nacht'?'selected':''}>pro Nacht</option></select>`)}</div>`+
  fld('Notiz',`<textarea name="notiz" style="min-height:60px" placeholder="z. B. Hund erlaubt, Strand 300 m, Sauna">${esc(x.notiz)}</textarea>`)+
  (n?`<label class="cb"><input type="checkbox" name="schon" ${x.schonGebucht?'checked':''}> Schon gebucht, gleich die Buchungsdaten eintragen</label>`:'')+`<input type="hidden" name="plattform" value="${esc(x.plattform)}"><input type="hidden" name="bild" value="${esc(x.bild)}"><p class="mut" id="ukhint">${n?'Name, Bild und Zeitraum werden aus dem Link geholt, soweit die Seite es zulässt. Alles lässt sich auch selbst eintragen.':''}</p>`,
  fd=>{let r=g(fd,'reise');const url=urlIn(g(fd,'url'))||g(fd,'url'),li=url?linkInfo(url):{};
    const o={...x,url,titel:g(fd,'titel'),ort:g(fd,'ort'),anreise:g(fd,'anreise'),abreise:g(fd,'abreise'),preis:g(fd,'preis')===''?'':Number(g(fd,'preis').replace(',','.'))||'',preisArt:g(fd,'preisArt')||'gesamt',notiz:g(fd,'notiz'),plattform:li.plattform||x.plattform||'',bild:g(fd,'bild')||x.bild||''};
    if(!o.url&&!o.titel&&!o.ort)return false;if(o.abreise&&o.anreise&&o.abreise<o.anreise)o.abreise='';
    if(r==='_neu'||!r){const nm=g(fd,'neuReise')||o.ort||'Neue Reise',a=isDate(o.anreise)?o.anreise:ds(addD(new Date(),30)),b=isDate(o.abreise)?o.abreise:ds(addD(pd(a),7));
      r=uid();put('urlaub',{id:r,titel:nm,ziel:o.ort||'',von:a,bis:b,teilnehmer:pers().map(p=>p.k),farbe:TRIPCOL[S.urlaub.length%TRIPCOL.length],notizen:'',packliste:[],budget:{posten:[]},aufgaben:[],erstellt:new Date().toISOString()})}
    o.reise=r;let nid;
    if(n){o.von=me();o.ts=Date.now();o.stimmen=o.von?{[o.von]:1}:{};o.kommentare={};nid=put('unterkuenfte',o)}
    // Beim Bearbeiten nur die Felder des Dialogs schreiben, damit inzwischen abgegebene Stimmen und Kommentare bleiben.
    else{const{url,titel,ort,anreise,abreise,preis,preisArt,notiz,plattform,reise,bild}=o;ukMerge(x.id,{url,titel,ort,anreise,abreise,preis,preisArt,notiz,plattform,reise,bild});nid=x.id}const schon=n&&fd.has('schon');Promise.resolve(nid).then(id=>{if(!o.bild&&(n||(o.url&&o.url!==x.url)))ukPreview(id);if(schon)setTimeout(()=>{const y=get('unterkuenfte',id);y&&ukBookForm(y)},60)});
    trip=r;tTab='unterkunft';const u=get('urlaub',r);if(u&&isDate(u.von)){tlS=new Date(pd(u.von).getFullYear(),pd(u.von).getMonth(),1);tlD=null}
    if(tab!=='urlaub')go('urlaub');else render()},
  n?null:()=>ukRemove(x.id),'Unterkunft löschen');
  $('#mf').dataset.ukLast=x.url||'';
  if(n&&urlIn(x.url))setTimeout(()=>ukFormPreview(urlIn(x.url)),0);
  // Einfügen-Knopf: Nur das Lesen der Zwischenablage steht im try, damit ein Fehler beim Verarbeiten nicht als „nicht erlaubt“ erscheint.
  if(canPaste)setTimeout(()=>{const b=$('#mb [data-x=paste]');b&&b.addEventListener('click',async()=>{let t='';try{t=await navigator.clipboard.readText()}catch(_){}
    if(urlIn(t))ukFillFromText(t,'');else{const h=$('#ukhint');if(h)h.textContent='Die Zwischenablage enthält keinen Link. Tippe ins Feld und wähle „Einfügen“.';const i=$('#mf [name=url]');i&&i.focus()}})},0)}
// Füllt den Dialog aus einem geteilten oder eingefügten Text.
function ukFillFromText(text,title){const f=$('#mf'),u=urlIn(text)||urlIn(title);if(!f)return;const set=(n,v)=>{const i=f.elements[n];if(i&&v&&!i.value)i.value=v};
  if(u){f.elements.url.value=u;ukLinkChanged()}const tt=titleIn(text,u)||titleIn(title,u);if(tt&&!/^https?:/.test(tt))set('titel',tt);if(INVITE.test(text+' '+title)&&f.elements.schon){f.elements.schon.checked=true;set('notiz',String(text).replace(u,'').trim())}}
function ukLinkChanged(){const f=$('#mf');if(!f||!f.elements.url)return;const raw=f.elements.url.value,u=urlIn(raw);if(!u)return;
  // Nur einen geänderten Link auswerten, sonst würde z. B. das Verlassen des Feldes eine bewusst gewählte Reise überschreiben.
  if(raw===f.dataset.ukLast)return;f.dataset.ukLast=raw;
  // Ganzer geteilter Text (z. B. Einladung mit Link) ins Feld eingefügt: Text auswerten, Link übernehmen.
  if(raw.trim()!==u&&/\s/.test(raw.trim())){f.elements.url.value=u;ukFillFromText(raw,'');return}if(u!==f.elements.url.value)f.elements.url.value=u;const li=linkInfo(u);
  f.elements.plattform.value=li.plattform||'';['anreise','abreise'].forEach(k=>{if(li[k]&&!f.elements[k].value)f.elements[k].value=li[k]});
  if(li.anreise&&f.elements.reise){const r=guessTrip(li.anreise,li.abreise);if(r){f.elements.reise.value=r;ukTripSel()}}
  $('#ukhint').textContent=li.plattform?`Erkannt: ${li.plattform}${li.anreise?`, ${fmtK(li.anreise)} – ${li.abreise?fmtK(li.abreise):'?'}`:''}.`:'';if(li.plattform)ukFormPreview(u)}
function ukTripSel(){const f=$('#mf'),nr=f&&f.querySelector('.nr');if(nr)nr.hidden=f.elements.reise.value!=='_neu'}
$('#mb').addEventListener('input',e=>{if(e.target.name==='url')ukLinkChanged()});
// iOS meldet Einfügen nicht immer als input: zusätzlich nach paste und beim Verlassen des Feldes auswerten.
$('#mb').addEventListener('paste',e=>{if(e.target.name==='url')setTimeout(ukLinkChanged,0)});
$('#mb').addEventListener('focusout',e=>{if(e.target.name==='url')ukLinkChanged()});
$('#mb').addEventListener('change',e=>{if(e.target.name==='reise')ukTripSel()});

/* Dialog: Buchung festhalten */
function ukBookForm(x){const ru=get('urlaub',x.reise)||{},e0=x.anreise||(isDate(ru.von)?ru.von:''),a0=x.abreise||(isDate(ru.von)?endOf(ru):''),nn=nights(e0,a0),b={ein:e0,aus:a0,preis:x.preis&&x.preisArt==='nacht'?(nn?Number(x.preis)*nn:''):x.preis||'',bezahlt:'offen',...(x.buchung||{})},fs=Array.isArray(b.dateien)?b.dateien:[];
  modal(x.status==='gebucht'?'Buchung bearbeiten':`Gebucht: ${ukName(x)}`,
  `<div class="two">${fld('Check-in',inp('ein',b.ein,'type="date" required'))}${fld('ab Uhrzeit',inp('einZeit',b.einZeit,'type="time"'))}</div><div class="two">${fld('Check-out',inp('aus',b.aus,'type="date" required'))}${fld('bis Uhrzeit',inp('ausZeit',b.ausZeit,'type="time"'))}</div>`+
  fld('Adresse',`<textarea name="adresse" style="min-height:56px">${esc(b.adresse)}</textarea>`)+
  `<div class="two">${fld('Buchungsnummer',inp('nr',b.nr,'autocomplete="off"'))}${fld('Preis gesamt €',inp('preis',b.preis,'type="number" step="any" min="0" inputmode="decimal"'))}</div>`+
  `<div class="two">${fld('Bezahlt?',`<select name="bezahlt">${[['offen','noch nicht'],['anzahlung','angezahlt'],['bezahlt','vollständig bezahlt'],['vorort','Zahlung vor Ort']].map(([k,l])=>`<option value="${k}" ${b.bezahlt===k?'selected':''}>${l}</option>`).join('')}</select>`)}${fld('Restzahlung fällig am',inp('rest',b.rest,'type="date"'))}</div>`+
  fld('Kostenlos stornierbar bis',inp('storno',b.storno,'type="date"'))+
  fld('Gastgeber / Kontakt',inp('kontakt',b.kontakt,'placeholder="Name, Telefon"'))+
  fld('Link zur Buchung (aus der Bestätigungsmail)',inp('link',b.link,'type="url" inputmode="url" placeholder="https://…"'))+
  fld('Notiz',`<textarea name="notiz" style="min-height:56px" placeholder="z. B. Schlüsselbox-Code, Parkplatz, Endreinigung">${esc(b.notiz)}</textarea>`)+
  `<div class="fld"><span>Buchungsbestätigung (PDF oder Foto)</span>${fs.length?`<div class="files">${fs.map(f=>`<label class="cb"><input type="checkbox" name="keep" value="${esc(f.id)}" checked> ${esc(f.name)} <span class="mut">${f.groesse?Math.round(f.groesse/1024)+' KB':''}</span></label>`).join('')}</div>`:''}<input type="file" name="dateien" multiple accept="application/pdf,image/*"><span class="mut">PDF bis ca. 700 KB, Fotos werden automatisch verkleinert. Der Haken entfernt einen Anhang.</span></div>`+
  `<p class="mut">Der Aufenthalt erscheint mit Check-in und Check-out im Kalender. ${'Für die Storno-Frist und die Restzahlung legt der Planer Erinnerungen an.'}</p>`,
  fd=>{const nb={...b,ein:g(fd,'ein'),einZeit:g(fd,'einZeit'),aus:g(fd,'aus'),ausZeit:g(fd,'ausZeit'),adresse:g(fd,'adresse'),nr:g(fd,'nr'),preis:g(fd,'preis')===''?'':Number(g(fd,'preis').replace(',','.'))||'',bezahlt:g(fd,'bezahlt'),rest:g(fd,'rest'),storno:g(fd,'storno'),kontakt:g(fd,'kontakt'),link:g(fd,'link'),notiz:g(fd,'notiz')};
    if(!isDate(nb.ein))return false;if(!isDate(nb.aus)||nb.aus<nb.ein)nb.aus=nb.ein;
    const keep=new Set(fd.getAll('keep'));fs.filter(f=>!keep.has(f.id)).forEach(f=>store&&store.delFile&&store.delFile(f.id).catch(()=>{}));nb.dateien=fs.filter(f=>keep.has(f.id));
    const files=fd.getAll('dateien').filter(f=>f&&f.size);
    const part={status:'gebucht',buchung:nb,gebuchtAm:x.gebuchtAm||today()};ukMerge(x.id,part);const o={...x,...part};ukSideEffects(o);trip=o.reise;tTab='unterkunft';render();
    if(files.length)ukUpload(o.id,files)},
  x.status==='gebucht'?()=>{ukMerge(x.id,{status:'idee'});ukSideEffects({...x,status:'idee'})}:null,'Doch nicht gebucht')}

// Nach dem Buchen: Erinnerungen für Storno-Frist und Restzahlung, Budgetposten, Aufgabe „Unterkunft buchen“ abhaken.
function ukSideEffects(x){const b=x.buchung||{},on=x.status==='gebucht',u=get('urlaub',x.reise),nm=ukName(x),rt=u?` (${u.titel||u.ziel||'Reise'})`:'';
  const rem=(rid,date,text)=>{const old=get('erinnerungen',rid);if(on&&isDate(date)){const f=ds(addD(pd(date),-3));if(!old||old.text!==text||old.faellig!==f)put('erinnerungen',{id:rid,text,faellig:f,wer:'',erledigt:old?old.erledigt&&old.faellig===f:false,unterkunft:x.id})}else if(old)del('erinnerungen',rid)};
  rem('uk-storno-'+x.id,b.storno,`Storno-Frist: ${nm}${rt} ist nur bis ${isDate(b.storno)?fmtK(b.storno):''} kostenlos stornierbar`);
  rem('uk-rest-'+x.id,b.bezahlt==='bezahlt'||b.bezahlt==='vorort'?'':b.rest,`Restzahlung für ${nm}${rt} fällig am ${isDate(b.rest)?fmtK(b.rest):''}`);
  if(!u)return;tripMut(u.id,o=>{const P=posten(o),i=P.findIndex(p=>p.unterkunft===x.id),pr=Number(b.preis)||0;
    if(on&&pr){const it={text:'Unterkunft: '+nm,geplant:pr,ist:b.bezahlt==='bezahlt'?pr:(i>=0?P[i].ist:''),unterkunft:x.id};if(i>=0)P[i]=it;else{const e=P.findIndex(p=>p.text==='Unterkunft'&&!p.geplant&&!p.ist&&!p.unterkunft);if(e>=0)P[e]=it;else P.push(it)}}
    else if(i>=0)P.splice(i,1);
    if(on)(o.aufgaben||[]).forEach(a=>{if(/^unterkunft buchen$/i.test(a.text||''))a.erledigt=true})})}
function ukRemove(id){const x=get('unterkuenfte',id);if(!x)return;((x.buchung||{}).dateien||[]).forEach(f=>store&&store.delFile&&store.delFile(f.id).catch(()=>{}));ukSideEffects({...x,status:'weg'});del('unterkuenfte',id)}

/* Anhänge: als Daten in Firestore (ohne kostenpflichtigen Firebase-Speicher). Ein Dokument darf höchstens 1 MB groß sein. */
const MAXF=950000;
const readURL=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function shrink(f){const url=await readURL(f);if(!/^image\//.test(f.type)||f.type==='image/gif')return url;
  const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url});
  for(const [m,q] of [[1800,.82],[1400,.75],[1100,.7]]){const s=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);const d=c.toDataURL('image/jpeg',q);if(d.length<MAXF)return d}
  return url}
async function ukUpload(id,files){const done=[],bad=[];ukMsg='Anhang wird gespeichert …';render();
  for(const f of files){try{const data=await shrink(f);if(data.length>MAXF){bad.push(f.name);continue}const fid=uid(),typ=data.slice(5,data.indexOf(';'))||f.type,name=/^image\//.test(typ)&&!/\.(jpe?g)$/i.test(f.name)?f.name.replace(/\.[^.]+$/,'')+'.jpg':f.name;
    await store.putFile(fid,{name,typ,data,unterkunft:id,ts:Date.now()});done.push({id:fid,name,typ,groesse:Math.round(data.length*.75)})}catch(e){console.error(e);bad.push(f.name)}}
  const x=get('unterkuenfte',id);if(x&&done.length){const b=x.buchung||{};ukMerge(id,{buchung:{dateien:(Array.isArray(b.dateien)?b.dateien:[]).concat(done)}})}
  ukMsg=bad.length?`Nicht gespeichert (zu groß oder unlesbar): ${bad.join(', ')}. Tipp: Ein Screenshot der Bestätigung ist meist klein genug.`:done.length?`${done.length} Anhang${done.length>1?'e':''} gespeichert.`:'';render();if(ukMsg&&!bad.length)setTimeout(()=>{ukMsg='';render()},3500)}
async function ukFile(fid,name){hiPaint(`<h2 id="hit">${esc(name||'Anhang')}</h2><p class="mut">Wird geladen …</p>`,'datei');
  let d=null;try{d=await store.getFile(fid)}catch(e){console.error(e)}
  if(!d||!d.data){hiPaint(`<h2 id="hit">${esc(name||'Anhang')}</h2><p>Der Anhang konnte nicht geladen werden. Bitte Verbindung prüfen.</p><div class="acts"><span class="sp"></span><button type="button" class="btn" data-hi="ok">Schließen</button></div>`,'datei');return}
  const bin=atob(d.data.split(',')[1]||''),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);const url=URL.createObjectURL(new Blob([arr],{type:d.typ||'application/octet-stream'}));
  hiPaint(`<h2 id="hit">${esc(d.name||name||'Anhang')}</h2>${/^image\//.test(d.typ)?`<img class="fprev" src="${url}" alt="">`:/pdf/.test(d.typ)&&innerWidth>=900?`<iframe class="fprev" src="${url}" title="${esc(d.name)}"></iframe>`:''}
    <div class="acts"><a class="btn g" href="${url}" target="_blank" rel="noopener" download="${esc(d.name||'anhang')}">Öffnen / Sichern</a><span class="sp"></span><button type="button" class="btn" data-hi="ok">Schließen</button></div>`,'datei')}

/* Kalender: Check-in, Check-out und „ihr wohnt hier“ */
const ukDay=(d,all)=>{const out=[];UKS().forEach(x=>{const b=x.buchung||{};if(x.status!=='gebucht'||!isDate(b.ein))return;const u=get('urlaub',x.reise);if(!all&&u&&!fOK(u.teilnehmer))return;const a=isDate(b.aus)?b.aus:b.ein;
  if(d===b.ein)out.push([x,'ein']);else if(d===a)out.push([x,'aus']);else if(d>b.ein&&d<a)out.push([x,'da'])});return out};
const ukCol=x=>{const u=get('urlaub',x.reise);return u?tripCol(u):TRIPCOL[0]};
const ukHtml=([x,k])=>{const b=x.buchung||{};return `<button type="button" class="item ev" data-act="ukGo" data-id="${esc(x.id)}" style="--c:${ukCol(x)}"><span class="time">${k==='ein'?'Check-in':k==='aus'?'Check-out':'Unterkunft'}</span><span class="b"><span class="t">${esc(ukName(x))}</span><span class="mut">${[k==='ein'&&b.einZeit?'ab '+esc(b.einZeit):'',k==='aus'&&b.ausZeit?'bis '+esc(b.ausZeit):'',b.adresse?esc(b.adresse.split('\n')[0]):'',b.nr&&k==='ein'?'Nr. '+esc(b.nr):''].filter(Boolean).join(' · ')}</span></span></button>`};
const ukLabs=d=>ukDay(d).filter(([,k])=>k!=='da').map(([x,k])=>`<span class="lab" style="--c:${ukCol(x)}">${k==='ein'?'Check-in':'Check-out'} ${esc(ukName(x))}</span>`);

/* Geteilter Link: ?url=…&text=…&title=… (Teilen-Menü auf Android, Kurzbefehl auf dem iPhone) */
let shared=null;
{const q=new URLSearchParams(location.search);const u=q.get('url')||'',t=q.get('text')||'',ti=q.get('title')||'';if(urlIn(u)||urlIn(t)||urlIn(ti))shared={url:urlIn(u)||urlIn(t)||urlIn(ti),text:t,title:ti};
  if(q.has('url')||q.has('text')||q.has('title')){q.delete('url');q.delete('text');q.delete('title');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+location.hash)}}
let shT;function sharedCheck(){if(!shared)return;clearTimeout(shT);shT=setTimeout(()=>{if(!shared||cur||state!=='ok'||!loaded.has('urlaub')||!loaded.has('unterkuenfte')||(store&&store.mode==='firebase'&&!store.user))return;
  const s=shared;shared=null;hiClose();const dup=UKS().find(x=>x.url===s.url);if(dup){trip=dup.reise;tTab='unterkunft';go('urlaub');ukMsg='Diesen Link habt ihr schon gemerkt.';render();return}
  const li=linkInfo(s.url);const inv=INVITE.test(s.text+' '+s.title);ukForm(null,{url:s.url,plattform:li.plattform,anreise:li.anreise,abreise:li.abreise,titel:titleIn(s.text,s.url)||titleIn(s.title,s.url),schonGebucht:inv,notiz:inv?String(s.text||s.title).replace(s.url,'').trim():''})},400)}

/* ---------- Ereignisse ---------- */
const M=$('#main');
const tripMut=(id,fn)=>{const u=get('urlaub',id);if(!u)return;const o=JSON.parse(JSON.stringify(u));fn(o);setLocal('urlaub',id,o);put('urlaub',o);render()};
const posten=o=>{o.budget=o.budget&&!Array.isArray(o.budget)?o.budget:{posten:Array.isArray(o.budget)?o.budget:[]};return o.budget.posten=Array.isArray(o.budget.posten)?o.budget.posten:[]};
M.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id,k=b.dataset.k;
  if(a==='backup'){exportData();render()}
  if(a==='login'){store&&store.login&&store.login().catch(()=>status('Anmeldung abgebrochen'))}
  else if(a==='logout'){store&&store.logout&&store.logout()}
  else if(a==='newEv')evForm(null,b.dataset.d);
  else if(a==='ev')evForm(get('termine',id));
  else if(a==='meinTag')hiOpenNow();
  else if(a==='day'){sel=b.dataset.d;const x=pd(sel);if(x.getMonth()!==calM.getMonth()||x.getFullYear()!==calM.getFullYear())calM=new Date(x.getFullYear(),x.getMonth(),1);render()}
  else if(a==='dayGo'||a==='dayM'){sel=b.dataset.d;const x=pd(sel);calM=new Date(x.getFullYear(),x.getMonth(),1);calV='monat';go('kalender')}
  else if(a==='mon'){const n=+b.dataset.n;if(n===0){calM=new Date(now.getFullYear(),now.getMonth(),1);sel=today()}else calM=new Date(calM.getFullYear(),calM.getMonth()+n,1);render()}
  else if(a==='calV'){calV=k;if(k==='jahr')yr=calM.getFullYear();render()}
  else if(a==='yr'){yr+=+b.dataset.n;render()}
  else if(a==='flt'){flt=k;render()}
  else if(a==='wk'){const n=+b.dataset.n;wk=n?addD(wk,n):monday(new Date());render()}
  else if(a==='toShop')toShop();
  else if(a==='shop'){const x=get('einkauf',id);x&&put('einkauf',{...x,erledigt:!x.erledigt})}
  else if(a==='shopDel')del('einkauf',id);
  else if(a==='shopClear')S.einkauf.filter(x=>x.erledigt).forEach(x=>del('einkauf',x.id));
  else if(a==='shopCopy')copy('Einkaufszettel\n'+S.einkauf.filter(x=>!x.erledigt).map(x=>'- '+x.text).join('\n'),'Kopiert.');
  else if(a==='rem'){const r=get('erinnerungen',id);r&&put('erinnerungen',{...r,erledigt:!r.erledigt})}
  else if(a==='remEdit')remForm(get('erinnerungen',id));
  else if(a==='remNew')remForm();
  else if(a==='remClear')S.erinnerungen.filter(r=>r.erledigt).forEach(r=>del('erinnerungen',r.id));
  else if(a==='noteNew')noteForm();
  else if(a==='note')noteForm(get('notizen',id));
  else if(a==='ctNew')ctForm();
  else if(a==='ct')ctForm(get('kontakte',id));
  else if(a==='au')auForm(get('arbeitsurlaub',id));
  else if(a==='auNew')auForm(null,b.dataset.d?{von:b.dataset.d,bis:b.dataset.d}:null);
  else if(a==='auFor'){const u=get('urlaub',id);u&&auForm(null,{wer:k,von:u.von,bis:endOf(u),notiz:u.titel||''})}
  else if(a==='auY'){auY+=+b.dataset.n;render()}
  else if(a==='tripNew')tripNew();
  else if(a==='tripGo'){trip=id;const u=get('urlaub',id);if(u&&isDate(u.von))tlS=new Date(pd(u.von).getFullYear(),pd(u.von).getMonth(),1);tlD=null;go('urlaub')}
  else if(a==='tripSel'){trip=id;render();if(innerWidth<900){const d=M.querySelector('.split.tsplit>section');d&&d.scrollIntoView({block:'start'})}}
  else if(a==='tripClose'){trip=null;render()}
  else if(a==='tl')tlGo(+b.dataset.n)
  else if(a==='tTab'){tTab=k;render()}
  else if(a==='packF'){packF=k;render()}
  else if(a==='tripCol')tripMut(id,o=>{o.farbe=k});
  else if(a==='tripChk'||a==='tripDel')tripMut(id,o=>{const i=+b.dataset.i,arr=k==='budget'?posten(o):(o[k]=Array.isArray(o[k])?o[k]:[]);if(a==='tripDel')arr.splice(i,1);else if(arr[i])arr[i].erledigt=!arr[i].erledigt});
  else if(a==='tripTpl')tripMut(id,o=>{if(k==='budget'){const B=posten(o),h=new Set(B.map(x=>x.text));STD_BUD.forEach(t=>{if(!h.has(t))B.push({text:t,geplant:'',ist:''})})}else{const L=o[k]=Array.isArray(o[k])?o[k]:[],h=new Set(L.map(x=>x.text));(k==='packliste'?STD_PACK:STD_AUFG).forEach(t=>{if(!h.has(t))L.push(k==='packliste'?{text:t,person:'',erledigt:false}:{text:t,faellig:'',person:'',erledigt:false})})}});
  else if(a==='ics'){const u=get('urlaub',id);if(u&&isDate(u.von))copy(ics(u),'Kopiert. In eine .ics-Datei einfügen und in Google- oder Apple-Kalender importieren.')}
  else if(a==='tripDelete'){if(!b.dataset.arm){b.dataset.arm='1';b.textContent='Wirklich löschen?';return}trip=null;ukOf(id).forEach(x=>ukRemove(x.id));del('urlaub',id);render()}
  else if(a==='ukNew')ukForm(null,{reise:id});
  else if(a==='ukEdit')ukForm(get('unterkuenfte',id));
  else if(a==='ukBook'){const x=get('unterkuenfte',id);x&&ukBookForm(x)}
  else if(a==='ukOff')ukMerge(id,{status:'verworfen'});
  else if(a==='ukBack')ukMerge(id,{status:'idee'});
  else if(a==='ukVote'){const m=me();if(!m){hiWho();return}const x=get('unterkuenfte',id),v=+k;if(x)ukMerge(id,{stimmen:{[m]:((x.stimmen||{})[m]||0)===v?0:v}})}
  else if(a==='ukKomAll'){ukOpen.add(id);render()}
  else if(a==='ukKomDel')ukMerge(id,{kommentare:{[k]:null}});
  else if(a==='ukCopy')copy(k,'Buchungsnummer kopiert.');
  else if(a==='ukFile'){const x=get('unterkuenfte',id),f=((x&&x.buchung||{}).dateien||[]).find(f=>f.id===k);ukFile(k,f&&f.name)}
  else if(a==='ukTripDates'){const x=get('unterkuenfte',id),b=x&&x.buchung||{};if(x&&isDate(b.ein)){const u=get('urlaub',x.reise);if(u)tripMut(u.id,o=>{if(!isDate(o.von)||b.ein<o.von)o.von=b.ein;const e=isDate(b.aus)?b.aus:b.ein;if(!isDate(o.bis)||e>o.bis)o.bis=e})}}
  else if(a==='ukGo'){const x=get('unterkuenfte',id);if(x){trip=x.reise;tTab='unterkunft';const u=get('urlaub',x.reise);if(u&&isDate(u.von))tlS=new Date(pd(u.von).getFullYear(),pd(u.von).getMonth(),1);tlD=null;go('urlaub')}}
});
M.addEventListener('submit',e=>{const f=e.target;e.preventDefault();const fd=new FormData(f),t=String(fd.get('t')||'').trim();if(!t)return;const ti=f.querySelector('input[name=t]');ti.value='';ti.focus();
  if(f.dataset.form==='shop')put('einkauf',{text:t,erledigt:false,ts:Date.now()});
  else if(f.dataset.form==='ukKom'){const m=me();if(!m){ti.value=t;hiWho();return}ukOpen.add(f.dataset.id);ukMerge(f.dataset.id,{kommentare:{[uid()]:{wer:m,text:t,ts:Date.now()}}});setTimeout(()=>{const i=document.getElementById('kom-'+f.dataset.id);i&&i.focus()},0)}
  else if(f.dataset.form==='budget'){const gv=String(fd.get('g')||'').replace(',','.').trim();tripMut(f.dataset.id,o=>{posten(o).push({text:t,geplant:gv===''?'':Number(gv)||0,ist:''})})}
  else if(f.dataset.form==='trip'){const k=f.dataset.k;tripMut(f.dataset.id,o=>{o[k]=(Array.isArray(o[k])?o[k]:[]).concat(k==='aufgaben'?{text:t,faellig:String(fd.get('f')||''),person:String(fd.get('p')||''),erledigt:false}:{text:t,person:String(fd.get('p')||''),erledigt:false})})}});
M.addEventListener('change',e=>{const i=e.target;if(i.dataset.m)saveWeek();
  if(i.dataset.tn!==undefined&&trip){const u=get('urlaub',trip);if(!u)return;const s=new Set(u.teilnehmer||[]);i.checked?s.add(i.dataset.tn):s.delete(i.dataset.tn);tripMut(trip,o=>{o.teilnehmer=pers().map(p=>p.k).filter(k=>s.has(k))})}
  if(i.dataset.tf==='von'||i.dataset.tf==='bis')render()});
M.addEventListener('input',e=>{const i=e.target;if(i.id==='ksuche'){q=i.value;render();return}
  if(trip&&(i.dataset.tf||i.dataset.bud)){const u=get('urlaub',trip);if(!u)return;const o=JSON.parse(JSON.stringify(u));
    if(i.dataset.tf)o[i.dataset.tf]=i.value;else{const[n,k]=i.dataset.bud.split(':'),P=posten(o);if(P[+n])P[+n][k]=k==='text'?i.value:(i.value===''?'':Number(i.value))}
    saveSoon('urlaub',o);if(i.dataset.tf!=='notizen'&&i.type!=='date')render()}});
function saveWeek(){const id=wkId(wk),old=get('essen',id),tage={};for(let i=0;i<7;i++){const gg=$('#m-g-'+i),zz=$('#m-z-'+i);if(!gg)return;const gv=gg.value.trim(),zv=zz.value.trim();if(gv||zv)tage[i]={gericht:gv,zutaten:zv}}
  if(old&&JSON.stringify(old.tage||{})===JSON.stringify(tage))return;put('essen',{id,woche:id,tage},true)}
function toShop(){saveWeek();const id=wkId(wk),doc=get('essen',id),tg=doc&&doc.tage||{};const have=new Set(S.einkauf.filter(x=>!x.erledigt).map(x=>String(x.text).toLowerCase()));
  const items=[];Object.values(tg).forEach(x=>String(x&&x.zutaten||'').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean).forEach(s=>{if(!have.has(s.toLowerCase())){have.add(s.toLowerCase());items.push(s)}}));
  items.forEach((s,i)=>put('einkauf',{text:s,erledigt:false,ts:Date.now()+i},true));shopMsg=items.length?`${items.length} Zutaten hinzugefügt`:'Nichts Neues hinzuzufügen';render();setTimeout(()=>{shopMsg='';if(tab==='essen')render()},3000)}
$('#fam').addEventListener('click',famForm);

/* ---------- Handy: Leiste unten, „Mehr“ und Plus-Knopf ---------- */
const BNAV=[['uebersicht','Heute'],['kalender','Kalender'],['essen','Essen'],['einkauf','Einkauf']];
const MEHR=[['urlaub','Urlaub'],['merkzettel','Erinnerungen & Notizen'],['kontakte','Kontakte']];
function bnav(){const more=MEHR.some(([k])=>k===tab);
  $('#bnav').innerHTML=BNAV.map(([k,l])=>`<a href="#${k}" class="${k===tab?'on':''}" ${k===tab?'aria-current="page"':''}><span>${l}</span></a>`).join('')+`<button type="button" data-pop="mehr" class="${more?'on':''}" aria-expanded="false"><span>${more?esc((MEHR.find(([k])=>k===tab)||[])[1]||'Mehr').split(' ')[0]:'Mehr'}</span></button>`}
function popOpen(kind){const p=$('#pop');
  p.innerHTML=kind==='neu'?`<b>Neu anlegen</b><button data-new="ev">Termin</button><button data-new="shop">Artikel auf den Einkaufszettel</button><button data-new="rem">Erinnerung</button><button data-new="note">Notiz</button><button data-new="uk">Unterkunft merken</button>`
    :`<b>Mehr</b>${MEHR.map(([k,l])=>`<a href="#${k}" class="${k===tab?'on':''}">${l}</a>`).join('')}<button data-new="fam">Familie & Sicherung</button>`;
  p.className='pop '+kind;p.hidden=false;$('#fab').setAttribute('aria-expanded',kind==='neu');const f=p.querySelector('a,button');f&&f.focus()}
function popClose(){const p=$('#pop');if(p.hidden)return;p.hidden=true;$('#fab').setAttribute('aria-expanded','false')}
$('#fab').addEventListener('click',e=>{e.stopPropagation();const p=$('#pop');if(!p.hidden&&p.classList.contains('neu'))popClose();else popOpen('neu')});
$('#bnav').addEventListener('click',e=>{const b=e.target.closest('[data-pop]');if(!b)return;e.stopPropagation();const p=$('#pop');if(!p.hidden&&p.classList.contains('mehr'))popClose();else popOpen('mehr')});
$('#pop').addEventListener('click',e=>{const b=e.target.closest('[data-new],a');if(!b)return;popClose();const n=b.dataset.new;
  if(n==='ev')evForm(null,tab==='kalender'?sel:today());else if(n==='rem')remForm();else if(n==='note')noteForm();else if(n==='fam')famForm();else if(n==='uk')ukForm(null);
  else if(n==='shop'){go('einkauf');setTimeout(()=>{const i=$('#neu-einkauf');i&&i.focus()},60)}});
document.addEventListener('click',e=>{if(!e.target.closest('#pop'))popClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')popClose()});
addEventListener('hashchange',popClose);

/* ---------- Start ---------- */
route();
// Ohne Anmeldung meldet store.js erst leere Listen und dann 'login', das leert loaded wieder.
createStore((c,list)=>{S[c]=list.map(x=>pend[c+'/'+x.id]?(get(c,x.id)||x):x);loaded.add(c);render();sharedCheck();hiCheck();pushSync()},(st,e)=>{
  state=st;if(st==='login'||st==='denied'){loaded.clear();hiDone=false;hiClose()}
  if(st==='ok')status(store?store.label:'Gespeichert');
  else if(st==='login')status('Bitte anmelden');
  else if(st==='denied')status('Kein Zugriff für dieses Konto');
  else status('Verbindung gestört – Änderungen evtl. nicht gespeichert');
  render();sharedCheck();hiCheck()}).then(s=>{store=s;if(state==='ok'||state==='lade')status(s.label);render();sharedCheck();hiCheck()});
