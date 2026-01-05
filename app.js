// Klauenpflege PWA V5 – mit Behandlungen, Klaue-gesund je Fuß, Berichte-Ablage & Rechnung
const STORE_KEY="kp_v3_store";

const BEFUNDE=[
  {key:"BF",name:"Ballenhornfäule"},{key:"RO",name:"Rollklaue"},{key:"SCH",name:"Scherenklaue"},{key:"UK",name:"ungleiche Klaue"},
  {key:"DD-M1",name:"Dermatitis Digitalis M1"},{key:"DD-M2",name:"Dermatitis Digitalis M2"},{key:"DD-M3",name:"Dermatitis Digitalis M3"},
  {key:"DD-M4",name:"Dermatitis Digitalis M4"},{key:"DD-M4.1",name:"Dermatitis Digitalis M4.1"},{key:"DD-M0",name:"Dermatitis Digitalis M0"},
  {key:"DS",name:"Doppelte Sohle"},{key:"DUN",name:"Dünne Sohle"},{key:"HK",name:"Hornkluft"},{key:"HS",name:"Hornspalt"},
  {key:"HSA",name:"Hornspalt axial"},{key:"KV",name:"Klauenrehe"},{key:"SBD",name:"Sohlenblutung flächenhaft"},{key:"SBU",name:"Sohlenblutung umschrieben"},
  {key:"SG",name:"Sohlengeschwür"},{key:"WLD",name:"Weiße-Linie-Defekt"},{key:"KF",name:"Klauenfäule"},{key:"UE",name:"Überwuchs"},
  {key:"K",name:"Klotz"},{key:"V",name:"Verband"},{key:"C",name:"Cast"},{key:"X",name:"Sonstiges"}
];

const TREATMENTS=[
  {key:"CUT",label:"Ausschneiden"},
  {key:"KLOTZ",label:"Klotz"},
  {key:"VERB",label:"Verband"},
  {key:"DVERB",label:"Druckverband"}
];

const $=id=>document.getElementById(id);
const screens={
  start:$("screenStart"),
  farm:$("screenFarm"),
  herd:$("screenHerd"),
  cows:$("screenCows"),
  entry:$("screenEntry"),
  reports:$("screenReports"),
  settings:$("screenSettings"),
  archive:$("screenArchive")
};
const hdrTitle=$("hdrTitle"), hdrSub=$("hdrSub");
const farmList=$("farmList"), farmSearch=$("farmSearch");
const herdChips=$("herdChips"), visitDate=$("visitDate"), trimmer=$("trimmer");
const cowList=$("cowList"), cowSearch=$("cowSearch"), todoBadge=$("todoBadge");
const fileCSV=$("fileCSV"), filePhoto=$("filePhoto");
const cowTitle=$("cowTitle"), cowMeta=$("cowMeta"), note=$("note");
const fromDate=$("fromDate"), toDate=$("toDate"), recText=$("recText");
const fabbar=$("fabbar");
const modal=$("modal"), modalTitle=$("modalTitle"), modalBody=$("modalBody"), modalFoot=$("modalFoot"), modalClose=$("modalClose");
const prevHooves=$("prevHooves"), treatSummary=$("treatSummary");
const reportList=$("reportList");
let donutChart=null, barChart=null;

let state={
  currentFarmId:null,currentHerd:null,visitDate:null,trimmer:"",
  currentCowId:null,currentHoof:"VL",currentPart:"ZK",
  selections:null,
  wholeFoot:{VL:false,VR:false,HL:false,HR:false},
  healthyByHoof:{VL:false,VR:false,HL:false,HR:false},
  treatments:null,
  lameness:""
};

