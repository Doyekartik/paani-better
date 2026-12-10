const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "paani-v1";
const DEFAULTS = { goal: 3000, interval: 60, start: "08:00", end: "22:00", reminders: false, days: {} };
let state = loadState();
let reminderTimer = null;
let toastTimer = null;

function loadState() {
  try { return { ...structuredClone(DEFAULTS), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") }; }
  catch { return structuredClone(DEFAULTS); }
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function dateKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
function dayData(key = dateKey()) { return state.days[key] ||= { entries: [], checkedAt: null }; }
function fmt(n) { return Math.round(n).toLocaleString("en-IN"); }
function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),2300); }
function addWater(amount, label) {
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) return toast("Enter an amount from 1 to 10,000 ml.");
  const d=dayData(); d.entries.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), amount: Math.round(amount), label, time: new Date().toISOString() });
  save(); render(); toast(`${fmt(amount)} ml added. Nice work!`);
}
function totalFor(key=dateKey()) { return (state.days[key]?.entries || []).reduce((sum,e)=>sum+e.amount,0); }
function render() {
  const d=dayData(), total=totalFor(), goal=Number(state.goal)||3000, percent=Math.min(100,Math.round(total/goal*100));
  $("todayLabel").textContent=new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long"}).format(new Date()).toUpperCase();
  $("totalLitres").textContent=(total/1000).toFixed(2);
  $("targetText").textContent=`${fmt(goal)} ml goal`;
  $("progressFill").style.width=percent+"%";
  $("progressCaption").textContent=`${percent}% of your daily drink goal`;
  $("remainingText").textContent=total>=goal?"Daily goal reached 🎉":`${fmt(goal-total)} ml to go`;
  $("jugWater").style.height=Math.min(100,total/2200*100)+"%";
  $("jugCount").textContent=(total/2200).toFixed(1);
  $("entries").innerHTML=d.entries.map(e=>`<div class="entry"><div class="entry-icon">💧</div><div class="entry-main"><strong>${escapeHtml(e.label)}</strong><small>${new Date(e.time).toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"})}</small></div><div class="entry-amount">+${fmt(e.amount)} ml</div></div>`).join("");
  $("emptyState").style.display=d.entries.length?"none":"flex";
  $("undoBtn").disabled=!d.entries.length;
  $("reminderToggle").setAttribute("aria-checked",String(!!state.reminders));
  $("reminderStatus").textContent=state.reminders?`Every ${state.interval} min · ${state.start}–${state.end}`:"Reminders are off";
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function openDialog(id){$(id).showModal();}
function closeDialog(id){$(id).close();}
$("jugBtn").addEventListener("click",()=>addWater(2200,"Full jug"));
document.querySelectorAll("[data-amount]").forEach(b=>b.addEventListener("click",()=>addWater(Number(b.dataset.amount),b.querySelector("strong").textContent)));
$("customBtn").addEventListener("click",()=>openDialog("amountDialog"));
$("amountForm").addEventListener("submit",e=>{e.preventDefault();addWater(Number($("amountInput").value),"Custom drink");closeDialog("amountDialog");});
document.querySelectorAll("[data-preset]").forEach(b=>b.addEventListener("click",()=>{$("amountInput").value=b.dataset.preset;}));
$("undoBtn").addEventListener("click",()=>{const d=dayData();if(d.entries.length){d.entries.shift();save();render();toast("Last entry removed.");}});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeDialog(b.dataset.close)));
$("settingsBtn").addEventListener("click",showSettings);$("settingsNav").addEventListener("click",showSettings);
function showSettings(){$("goalInput").value=state.goal;$("intervalInput").value=state.interval;$("startInput").value=state.start;$("endInput").value=state.end;openDialog("settingsDialog");}
$("settingsForm").addEventListener("submit",e=>{e.preventDefault();state.goal=Math.max(500,Math.min(7000,Number($("goalInput").value)||3000));state.interval=Number($("intervalInput").value);state.start=$("startInput").value;state.end=$("endInput").value;save();render();if(state.reminders)startReminders();closeDialog("settingsDialog");toast("Settings saved.");});
$("historyNav").addEventListener("click",()=>{const rows=Object.keys(state.days).sort().reverse().slice(0,30);$("historyList").innerHTML=rows.length?rows.map(k=>`<div class="history-row">${new Date(k+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"})}<span>${fmt(totalFor(k))} ml</span></div>`).join(""):"<p class='fine-print'>Your daily totals will appear here.</p>";openDialog("historyDialog");});
$("reminderToggle").addEventListener("click",async()=>{
  if(state.reminders){state.reminders=false;stopReminders();save();render();toast("Reminders paused.");return;}
  if(!("Notification" in window)){toast("Notifications aren't supported in this browser.");return;}
  if(!window.isSecureContext){toast("Notifications need a secure HTTPS site.");return;}
  const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
  if(permission!=="granted"){toast("Allow notifications in your browser settings.");return;}
  state.reminders=true;save();render();startReminders();toast("Gentle reminders enabled while Paani is open.");
});
function withinWindow(){const now=new Date(),hm=now.getHours()*60+now.getMinutes(),[sh,sm]=state.start.split(":").map(Number),[eh,em]=state.end.split(":").map(Number);return hm>=sh*60+sm&&hm<=eh*60+em;}
function sendReminder(){
  if(!state.reminders||!withinWindow())return;
  const remaining=Math.max(0,Number(state.goal)-totalFor());
  if(!remaining)return;
  try{new Notification("A little water break 💧",{body:`You've logged ${fmt(totalFor())} ml today. Take a few sips when you're ready.`,icon:"/icons/icon-192.png",tag:"paani-water-reminder"});}catch{}
}
function startReminders(){stopReminders();reminderTimer=setInterval(sendReminder,Number(state.interval)*60*1000);}
function stopReminders(){if(reminderTimer)clearInterval(reminderTimer);reminderTimer=null;}
$("exportBtn").addEventListener("click",()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`paani-backup-${dateKey()}.json`;a.click();URL.revokeObjectURL(url);toast("Backup exported.");});
$("importBtn").addEventListener("click",()=>$("importFile").click());
$("importFile").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{const data=JSON.parse(await f.text());if(!data.days||typeof data.days!=="object")throw Error();state={...structuredClone(DEFAULTS),...data};save();render();toast("Backup imported.");}catch{toast("That backup file isn't valid.");}e.target.value="";});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){render();checkMidnight();}});
let lastDate=dateKey();
function showDailyCheckin(key){
  const d=state.days[key]; if(!d || d.checkedAt) return;
  const t=totalFor(key);
  $("checkinSummary").textContent=`You logged ${fmt(t)} ml yesterday. Add anything you forgot, or finish the check-in.`;
  $("checkinInput").value=0;
  $("checkinForm").dataset.day=key;
  if(!$("checkinDialog").open) openDialog("checkinDialog");
}
function finishCheckin(additional){
  const key=$("checkinForm").dataset.day; if(!key)return;
  const d=state.days[key] || (state.days[key]={entries:[],checkedAt:null});
  if(additional>0)d.entries.unshift({id:String(Date.now()),amount:Math.round(additional),label:"Midnight check-in",time:new Date().toISOString()});
  d.checkedAt=new Date().toISOString();save();$("checkinDialog").close();render();toast("Yesterday’s log is saved. Fresh start today!");
}
$("checkinForm").addEventListener("submit",e=>{e.preventDefault();finishCheckin(Number($("checkinInput").value)||0);});
$("skipCheckin").addEventListener("click",()=>finishCheckin(0));
function checkMidnight(){
  const today=dateKey();
  if(today!==lastDate){lastDate=today;render();}
  const yesterday=dateKey(new Date(Date.now()-86400000));
  showDailyCheckin(yesterday);
}
setInterval(checkMidnight,30000);
render();
checkMidnight();
