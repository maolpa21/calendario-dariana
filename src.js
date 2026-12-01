import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-storage.js";

const START = new Date("2026-12-01T00:00:00+01:00");
const END = new Date("2027-01-01T23:59:59+01:00");
const TZ = "Europe/Madrid";
const calendar = document.querySelector("#calendar");
const surpriseDialog = document.querySelector("#surpriseDialog");
const adminDialog = document.querySelector("#adminDialog");
const surpriseContent = document.querySelector("#surpriseContent");
const adminContent = document.querySelector("#adminContent");
const toast = document.querySelector("#toast");
let db, auth, storage, ownerEmail, isOwner = false, currentUser = null;
const adminModeRequested = new URLSearchParams(location.search).has("admin");
let surprises = new Map(), redeemed = new Set();

const localDateKey = d => new Intl.DateTimeFormat("en-CA", {timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
const todayKey = () => localDateKey(new Date());
const keyForDay = n => n <= 31 ? `2026-12-${String(n).padStart(2,"0")}` : "2027-01-01";
const prettyDate = key => new Date(`${key}T12:00:00`).toLocaleDateString("es-ES",{day:"numeric",month:"long",year:"numeric",timeZone:TZ});
const dayNumber = key => key === "2027-01-01" ? 32 : Number(key.slice(-2));
const todayWithinCalendar = () => todayKey() < "2026-12-01" ? "2026-12-01" : todayKey() > "2027-01-01" ? "2027-01-01" : todayKey();
const isUnlocked = key => key <= todayWithinCalendar();
const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function notify(message) {
  toast.textContent = message; toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}
function updateStats() {
  const today = todayWithinCalendar();
  document.querySelector("#todayStat").textContent = new Date(`${today}T12:00:00`).toLocaleDateString("es-ES",{day:"numeric",month:"short",timeZone:TZ});
  const now = new Date();
  const newYear = new Date("2027-01-01T00:00:00+01:00");
  document.querySelector("#countdownStat").textContent = Math.max(0, Math.ceil((newYear-now)/86400000));
  let count = 0;
  for(let i=1;i<=32;i++) if(isUnlocked(keyForDay(i))) count++;
  document.querySelector("#openedStat").textContent = count;
}
function renderCalendar() {
  calendar.innerHTML = "";
  const monthLabels = [{label:"DICIEMBRE",start:1,end:31},{label:"ENERO",start:32,end:32}];
  for (const month of monthLabels) {
    const label = document.createElement("div");
    label.className = "month-label"; label.textContent = month.label;
    calendar.append(label);
    for(let n=month.start;n<=month.end;n++){
      const key=keyForDay(n), unlocked=isUnlocked(key), data=surprises.get(key);
      const button=document.createElement("button");
      button.className=`door ${unlocked?"unlocked":"locked"} ${key===todayWithinCalendar()?"today":""}`;
      button.setAttribute("aria-label", unlocked ? `Abrir día ${n}` : `Día ${n}, bloqueado`);
      button.innerHTML=`<span class="door-number">${n===32?"1":n}</span><span class="door-month">${n===32?"ENE":"DIC"}</span><span class="door-icon">${unlocked?"♡":"♙"}</span>`;
      button.addEventListener("click",()=>unlocked?openSurprise(key):notify(`Esta puerta se abre el ${prettyDate(key)}. ¡Un poquito de paciencia! ♡`));
      calendar.append(button);
    }
  }
  updateStats();
}
async function loadSurprises() {
  if(!db) { renderCalendar(); return; }
  surprises.clear();
  const keys=Array.from({length:32},(_,i)=>keyForDay(i+1));
  await Promise.all(keys.map(async key=>{
    try {
      const snap=await getDoc(doc(db,"calendars","dariana","days",key));
      if(snap.exists()) surprises.set(key,snap.data());
    } catch(e) { /* Firestore rules keep future doors private. */ }
  }));
  renderCalendar();
}
function openSurprise(key) {
  const data=surprises.get(key);
  if(!data || !data.title) {
    surpriseContent.innerHTML=`<p class="eyebrow">${prettyDate(key)}</p><h2>Esta sorpresa está en camino ♡</h2><p>María está preparando algo especial para ti. Vuelve a mirar pronto.</p>`;
  } else {
    const photos=(data.photos||[]).filter(Boolean).slice(0,4);
    const photosHtml=photos.length?`<div class="photo-grid">${photos.map(url=>`<img src="${escapeHtml(url)}" alt="Recuerdo especial">`).join("")}</div>`:"";
    const spotify=data.spotify?`<a class="action-button spotify" href="${escapeHtml(data.spotify)}" target="_blank" rel="noopener">♫ Escuchar nuestra canción</a>`:"";
    const cheque=data.type==="cheque"?`<button class="action-button redeem" id="redeemBtn" ${data.redeemed?"disabled":""}>${data.redeemed?"✓ Canjeado":"Canjear"}</button>${data.redeemed?'<span class="redeemed-stamp">CANJEADO ♡</span>':""}`:"";
    const typeLabels={phrase:"Una frase para ti",gift:"Un regalo",plan:"Un plan juntas",cheque:"Un cheque especial"};
    surpriseContent.innerHTML=`<p class="eyebrow">${typeLabels[data.type]||"Una sorpresa"} · ${prettyDate(key)}</p><h2>${escapeHtml(data.title)}</h2><p class="surprise-text">${escapeHtml(data.text).replace(/\n/g,"<br>")}</p>${photosHtml}<div class="modal-actions">${spotify}${cheque}</div><p class="signature">Con amor, María ♡</p>`;
    if(data.type==="cheque" && !data.redeemed) document.querySelector("#redeemBtn").addEventListener("click",()=>redeemCheque(key));
  }
  surpriseDialog.showModal();
}
async function redeemCheque(key) {
  if(!db) return notify("Configura Firebase para guardar el canje.");
  const data=surprises.get(key); data.redeemed=true;
  try { await setDoc(doc(db,"calendars","dariana","days",key),data); openSurprise(key); notify("¡Cheque canjeado! ♡"); }
  catch(e){data.redeemed=false;notify("No se pudo guardar el canje.");}
}
function showAdminLogin() {
  adminContent.innerHTML=`<p class="eyebrow">ESPACIO PRIVADO</p><h2>Modo María ♡</h2><p>Inicia sesión para preparar las sorpresas de Dariana.</p><form id="loginForm" class="form-stack"><label>Correo electrónico<input name="email" type="email" required value="${escapeHtml(ownerEmail||"")}"></label><label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label><button class="action-button" type="submit">Entrar</button><p class="form-help">Solo la cuenta autorizada puede editar el calendario.</p></form>`;
  adminDialog.showModal();
  document.querySelector("#loginForm").addEventListener("submit",async e=>{
    e.preventDefault(); const f=new FormData(e.currentTarget);
    try { await signInWithEmailAndPassword(auth,f.get("email"),f.get("password")); }
    catch(err){notify("No se pudo iniciar sesión. Revisa el correo y la contraseña.");}
  });
}
function showEditor(key="2026-12-01") {
  const data=surprises.get(key)||{type:"phrase",title:"",text:"",photos:[],spotify:"",redeemed:false};
  const day=dayNumber(key);
  adminContent.innerHTML=`<p class="eyebrow">MODO MARÍA · ${prettyDate(key)}</p><h2>Preparar sorpresa ♡</h2>
  <form id="editForm" class="form-stack">
    <label>Elige el día<select name="day">${Array.from({length:32},(_,i)=>{const k=keyForDay(i+1);return `<option value="${k}" ${k===key?"selected":""}>${prettyDate(k)}</option>`}).join("")}</select></label>
    <label>Tipo de sorpresa<select name="type"><option value="phrase" ${data.type==="phrase"?"selected":""}>Una frase</option><option value="gift" ${data.type==="gift"?"selected":""}>Un regalo</option><option value="plan" ${data.type==="plan"?"selected":""}>Un plan juntas</option><option value="cheque" ${data.type==="cheque"?"selected":""}>Cheque canjeable</option></select></label>
    <label>Título<input name="title" maxlength="90" required value="${escapeHtml(data.title)}" placeholder="Un día especial..."></label>
    <label>Texto<textarea name="text" rows="5" placeholder="Escribe aquí tu sorpresa...">${escapeHtml(data.text)}</textarea></label>
    <label>Hasta 4 fotos<input name="photos" type="file" accept="image/*" multiple></label>
    <div class="existing-photos">${(data.photos||[]).map((u,i)=>`<label class="photo-check"><input type="checkbox" name="keepPhoto" value="${i}" checked> Conservar foto ${i+1}</label>`).join("")}</div>
    <label>Enlace de Spotify (opcional)<input name="spotify" type="url" value="${escapeHtml(data.spotify||"")}" placeholder="https://open.spotify.com/..."></label>
    <button class="action-button" type="submit">Guardar y publicar</button>
    <button class="secondary-button" type="button" id="logoutBtn">Cerrar sesión</button>
  </form>`;
  adminDialog.showModal();
  document.querySelector('[name="day"]').addEventListener("change",e=>showEditor(e.target.value));
  document.querySelector("#logoutBtn").addEventListener("click",()=>signOut(auth));
  document.querySelector("#editForm").addEventListener("submit",saveEditor);
}
async function saveEditor(e) {
  e.preventDefault(); const form=e.currentTarget, fd=new FormData(form), key=fd.get("day");
  const old=surprises.get(key)||{};
  let photos=(old.photos||[]).filter((_,i)=>fd.getAll("keepPhoto").includes(String(i)));
  const files=Array.from(form.elements.photos.files||[]).slice(0,4-photos.length);
  try {
    for(const file of files){const path=`calendar/dariana/${key}/${crypto.randomUUID()}-${file.name}`;const r=ref(storage,path);await uploadBytes(r,file);photos.push(await getDownloadURL(r));}
    const data={type:fd.get("type"),title:fd.get("title").trim(),text:fd.get("text").trim(),photos:photos.slice(0,4),spotify:fd.get("spotify").trim(),redeemed:old.redeemed||false,openAt:new Date(`${key}T00:00:00+01:00`)};
    await setDoc(doc(db,"calendars","dariana","days",key),data);
    surprises.set(key,data);renderCalendar();notify("¡Sorpresa publicada! Dariana podrá verla cuando se abra su día.");adminDialog.close();
  } catch(err){console.error(err);notify("No se pudo publicar. Revisa la configuración de Firebase.");}
}
function setupTheme() {
  const saved=localStorage.getItem("dariana-theme");
  if(saved) document.documentElement.dataset.theme=saved;
  document.querySelector("#themeToggle").addEventListener("click",()=>{
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    document.documentElement.dataset.theme=next;localStorage.setItem("dariana-theme",next);
    document.querySelector("#themeToggle").textContent=next==="dark"?"☀":"☾";
  });
  document.querySelector("#themeToggle").textContent=document.documentElement.dataset.theme==="dark"?"☀":"☾";
}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>b.closest("dialog").close()));
document.querySelector("#adminFab").addEventListener("click",()=>isOwner?showEditor():showAdminLogin());
setupTheme();

try {
  const cfg=await import("/firebase-config.js");
  ownerEmail=cfg.OWNER_EMAIL;
  const app=initializeApp(cfg.firebaseConfig); auth=getAuth(app); db=getFirestore(app); storage=getStorage(app);
  onAuthStateChanged(auth,async user=>{
    currentUser=user; isOwner=!!user && user.email===ownerEmail;
    document.querySelector("#adminFab").hidden=!(isOwner || adminModeRequested);
    if(isOwner) await loadSurprises();
    else await loadSurprises();
  });
} catch(e) {
  console.warn("Firebase aún no configurado. Vista de demostración activa.",e);
  document.querySelector("#adminFab").hidden=!adminModeRequested;
  document.querySelector("#adminFab").addEventListener("click",()=>notify("Para activar Modo María, configura Firebase siguiendo el README."));
  renderCalendar();
}