function uuid(){ return crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now(); }
function todayISO(){ const d=new Date(); const z=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`; }
function defaultStore(){ return {farms:[],cows:[],entries:[],reports:[]}; }
function loadStore(){
  try{
    const raw=localStorage.getItem(STORE_KEY);
    if(!raw) return defaultStore();
    const base=defaultStore();
    const loaded=JSON.parse(raw);
    return Object.assign(base, loaded);
  }catch{return defaultStore();}
}
function saveStore(s){ localStorage.setItem(STORE_KEY, JSON.stringify(s)); }

function showScreen(key){
  Object.values(screens).forEach(el=>el.style.display="none");
  screens[key].style.display="block";
  fabbar.style.display=(key==="entry")?"block":"none";
  const t={
    start:["Klauenpflege","Betrieb → Herde → Kuh → Klaue → Befund"],
    farm:["Betrieb","Betrieb auswählen oder anlegen"],
    herd:["Herde","Gruppe wählen + Datum setzen"],
    cows:["Kuhliste","Kuh wählen (Suche, Import, Foto)"],
    entry:["Klauenpflege","Fuß wählen → IK/ZK/AK → Befunde + Behandlung"],
    reports:["Auswertungen","Befunde, Lahmheit, Behandlungen, Rechnung"],
    settings:["Einstellungen","Backup, Restore, Daten löschen"],
    archive:["Berichte Ablage","Fertige PDF-Berichte pro Betrieb"]
  }[key];
  if(t){ hdrTitle.textContent=t[0]; hdrSub.textContent=t[1]; }
}

function validateHolding6(v){ return /^\d{6}$/.test((v||"").trim()); }
function currentFarm(store){ return store.farms.find(f=>f.id===state.currentFarmId)||null; }
function currentCow(store){ return store.cows.find(c=>c.id===state.currentCowId)||null; }

function openModal(title, bodyHTML, buttons){
  modalTitle.textContent=title;
  modalBody.innerHTML=bodyHTML;
  modalFoot.innerHTML="";
  buttons.forEach(b=>{
    const el=document.createElement("div");
    el.className="btn small "+(b.primary?"primary":"");
    el.textContent=b.label;
    el.addEventListener("click", b.onClick);
    modalFoot.appendChild(el);
  });
  modal.style.display="flex";
}
function closeModal(){ modal.style.display="none"; }
modalClose.addEventListener("click", closeModal);
modal.addEventListener("click", e=>{ if(e.target===modal) closeModal(); });

function renderFarms(){
  const store=loadStore();
  const q=(farmSearch.value||"").toLowerCase().trim();
  const farms=store.farms
    .filter(f=>!q||(`${f.holding6} ${(f.name||"")} ${(f.invoiceName||"")}`).toLowerCase().includes(q))
    .sort((a,b)=>(a.holding6||"").localeCompare(b.holding6||""));
  farmList.innerHTML="";
  if(!farms.length){
    farmList.innerHTML='<div class="item"><div class="meta"><div class="name">Noch kein Betrieb</div><div class="sub">Tippe „+ Betrieb“</div></div></div>';
    return;
  }
  farms.forEach(f=>{
    const el=document.createElement("div"); el.className="item";
    el.innerHTML=`<div class="avatar">🏠</div>
      <div class="meta">
        <div class="top">
          <div class="name">${f.holding6}</div>
          <span class="badge">${(f.name||"").slice(0,22)}</span>
        </div>
        <div class="sub">Rechnung: ${(f.invoiceName||f.name||"–")} · ${f.invoiceEmail||"keine E‑Mail"}</div>
      </div>
      <div class="right">›</div>`;
    el.addEventListener("click", ()=>{ state.currentFarmId=f.id; saveSession(); renderHerd(); showScreen("herd"); });
    farmList.appendChild(el);
  });
}
function addFarm(){
  openModal("Betrieb hinzufügen", `
    <label>Betriebsnummer (6-stellig)</label>
    <input id="mHolding" inputmode="numeric" placeholder="z.B. 012345" maxlength="6"/>
    <label>Name (intern, optional)</label>
    <input id="mName" placeholder="Betriebsname/Ort"/>
    <label>Rechnungsadresse (Name + Adresse)</label>
    <textarea id="mInvoiceAddr" placeholder="z.B. Landwirt Mustermann&#10;Straße 1&#10;L-1234 Ort"></textarea>
    <label>E‑Mail für Bericht/Rechnung (optional)</label>
    <input id="mInvoiceMail" type="email" placeholder="name@betrieb.lu"/>
  `,[
    {label:"Abbrechen", onClick: closeModal},
    {label:"Speichern", primary:true, onClick: ()=>{
      const holding=($("mHolding").value||"").replace(/\D/g,"").slice(0,6);
      const name=($("mName").value||"").trim();
      const invoiceAddr=($("mInvoiceAddr").value||"").trim();
      const invoiceMail=($("mInvoiceMail").value||"").trim();
      if(!validateHolding6(holding)) return alert("Bitte 6-stellige Betriebsnummer eingeben.");
      const store=loadStore();
      if(store.farms.some(x=>x.holding6===holding)) return alert("Betrieb existiert bereits.");
      store.farms.push({
        id:uuid(),holding6:holding,name,
        invoiceName:(invoiceAddr.split("\n")[0]||"").trim()||name||holding,
        invoiceAddress:invoiceAddr,
        invoiceEmail:invoiceMail
      });
      saveStore(store); closeModal(); renderFarms();
    }}
  ]);
}

function renderHerd(){
  if(!state.visitDate) state.visitDate=todayISO();
  visitDate.value=state.visitDate;
  trimmer.value=state.trimmer||"";
  [...herdChips.querySelectorAll(".chip")].forEach(ch=>ch.classList.toggle("selected", ch.dataset.herd===state.currentHerd));
}
herdChips.addEventListener("click", e=>{
  const chip=e.target.closest(".chip");
  if(chip){ state.currentHerd=chip.dataset.herd; saveSession(); renderHerd(); }
});
visitDate.addEventListener("change", ()=>{ state.visitDate=visitDate.value; saveSession(); });
trimmer.addEventListener("input", ()=>{ state.trimmer=trimmer.value; saveSession(); });

function cowsForCurrent(store){
  return store.cows.filter(c=>c.farmId===state.currentFarmId && c.herd===state.currentHerd);
}
function cowHasEntryForDate(store,cowId,date){
  return store.entries.some(e=>e.cowId===cowId && e.farmId===state.currentFarmId && e.herd===state.currentHerd && e.date===date);
}
function renderCows(){
  const store=loadStore();
  const q=(cowSearch.value||"").toLowerCase().trim();
  const cows=cowsForCurrent(store)
    .filter(c=>!q||(`${c.number||""} ${c.name||""} ${c.tag||""}`).toLowerCase().includes(q))
    .sort((a,b)=>(Number(b.number||0)-Number(a.number||0)) || (a.name||"").localeCompare(b.name||""));
  todoBadge.textContent=`${cows.filter(c=>!cowHasEntryForDate(store,c.id,state.visitDate)).length} offen`;
  cowList.innerHTML="";
  if(!cows.length){
    cowList.innerHTML='<div class="item"><div class="meta"><div class="name">Noch keine Kühe</div><div class="sub">+ Kuh oder Import CSV</div></div></div>';
    return;
  }
  cows.forEach(c=>{
    const done=cowHasEntryForDate(store,c.id,state.visitDate);
    const el=document.createElement("div"); el.className="item";
    el.innerHTML=`<div class="avatar">${((c.number||c.name||"??")+"").slice(0,2).toUpperCase()}</div>
      <div class="meta">
        <div class="top">
          <div class="name">${(c.number||"—")} ${(c.name||"")}</div>
          <span class="badge">${c.tag||""}</span>
        </div>
        <div class="sub">${c.herd||""}</div>
      </div>
      <div class="right"><span class="badge ${done?"good":"todo"}">${done?"erfasst":"offen"}</span>›</div>`;
    el.addEventListener("click", ()=>openEntryForCow(c.id));
    cowList.appendChild(el);
  });
}
function addCow(){
  openModal("Kuh hinzufügen", `
    <label>Stallnummer</label>
    <input id="mCowNum" inputmode="numeric" placeholder="z.B. 150"/>
    <label>Name (optional)</label>
    <input id="mCowName" placeholder="z.B. LEMA"/>
    <label>Ohrmarke (optional)</label>
    <input id="mCowTag" placeholder="z.B. LU 123.456.789"/>
  `,[
    {label:"Abbrechen", onClick: closeModal},
    {label:"Speichern", primary:true, onClick: ()=>{
      const number=($("mCowNum").value||"").trim();
      const name=($("mCowName").value||"").trim();
      const tag=($("mCowTag").value||"").trim();
      if(!number && !name && !tag) return alert("Bitte mindestens Stallnummer oder Name eingeben.");
      const store=loadStore();
      store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number,name,tag});
      saveStore(store); closeModal(); renderCows();
    }}
  ]);
}
function parseCSV(text){
  const lines=text.split(/\r?\n/).filter(l=>l.trim().length);
  if(!lines.length) return [];
  const delim=lines[0].includes(";")?";":",";
  const hdr=lines[0].split(delim).map(s=>s.trim().toLowerCase());
  const idx=n=>hdr.indexOf(n);
  const iNum=idx("tiernummer")>=0?idx("tiernummer"):idx("nummer");
  const iName=idx("name");
  const iTag=idx("ohrmarke")>=0?idx("ohrmarke"):idx("tag");
  const rows=[];
  for(let i=1;i<lines.length;i++){
    const cols=lines[i].split(delim).map(s=>s.trim());
    const number=iNum>=0?(cols[iNum]||""):"";
    const name=iName>=0?(cols[iName]||""):"";
    const tag=iTag>=0?(cols[iTag]||""):"";
    if(!number && !name && !tag) continue;
    rows.push({number,name,tag});
  }
  return rows;
}
function importCSV(file){
  const r=new FileReader();
  r.onload=()=>{
    const rows=parseCSV(String(r.result||""));
    if(!rows.length) return alert("CSV leer oder Format unbekannt.");
    const store=loadStore();
    rows.forEach(x=>store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number:x.number,name:x.name,tag:x.tag}));
    saveStore(store); alert(`Import fertig: ${rows.length} Kühe hinzugefügt.`); renderCows();
  };
  r.readAsText(file,"utf-8");
}

async function ocrFromImage(file){
  const url=URL.createObjectURL(file);
  try{
    const {data}=await Tesseract.recognize(url,"eng",{tessedit_char_whitelist:"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.- "});
    const text=(data.text||"").replace(/\s+/g," ").trim();
    const m=text.match(/(\d[\d\.\-\s]{5,}\d)/);
    return (m?m[1].replace(/\s+/g,""):text);
  }finally{ URL.revokeObjectURL(url); }
}
function escapeHtml(s){ return String(s).replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(s){ return escapeHtml(s).replace(/"/g,"&quot;"); }
filePhoto.addEventListener("change", async ()=>{
  const file=filePhoto.files?.[0]; if(!file) return;
  try{
    openModal("Ohrmarke erkennen (Beta)", '<div class="hint">Foto wird ausgewertet… (erstes Mal kann länger dauern)</div>', [{label:"Abbrechen", onClick: closeModal}]);
    const result=await ocrFromImage(file);
    closeModal();
    if(!result) return alert("Keine Nummer erkannt.");
    cowSearch.value=result; renderCows();
    openModal("Nummer erkannt", `<div class="hint">Erkannt: <b>${escapeHtml(result)}</b></div><div class="hint" style="margin-top:8px">Kuh mit dieser Ohrmarke anlegen?</div>`, [
      {label:"Nein", onClick: closeModal},
      {label:"Ja", primary:true, onClick: ()=>{
        closeModal();
        openModal("Kuh hinzufügen", `
          <label>Stallnummer (optional)</label>
          <input id="mCowNum" inputmode="numeric" placeholder="optional"/>
          <label>Name (optional)</label>
          <input id="mCowName" placeholder="optional"/>
          <label>Ohrmarke</label>
          <input id="mCowTag" value="${escapeAttr(result)}"/>
        `,[
          {label:"Abbrechen", onClick: closeModal},
          {label:"Speichern", primary:true, onClick: ()=>{
            const number=($("mCowNum").value||"").trim();
            const name=($("mCowName").value||"").trim();
            const tag=($("mCowTag").value||"").trim();
            const store=loadStore();
            store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number,name,tag});
            saveStore(store); closeModal(); renderCows();
          }}
        ]);
      }}
    ]);
  }catch(err){
    closeModal(); alert("OCR hat nicht geklappt. Tipp: näher ran, gutes Licht.");
    console.warn(err);
  }finally{ filePhoto.value=""; }
});

function blankSelections(){
  const mk=()=>({IK:new Set(),ZK:new Set(),AK:new Set(),GF:new Set()});
  return {VL:mk(),VR:mk(),HL:mk(),HR:mk()};
}
function blankTreatments(){
  return {VL:new Set(),VR:new Set(),HL:new Set(),HR:new Set()};
}
function hoofFindingsCount(hoof){
  let n=0;
  for(const part of ["IK","ZK","AK","GF"]){
    n+=state.selections[hoof][part].size;
  }
  return n;
}
function setHealthyUI(){
  const btn=$("btnHealthy");
  const hoof=state.currentHoof;
  const any=hoofFindingsCount(hoof)>0;
  if(any){
    state.healthyByHoof[hoof]=false;
    btn.classList.remove("primary");
    btn.classList.add("disabled");
  }else{
    btn.classList.remove("disabled");
    btn.classList.toggle("primary", !!state.healthyByHoof[hoof]);
  }
}
function renderHoofNav(){
  document.querySelectorAll("#hoofNav .tab").forEach(t=>t.classList.toggle("selected", t.dataset.hoof===state.currentHoof));
}
function renderPartSelectionHighlight(){
  const wf=!!state.wholeFoot[state.currentHoof];
  ["IK","ZK","AK"].forEach(p=>{
    $("chip"+p).classList.toggle("selected", (!wf && state.currentPart===p));
  });
}
function setWholeFootUI(){
  const wf=!!state.wholeFoot[state.currentHoof];
  ["IK","ZK","AK"].forEach(p=>$("chip"+p).classList.toggle("disabled", wf));
  ["partIK","partZK","partAK"].forEach(id=>{
    const el=$(id);
    if(el) el.style.opacity = wf ? 0.35 : 1;
  });
  $("btnWholeFoot").classList.toggle("primary", wf);
  if(wf){ state.currentPart="GF"; } else { if(state.currentPart==="GF") state.currentPart="ZK"; }
  renderPartSelectionHighlight();
}
function setPart(part){
  const wf=!!state.wholeFoot[state.currentHoof];
  if(wf) return;
  state.currentPart=part;
  renderPartSelectionHighlight();
}
function countsForFarmHerd(store){
  const counts={};
  store.entries
    .filter(e=>e.farmId===state.currentFarmId && e.herd===state.currentHerd)
    .forEach(e=>{
      for(const hoof of ["VL","VR","HL","HR"]){
        for(const part of ["IK","ZK","AK","GF"]){
          (e.data?.[hoof]?.[part]||[]).forEach(k=>{ counts[k]=(counts[k]||0)+1; });
        }
      }
    });
  return counts;
}
function openFindPicker(){
  const store=loadStore();
  const freq=countsForFarmHerd(store);
  const wf=!!state.wholeFoot[state.currentHoof];
  const targetPart = wf ? "GF" : state.currentPart;
  const set=state.selections[state.currentHoof][targetPart];

  const qInputId="mFindQ";
  const containerId="mFindList";
  const renderList=(q)=>{
    const ql=(q||"").toLowerCase().trim();
    const list=[...BEFUNDE]
      .filter(b=>!ql||(`${b.name} ${b.key}`).toLowerCase().includes(ql))
      .sort((a,b)=>(freq[b.key]||0)-(freq[a.key]||0) || a.name.localeCompare(b.name));
    const div=$(containerId);
    div.innerHTML="";
    list.forEach(b=>{
      const selected=set.has(b.key);
      const el=document.createElement("div");
      el.className="kachel "+(selected?"selected":"");
      el.innerHTML=`
        <div class="img"><img src="findings/${b.key}.png" alt="${b.key}"></div>
        <div class="txt">
          <div class="t">${b.name} (${b.key})</div>
          <div class="s">${state.currentHoof} • ${wf?"ganzer Fuß":targetPart} • Häufigkeit: ${freq[b.key]||0}</div>
        </div>
        <div class="check">${selected?"✓":""}</div>
      `;
      el.addEventListener("click", ()=>{
        if(set.has(b.key)) set.delete(b.key); else set.add(b.key);
        setHealthyUI();
        renderList($(qInputId).value);
      });
      div.appendChild(el);
    });
  };

  openModal("Befunde wählen", `
    <label>Suche</label>
    <input id="${qInputId}" placeholder="Befund suchen…" />
    <div class="hint" style="margin-top:8px">Sortiert nach Häufigkeit im aktuellen Betrieb/Herde.</div>
    <div style="height:10px"></div>
    <div id="${containerId}" class="kachelgrid"></div>
  `,[
    {label:"Fertig", primary:true, onClick: ()=>{ closeModal(); }}
  ]);
  $(qInputId).addEventListener("input", ()=>renderList($(qInputId).value));
  renderList("");
}
function renderTreatSummary(){
  const hoof=state.currentHoof;
  const set=state.treatments[hoof];
  if(!set || !set.size){ treatSummary.textContent=""; return; }
  const labels=TREATMENTS.filter(t=>set.has(t.key)).map(t=>t.label);
  treatSummary.textContent="Behandlung aktueller Fuß: "+labels.join(", ");
}
function openTreatPicker(){
  const hoof=state.currentHoof;
  const set=state.treatments[hoof];
  const containerId="mTreatList";
  openModal("Behandlung wählen", `
    <div id="${containerId}" class="kachelgrid"></div>
  `,[
    {label:"Fertig", primary:true, onClick: ()=>{ closeModal(); renderTreatSummary(); }}
  ]);
  const div=$(containerId);
  TREATMENTS.forEach(t=>{
    const selected=set.has(t.key);
    const el=document.createElement("div");
    el.className="kachel "+(selected?"selected":"");
    el.innerHTML=`
      <div class="img">${t.label[0]}</div>
      <div class="txt">
        <div class="t">${t.label}</div>
        <div class="s">${hoof}</div>
      </div>
      <div class="check">${selected?"✓":""}</div>
    `;
    el.addEventListener("click", ()=>{
      if(set.has(t.key)) set.delete(t.key); else set.add(t.key);
      el.classList.toggle("selected", set.has(t.key));
      el.querySelector(".check").textContent=set.has(t.key)?"✓":"";
    });
    div.appendChild(el);
  });
}

$("btnHealthy").addEventListener("click", ()=>{
  const hoof=state.currentHoof;
  if(hoofFindingsCount(hoof)>0){
    alert("Gesund nur möglich, wenn für diesen Fuß keine Befunde gesetzt sind.");
    return;
  }
  state.healthyByHoof[hoof]=!state.healthyByHoof[hoof];
  setHealthyUI();
});

$("hoofNav").addEventListener("click", e=>{
  const tab=e.target.closest(".tab"); if(!tab) return;
  state.currentHoof=tab.dataset.hoof;
  renderHoofNav();
  setWholeFootUI();
  setHealthyUI();
  renderTreatSummary();
});
$("chipIK").addEventListener("click", ()=>setPart("IK"));
$("chipZK").addEventListener("click", ()=>setPart("ZK"));
$("chipAK").addEventListener("click", ()=>setPart("AK"));
document.addEventListener("click", e=>{
  const p=e.target;
  if(p.id==="partIK"){ setPart("IK"); openFindPicker(); }
  if(p.id==="partZK"){ setPart("ZK"); openFindPicker(); }
  if(p.id==="partAK"){ setPart("AK"); openFindPicker(); }
});
$("btnPickTreat").addEventListener("click", openTreatPicker);
$("btnWholeFoot").addEventListener("click", ()=>{
  const hoof=state.currentHoof;
  const turningOn=!state.wholeFoot[hoof];
  state.wholeFoot[hoof]=turningOn;
  if(turningOn){
    const gf=state.selections[hoof].GF;
    ["IK","ZK","AK"].forEach(p=>{ state.selections[hoof][p].forEach(k=>gf.add(k)); state.selections[hoof][p].clear(); });
    state.currentPart="GF";
  }else{
    if(state.currentPart==="GF") state.currentPart="ZK";
  }
  setWholeFootUI();
  setHealthyUI();
});

$("lamYes").addEventListener("click", ()=>{ state.lameness="Ja"; $("lamYes").classList.add("primary"); $("lamNo").classList.remove("primary"); });
$("lamNo").addEventListener("click", ()=>{ state.lameness="Nein"; $("lamNo").classList.add("primary"); $("lamYes").classList.remove("primary"); });

function serializeSelections(sel){
  const out={};
  for(const hoof of ["VL","VR","HL","HR"]){
    out[hoof]={};
    for(const part of ["IK","ZK","AK","GF"]){
      out[hoof][part]=Array.from(sel[hoof][part]);
    }
  }
  return out;
}
function serializeTreatments(t){
  const out={};
  for(const hoof of ["VL","VR","HL","HR"]){
    out[hoof]=Array.from(t[hoof]);
  }
  return out;
}
function cowsSortedIds(store){
  return cowsForCurrent(store)
    .sort((a,b)=>(Number(b.number||0)-Number(a.number||0)) || (a.name||"").localeCompare(b.name||""))
    .map(c=>c.id);
}
function nextCowId(store,cowId){ const ids=cowsSortedIds(store); const i=ids.indexOf(cowId); return i>=0?(ids[i+1]||null):null; }
function prevCowId(store,cowId){ const ids=cowsSortedIds(store); const i=ids.indexOf(cowId); return i>=0?(ids[i-1]||null):null; }

function lastEntryForCowBefore(store,cowId,dateStr){
  const date=new Date(dateStr);
  const list=store.entries.filter(e=>e.cowId===cowId && e.farmId===state.currentFarmId && e.herd===state.currentHerd && new Date(e.date)<date);
  if(!list.length) return null;
  return list.sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
}
function flattenFindingsPerHoof(entry,hoof){
  const set=new Set();
  for(const part of ["IK","ZK","AK","GF"]){
    (entry.data?.[hoof]?.[part]||[]).forEach(k=>set.add(k));
  }
  return Array.from(set);
}
function renderPrevHoovesForEntry(entry){
  prevHooves.innerHTML="";
  const hooves=["VL","VR","HL","HR"];
  hooves.forEach(h=>{
    const f=entry?flattenFindingsPerHoof(entry,h):[];
    const box=document.createElement("div");
    box.className="minibox "+(entry?(f.length?"bad":"good"):"");
    box.innerHTML=`<span class="mhoof">${h}</span><span>${entry?(f.length?("Befunde: "+f.join(", ")): "ohne Befund"):"kein früherer Termin"}</span>`;
    prevHooves.appendChild(box);
  });
}
function openEntryForCow(cowId){
  state.currentCowId=cowId;
  state.currentHoof="VL";
  state.currentPart="ZK";
  state.selections=blankSelections();
  state.wholeFoot={VL:false,VR:false,HL:false,HR:false};
  state.healthyByHoof={VL:false,VR:false,HL:false,HR:false};
  state.treatments=blankTreatments();
  state.lameness="";
  note.value="";
  const store=loadStore();
  const cow=store.cows.find(c=>c.id===cowId);
  if(!cow) return alert("Kuh nicht gefunden.");
  cowTitle.textContent=`${cow.number||"—"} ${cow.name||""}`.trim();
  cowMeta.textContent=cow.tag||"—";
  const last=lastEntryForCowBefore(store,cowId,state.visitDate||todayISO());
  renderPrevHoovesForEntry(last);
  renderHoofNav(); renderPartSelectionHighlight(); setWholeFootUI(); setHealthyUI(); renderTreatSummary();
  showScreen("entry");
}

function saveEntry(goList=false, goPrev=false){
  const store=loadStore(); const farm=currentFarm(store); const cow=currentCow(store);
  if(!farm||!cow) return alert("Betrieb/Kuh fehlt.");
  if(!state.visitDate) return alert("Datum fehlt.");

  const entry={
    id:uuid(), createdAt:new Date().toISOString(),
    farmId:farm.id, holding6:farm.holding6, farmName:farm.name||"",
    herd:state.currentHerd, date:state.visitDate, trimmer:state.trimmer||"",
    cowId:cow.id, cowNumber:cow.number||"", cowName:cow.name||"", tag:cow.tag||"",
    lameness:state.lameness||"",
    healthyByHoof:state.healthyByHoof,
    wholeFoot:state.wholeFoot,
    data:serializeSelections(state.selections),
    treatments:serializeTreatments(state.treatments),
    note:note.value||""
  };
  store.entries=store.entries.filter(e=>!(e.cowId===cow.id && e.farmId===farm.id && e.herd===state.currentHerd && e.date===state.visitDate));
  store.entries.push(entry); saveStore(store);

  if(goPrev){
    const prev=prevCowId(store,cow.id);
    if(prev) return openEntryForCow(prev);
    alert("Keine vorherige Kuh."); return;
  }
  if(goList){
    renderCows(); showScreen("cows"); return;
  }
  alert("Eintrag gespeichert.");
}

function withinRange(dateStr, from, to){
  if(!from && !to) return true;
  const d=new Date(dateStr), f=from?new Date(from):new Date("2000-01-01"), t=to?new Date(to):new Date("2099-12-31");
  return d>=f && d<=t;
}
function entriesForCurrentFarm(store){
  return store.entries.filter(e=>e.farmId===state.currentFarmId && e.herd===state.currentHerd);
}
function flattenFindings(entry){
  const keys=[];
  for(const hoof of ["VL","VR","HL","HR"]){
    for(const part of ["IK","ZK","AK","GF"]){
      (entry.data?.[hoof]?.[part]||[]).forEach(k=>keys.push(k));
    }
  }
  return keys;
}
function recommend(entries){
  if(!entries.length) return "Noch keine Daten für diesen Betrieb/Herde.";
  const counts={}; let total=0;
  entries.forEach(e=>{ flattenFindings(e).forEach(k=>{ counts[k]=(counts[k]||0)+1; total++; }); });
  const lameCows=new Set(entries.filter(e=>e.lameness==="Ja").map(e=>e.cowId)).size;
  const mort=(counts["DD-M2"]||0)+(counts["DD-M1"]||0)+(counts["DD-M3"]||0)+(counts["DD-M4"]||0);
  const lines=[];
  if(total && mort/total>=0.20) lines.push("• Mortellaro/DD häufig → Hygiene, trockene Laufgänge, ggf. Fußbad.");
  if((counts["SG"]||0)>=5) lines.push("• Sohlengeschwür auffällig → Liegekomfort/Bettung prüfen, Rutschigkeit reduzieren.");
  if((counts["WLD"]||0)>=5) lines.push("• Weiße-Linie-Defekte → Laufflächen/Drehpunkte prüfen.");
  if((counts["KF"]||0)>=3) lines.push("• Klauenfäule → Nässe/Hygiene prüfen, Behandlung nach Befund.");
  if((counts["UE"]||0)>=8) lines.push("• Überwuchs häufig → Pflegeintervall & Abrieb prüfen.");
  if(lameCows/Math.max(new Set(entries.map(e=>e.cowId)).size||1,1)>=0.10) lines.push("• Lahmheitsquote hoch → schmerzhafte Läsionen priorisieren + Stallmanagement anpassen.");
  if(!lines.length) lines.push("Keine Auffälligkeiten nach Regeln erkannt.");
  return lines.join("\n");
}
function buildCharts(){
  const store=loadStore();
  const all=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const totalEntries=all.length;
  const entriesWithFind=all.filter(e=>flattenFindings(e).length>0).length;
  const healthyEntries=totalEntries-entriesWithFind;
  if(donutChart) donutChart.destroy();
  const ctx1=$("chartDonut").getContext("2d");
  donutChart=new Chart(ctx1,{
    type:"doughnut",
    data:{labels:["Einträge mit Befund","ohne Befund"],datasets:[{data:[entriesWithFind,healthyEntries]}]},
    options:{plugins:{legend:{position:"bottom"}},cutout:"70%"}
  });

  const counts={}; all.forEach(e=>flattenFindings(e).forEach(k=>{ counts[k]=(counts[k]||0)+1; }));
  const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const totalCows=new Set(all.map(e=>e.cowId)).size;
  const lameCows=new Set(all.filter(e=>e.lameness==="Ja").map(e=>e.cowId)).size;
  const labels=top.map(([k])=>k);
  const data=top.map(([,v])=>v);
  labels.push("Lahmende Kühe"); data.push(lameCows);
  labels.push("Kühe gesamt"); data.push(totalCows);
  if(barChart) barChart.destroy();
  const ctx2=$("chartBar").getContext("2d");
  barChart=new Chart(ctx2,{
    type:"bar",
    data:{labels,datasets:[{data}]},
    options:{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}
  });

  recText.textContent=recommend(all);
}
async function exportPDF(){
  const store=loadStore(); const farm=currentFarm(store); if(!farm) return alert("Betrieb fehlt.");
  const entries=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:"pt",format:"a4"});
  const m=40; let y=50;
  doc.setFont("helvetica","bold"); doc.setFontSize(18);
  doc.text("Betriebsbericht – Klauenbefunde", m, y); y+=24;
  doc.setFont("helvetica","normal"); doc.setFontSize(12);
  doc.text(`Betriebsnummer: ${farm.holding6}`, m, y); y+=16;
  if(farm.name){ doc.text(`Betrieb: ${farm.name}`, m, y); y+=16; }
  if(farm.invoiceName){ doc.text(`Rechnung an: ${farm.invoiceName}`, m, y); y+=16; }
  doc.text(`Herde: ${state.currentHerd||"—"}`, m, y); y+=16;
  doc.text(`Zeitraum: ${fromDate.value||"—"} bis ${toDate.value||"—"}`, m, y); y+=16;
  doc.text(`Tiere dokumentiert: ${entries.length}`, m, y); y+=22;
  doc.setFont("helvetica","bold"); doc.text("Handlungsempfehlung", m, y); y+=14;
  doc.setFont("helvetica","normal");
  const rec=doc.splitTextToSize(recommend(entries), 520);
  doc.text(rec, m, y); y+=rec.length*14+14;

  let frontPairs=0, hindPairs=0;
  const treatCounts={};
  entries.forEach(e=>{
    ["VL","VR","HL","HR"].forEach(h=>{
      const t=(e.treatments?.[h]||[]);
      t.forEach(k=>{ treatCounts[k]=(treatCounts[k]||0)+1; });
      if(t.includes("CUT")){
        if(h==="VL"||h==="VR") frontPairs++;
        else hindPairs++;
      }
    });
  });
  doc.setFont("helvetica","bold"); doc.text("Behandlungen (Gesamt)", m, y); y+=14;
  doc.setFont("helvetica","normal");
  doc.text(`Vorderklauen (Paare) geschnitten: ${frontPairs}`, m, y); y+=14;
  doc.text(`Hinterklauen (Paare) geschnitten: ${hindPairs}`, m, y); y+=16;
  Object.entries(treatCounts).forEach(([k,v])=>{
    const t=TREATMENTS.find(t=>t.key===k);
    doc.text(`${t?t.label:k}: ${v}x`, m, y); y+=14;
  });
  y+=8;
  doc.setFont("helvetica","bold"); doc.text("Letzte Einträge (pro Kuh)", m, y); y+=14;
  doc.setFont("helvetica","normal");
  entries.slice(-40).forEach(e=>{
    if(y>760){ doc.addPage(); y=50; }
    const head=`${e.date}  ${e.cowNumber||""} ${e.cowName||""}  Ohrm.: ${e.tag||"—"}  Lahm: ${e.lameness||"—"}`;
    doc.text(head, m, y); y+=14;
    const parts=[];
    ["VL","VR","HL","HR"].forEach(h=>{
      const f=flattenFindingsPerHoof(e,h);
      if(f.length) parts.push(`${h}: ${f.join(",")}`);
    });
    const txt=parts.length?`Befunde: ${parts.join(" | ")}`:"Befunde: —";
    const lines=doc.splitTextToSize(txt, 520);
    doc.text(lines, m+12, y); y+=lines.length*14+6;
  });

  doc.save(`Betriebsbericht_${farm.holding6}_${state.currentHerd||""}.pdf`);

  const rep={
    id:uuid(),
    farmId:farm.id,
    holding6:farm.holding6,
    farmName:farm.name||"",
    herd:state.currentHerd||"",
    from:fromDate.value||"",
    to:toDate.value||"",
    createdAt:new Date().toISOString()
  };
  store.reports=store.reports||[];
  store.reports.push(rep);
  saveStore(store);
}
function exportCSV(){
  const store=loadStore(); const farm=currentFarm(store); if(!farm) return alert("Betrieb fehlt.");
  const entries=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const header=["Datum","Betriebsnr","Betrieb","Herde","Kuhnr","Name","Ohrmarke","Lahmheit","GesundFuesse","VL","VR","HL","HR","Behandlungen","Notiz","Klauenpfleger"];
  const lines=[header.join(";")];
  const fmt=(e,hoof)=>["GF","IK","ZK","AK"].map(p=>`${p}:${(e.data?.[hoof]?.[p]||[]).join(",")}`).join(" | ");
  entries.forEach(e=>{
    const healthyFeet=["VL","VR","HL","HR"].filter(h=>e.healthyByHoof?.[h]).join(",");
    const treats=[];
    ["VL","VR","HL","HR"].forEach(h=>{
      (e.treatments?.[h]||[]).forEach(k=>{
        const t=TREATMENTS.find(t=>t.key===k);
        treats.push(`${h}:${t?t.label:k}`);
      });
    });
    const row=[
      e.date,farm.holding6,farm.name||"",e.herd||"",
      e.cowNumber||"",e.cowName||"",e.tag||"",
      e.lameness||"",healthyFeet,
      fmt(e,"VL"),fmt(e,"VR"),fmt(e,"HL"),fmt(e,"HR"),
      treats.join(" / "),
      (e.note||"").replace(/\n/g," "),
      e.trimmer||""
    ].map(v=>String(v??"").replace(/;/g,","));
    lines.push(row.join(";"));
  });
  const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`Klauenpflege_${farm.holding6}_${state.currentHerd||""}.csv`; a.click(); URL.revokeObjectURL(url);
}

async function exportInvoicePDF(){
  const store=loadStore(); const farm=currentFarm(store); if(!farm) return alert("Betrieb fehlt.");
  const entries=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  if(!entries.length) return alert("Keine Einträge im Zeitraum.");
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:"pt",format:"a4"});
  const m=40; let y=50;
  doc.setFont("helvetica","bold"); doc.setFontSize(18);
  doc.text("Rechnung (Entwurf) – Klauenpflege", m, y); y+=26;
  doc.setFont("helvetica","normal"); doc.setFontSize(12);
  if(farm.invoiceAddress){
    const addr=doc.splitTextToSize(farm.invoiceAddress, 260);
    doc.text(addr, m, y); y+=addr.length*14+6;
  }else{
    doc.text(farm.invoiceName || farm.name || farm.holding6, m, y); y+=16;
  }
  doc.text(`Betriebsnummer: ${farm.holding6}`, m, y); y+=16;
  doc.text(`Herde: ${state.currentHerd||"—"}`, m, y); y+=16;
  doc.text(`Leistungszeitraum: ${fromDate.value||"—"} bis ${toDate.value||"—"}`, m, y); y+=24;

  let frontPairs=0, hindPairs=0;
  const treatCounts={};
  entries.forEach(e=>{
    ["VL","VR","HL","HR"].forEach(h=>{
      const t=(e.treatments?.[h]||[]);
      t.forEach(k=>{ treatCounts[k]=(treatCounts[k]||0)+1; });
      if(t.includes("CUT")){
        if(h==="VL"||h==="VR") frontPairs++;
        else hindPairs++;
      }
    });
  });

  doc.setFont("helvetica","bold"); doc.text("Leistungsübersicht (Mengen)", m, y); y+=18;
  doc.setFont("helvetica","normal");
  const pos=[];
  pos.push({txt:"Vorderklauen Ausschneiden (Paar)", qty:frontPairs});
  pos.push({txt:"Hinterklauen Ausschneiden (Paar)", qty:hindPairs});
  Object.entries(treatCounts).forEach(([k,v])=>{
    if(k==="CUT") return;
    const t=TREATMENTS.find(t=>t.key===k);
    pos.push({txt:`${t?t.label:k} (pro Fuß)`, qty:v});
  });
  doc.text("Pos.  Leistung                                      Menge", m, y); y+=16;
  pos.forEach((p,i)=>{
    if(y>760){ doc.addPage(); y=50; }
    doc.text(`${i+1}. ${p.txt}`, m, y);
    doc.text(String(p.qty), m+400, y);
    y+=16;
  });
  y+=20;
  doc.setFont("helvetica","italic");
  doc.text("Hinweis: Preise bitte manuell ergänzen. Diese PDF dient als Grundlage für die Verrechnung.", m, y);

  doc.save(`Rechnung_${farm.holding6}_${state.currentHerd||""}.pdf`);
}

function renderReportsArchive(){
  const store=loadStore();
  const list=(store.reports||[]).slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  reportList.innerHTML="";
  if(!list.length){
    reportList.innerHTML='<div class="item"><div class="meta"><div class="name">Noch keine Berichte gespeichert</div><div class="sub">Erstelle zuerst einen PDF‑Bericht unter „Auswertungen“.</div></div></div>';
    return;
  }
  list.forEach(r=>{
    const el=document.createElement("div"); el.className="item";
    const range=r.from && r.to ? (r.from===r.to? r.from : `${r.from} bis ${r.to}`) : "Datum unbekannt";
    const created=(r.createdAt||"").slice(0,10);
    const title=`${r.holding6} – ${(r.farmName||"Betrieb")} – ${range}`;
    el.innerHTML=`<div class="avatar">🗂️</div>
      <div class="meta">
        <div class="name">${title}</div>
        <div class="sub">${r.herd||"Herde"} · erstellt am ${created}</div>
      </div>`;
    reportList.appendChild(el);
  });
}

$("btnBackup").addEventListener("click", ()=>{
  const store=loadStore(); const blob=new Blob([JSON.stringify(store,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`Klauenpflege_Backup_${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
});
$("btnRestore").addEventListener("click", ()=>$("fileJSON").click());
$("fileJSON").addEventListener("change", ()=>{
  const file=$("fileJSON").files?.[0]; if(!file) return;
  const r=new FileReader();
  r.onload=()=>{
    try{
      const data=JSON.parse(String(r.result||""));
      saveStore(data); alert("Restore fertig."); init();
    }catch{ alert("Ungültige JSON."); }
  };
  r.readAsText(file,"utf-8"); $("fileJSON").value="";
});
$("btnWipe").addEventListener("click", ()=>{
  if(confirm("Wirklich ALLE Daten löschen?")){
    localStorage.removeItem(STORE_KEY);
    localStorage.removeItem("kp_v3_session");
    alert("Gelöscht.");
    init();
  }
});

$("goDoc").addEventListener("click", ()=>{ showScreen("farm"); renderFarms(); });
$("goReports").addEventListener("click", ()=>{ showScreen("reports"); buildCharts(); });
$("goArchive").addEventListener("click", ()=>{ showScreen("archive"); renderReportsArchive(); });
$("goSettings").addEventListener("click", ()=>{ showScreen("settings"); });

$("btnHome").addEventListener("click", ()=>showScreen("start"));
$("btnMenu").addEventListener("click", ()=>showScreen("start"));

$("btnAddFarm").addEventListener("click", addFarm);
farmSearch.addEventListener("input", renderFarms);

$("btnToCows").addEventListener("click", ()=>{
  if(!state.currentFarmId) return alert("Bitte Betrieb auswählen.");
  if(!state.currentHerd) return alert("Bitte Herde auswählen.");
  if(!visitDate.value) return alert("Bitte Datum wählen.");
  state.visitDate=visitDate.value; state.trimmer=trimmer.value||""; saveSession();
  showScreen("cows"); renderCows();
});

$("btnAddCow").addEventListener("click", ()=>{ if(!state.currentHerd) return alert("Bitte zuerst Herde wählen."); addCow(); });
$("btnImportCSV").addEventListener("click", ()=>fileCSV.click());
fileCSV.addEventListener("change", ()=>{ const f=fileCSV.files?.[0]; if(f) importCSV(f); fileCSV.value=""; });
$("btnScanTag").addEventListener("click", ()=>filePhoto.click());
cowSearch.addEventListener("input", renderCows);

$("btnSave").addEventListener("click", ()=>saveEntry(false,false));
$("btnSaveList").addEventListener("click", ()=>saveEntry(true,false));
$("btnBackCow").addEventListener("click", ()=>saveEntry(false,true));

$("backFarm").addEventListener("click", ()=>showScreen("start"));
$("backHerd").addEventListener("click", ()=>showScreen("farm"));
$("backCows").addEventListener("click", ()=>showScreen("herd"));
$("backEntry").addEventListener("click", ()=>{ renderCows(); showScreen("cows"); });
$("backReports").addEventListener("click", ()=>showScreen("start"));
$("backSettings").addEventListener("click", ()=>showScreen("start"));
$("backArchive").addEventListener("click", ()=>showScreen("start"));

fromDate.addEventListener("change", buildCharts);
toDate.addEventListener("change", buildCharts);
$("btnExportPDF").addEventListener("click", exportPDF);
$("btnExportCSV").addEventListener("click", exportCSV);
$("btnInvoicePDF").addEventListener("click", exportInvoicePDF);

function loadSession(){
  try{
    const raw=localStorage.getItem("kp_v3_session");
    if(raw) Object.assign(state, JSON.parse(raw));
  }catch{}
}
function saveSession(){
  localStorage.setItem("kp_v3_session", JSON.stringify({
    currentFarmId:state.currentFarmId,
    currentHerd:state.currentHerd,
    visitDate:state.visitDate,
    trimmer:state.trimmer
  }));
}

function init(){
  loadSession();
  if(!state.visitDate) state.visitDate=todayISO();
  visitDate.value=state.visitDate;
  trimmer.value=state.trimmer||"";
  renderHerd();
  showScreen("start");
  if("serviceWorker" in navigator){ navigator.serviceWorker.register("./sw.js").catch(()=>{}); }
}
init();
