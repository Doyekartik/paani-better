const $ = id => document.getElementById(id);
// Keep the original key and original day/entry structure so existing Paani v1 data is reused.
const STORAGE_KEY = "paani-v1";
const DEFAULTS = { goal: 3000, interval: 60, start: "08:00", end: "22:00", reminders: false, days: {}, haptics: true, reduceMotion: false, pushSubscription: null, lastCheckinDate: null };
let state = loadState();
let toastTimer;
let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = dateKey();
let lastDate = dateKey();
let swRegistration = null;

function loadState() {
  try {
    const old = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const merged = { ...structuredClone(DEFAULTS), ...old };
    merged.days = old.days && typeof old.days === "object" ? old.days : {};
    // The previous foreground-only reminder flag is not proof of a background push subscription.
    if (merged.reminders && !merged.pushSubscription) merged.reminders = false;
    // Normalize older records without deleting or changing their existing values.
    Object.values(merged.days).forEach(day => { if (!Array.isArray(day.entries)) day.entries = []; if (!Object.hasOwn(day, "checkedAt")) day.checkedAt = null; });
    return merged;
  } catch { return structuredClone(DEFAULTS); }
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function dateKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
function parseDate(key) { return new Date(`${key}T12:00:00`); }
function dayData(key = dateKey()) { return state.days[key] ||= { entries: [], checkedAt: null }; }
function fmt(n) { return Math.round(n).toLocaleString("en-IN"); }
function toast(message) { const el = $("toast"); el.textContent = message; el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2400); }
function vibrate(pattern = 12) { if (state.haptics && navigator.vibrate) navigator.vibrate(pattern); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function totalFor(key = dateKey()) { return (state.days[key]?.entries || []).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0); }
function sortedDays() { return Object.keys(state.days).sort(); }
function goalMet(key) { return totalFor(key) >= Number(state.goal || 3000); }
function streakCount() {
  let cursor = new Date();
  if (!goalMet(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  for (let i = 0; i < 500; i++) { if (!goalMet(dateKey(cursor))) break; count++; cursor.setDate(cursor.getDate() - 1); }
  return count;
}
function addWater(amount, label) {
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) return toast("Enter an amount from 1 to 10,000 ml.");
  const d = dayData();
  d.entries.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`, amount: Math.round(amount), label, time: new Date().toISOString() });
  save(); render(); syncPushPreferences(); vibrate([10, 25, 10]);
  toast(`${fmt(amount)} ml added. Lovely progress.`);
  if (totalFor() >= Number(state.goal || 3000) && totalFor() - amount < Number(state.goal || 3000)) { $("todayPage").classList.add("goal-pop"); setTimeout(() => $("todayPage").classList.remove("goal-pop"), 700); toast("Daily goal reached. Well done! ✨"); }
}
function renderEntries() {
  const entries = dayData().entries;
  $("entries").innerHTML = entries.map(entry => `<div class="entry"><div class="entry-icon">💧</div><div class="entry-main"><b>${escapeHtml(entry.label || "Water")}</b><small>${new Date(entry.time).toLocaleTimeString("en-IN", { hour:"numeric", minute:"2-digit" })}</small></div><div class="entry-amount">+${fmt(entry.amount)} ml</div></div>`).join("");
  $("emptyState").style.display = entries.length ? "none" : "flex";
  $("undoBtn").disabled = !entries.length;
}
function renderToday() {
  const total = totalFor(), goal = Number(state.goal) || 3000, percent = Math.min(100, Math.round(total / goal * 100));
  $("todayLabel").textContent = new Intl.DateTimeFormat("en-IN", { weekday:"long", day:"numeric", month:"long" }).format(new Date()).toUpperCase();
  $("totalLitres").textContent = (total / 1000).toFixed(2);
  $("targetText").textContent = `${fmt(goal)} ml goal`;
  $("vesselWater").style.height = `${Math.min(100, total / goal * 100)}%`;
  $("progressPercent").textContent = `${percent}%`;
  $("remainingText").textContent = total >= goal ? "Daily goal reached ✨" : `${fmt(goal - total)} ml to go`;
  $("progressCaption").textContent = total >= goal ? "You showed up for yourself today." : total ? "Every sip is moving you forward." : "A fresh start. You've got this.";
  $("jugCount").textContent = (total / 2200).toFixed(1);
  $("entryCount").textContent = dayData().entries.length;
  $("streakCount").textContent = streakCount();
  renderEntries();
  $("reminderStatus").textContent = state.reminders ? `Every ${state.interval} min · ${state.start}–${state.end}` : "Not set up yet";
  $("reminderToggle").setAttribute("aria-checked", String(!!state.reminders));
  $("hapticToggle").setAttribute("aria-checked", String(state.haptics !== false));
  $("motionToggle").setAttribute("aria-checked", String(!!state.reduceMotion));
  document.body.classList.toggle("reduce-motion", !!state.reduceMotion);
}
function renderInsights() {
  const now = new Date(), keys = Array.from({length:7}, (_, i) => { const d = new Date(now); d.setDate(now.getDate() - (6-i)); return dateKey(d); });
  const vals = keys.map(totalFor), sum = vals.reduce((a,b)=>a+b,0), logged = vals.filter(v=>v>0).length, met = vals.filter(v=>v>=Number(state.goal)).length;
  $("weeklyAverage").textContent = logged ? fmt(sum / 7) : "—";
  $("goalDays").textContent = `${met} / 7`;
  const best = Math.max(...vals); const bestIndex = vals.indexOf(best);
  $("bestDay").textContent = best > 0 ? `${(best/1000).toFixed(2)} L` : "—";
  $("bestDayDate").textContent = best > 0 ? parseDate(keys[bestIndex]).toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"}) : "Keep logging to find it";
  $("insightStreak").textContent = `${streakCount()} days`;
  const max = Math.max(Number(state.goal), ...vals, 1000), width = 320, height = 150, pad = {l:8,r:8,t:10,b:25};
  const barW = 24, gap = (width-pad.l-pad.r-7*barW)/6;
  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Water intake over the last seven days">`;
  [0,.5,1].forEach(fr => { const y=height-pad.b-fr*(height-pad.t-pad.b); svg += `<line x1="${pad.l}" y1="${y}" x2="${width-pad.r}" y2="${y}" stroke="#edf2f7" stroke-dasharray="3 4"/>`; });
  vals.forEach((v,i)=>{const h=Math.max(v?3:0,(v/max)*(height-pad.t-pad.b)),x=pad.l+i*(barW+gap),y=height-pad.b-h;svg+=`<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="8" fill="${v>=state.goal?'#2878d5':'#8fc8f4'}"/><text x="${x+barW/2}" y="${height-7}" text-anchor="middle" fill="#91a4b8" font-size="9">${parseDate(keys[i]).toLocaleDateString('en-IN',{weekday:'short'}).slice(0,1)}</text>`;});
  svg += `</svg>`; $("weeklyChart").innerHTML = svg;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1), days = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  $("monthLabel").textContent = now.toLocaleDateString("en-IN",{month:"short",year:"numeric"}).toUpperCase();
  let dots = ""; for(let i=0;i<monthStart.getDay();i++) dots += `<span class="month-dot"></span>`;
  for(let d=1;d<=days;d++){const k=dateKey(new Date(now.getFullYear(),now.getMonth(),d)),v=totalFor(k),level=v>=state.goal?3:v>=state.goal/2?2:v>0?1:0;dots+=`<span class="month-dot level-${level}" title="${k}: ${fmt(v)} ml"></span>`;}
  $("monthChart").innerHTML = dots;
}
function renderCalendar() {
  const y=calendarCursor.getFullYear(),m=calendarCursor.getMonth(),first=new Date(y,m,1),days=new Date(y,m+1,0).getDate();
  $("calendarTitle").textContent=first.toLocaleDateString("en-IN",{month:"long",year:"numeric"});
  let html=["S","M","T","W","T","F","S"].map(d=>`<span class="weekday">${d}</span>`).join("");
  for(let i=0;i<first.getDay();i++)html+="<span></span>";
  for(let d=1;d<=days;d++){const key=dateKey(new Date(y,m,d)),v=totalFor(key),level=v>=state.goal?3:v>=state.goal/2?2:v>0?1:0,isFuture=key>dateKey(),selected=key===selectedCalendarDate;html+=`<button class="calendar-day level-${level}${selected?' selected':''}" data-day="${key}" ${isFuture?'disabled':''}>${d}</button>`;}
  $("calendarGrid").innerHTML=html;
  $("calendarGrid").querySelectorAll("[data-day]").forEach(btn=>btn.addEventListener("click",()=>{selectedCalendarDate=btn.dataset.day;renderCalendar();renderSelectedDay();}));
  renderSelectedDay();
}
function renderSelectedDay(){const key=selectedCalendarDate,d=state.days[key],total=totalFor(key);$("selectedDate").textContent=parseDate(key).toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});$("selectedTotal").textContent=`${fmt(total)} ml`;$ ("selectedNote").textContent=d?.entries?.length?`${d.entries.length} drink${d.entries.length===1?'':'s'} logged${goalMet(key)?' · Daily goal reached':''}`:"No water entries recorded for this day.";$("selectedEntries").innerHTML=(d?.entries||[]).slice(0,8).map(e=>`${escapeHtml(e.label||'Water')} · ${fmt(e.amount)} ml`).join("<br>");}
function render(){renderToday();renderInsights();renderCalendar();}
function openDialog(id){$(id).showModal();}function closeDialog(id){$(id).close();}
function showSettings(){goPage("settings");$("goalInput").value=state.goal;$("intervalInput").value=state.interval;$("startInput").value=state.start;$("endInput").value=state.end;updatePushStatus();}
function goPage(name){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===`${name}Page`));document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===name));if(name==="insights")renderInsights();if(name==="calendar")renderCalendar();if(name==="settings")showSettingsFields();window.scrollTo({top:0,behavior:state.reduceMotion?"auto":"smooth"});}
function showSettingsFields(){$("goalInput").value=state.goal;$ ("intervalInput").value=state.interval;$ ("startInput").value=state.start;$ ("endInput").value=state.end;}

// Navigation and logging
$("settingsBtn").addEventListener("click",()=>goPage("settings"));
document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>goPage(btn.dataset.page)));
$("jugBtn").addEventListener("click",()=>addWater(2200,"Full jug"));
document.querySelectorAll("[data-amount]").forEach(btn=>btn.addEventListener("click",()=>addWater(Number(btn.dataset.amount),btn.dataset.label)));
$("customBtn").addEventListener("click",()=>openDialog("amountDialog"));
$("amountForm").addEventListener("submit",e=>{e.preventDefault();addWater(Number($("amountInput").value),"Custom drink");closeDialog("amountDialog");});
document.querySelectorAll("[data-preset]").forEach(btn=>btn.addEventListener("click",()=>$("amountInput").value=btn.dataset.preset));
$("undoBtn").addEventListener("click",()=>{const d=dayData();if(!d.entries.length)return;d.entries.shift();save();render();syncPushPreferences();vibrate();toast("Last drink entry undone.");});
document.querySelectorAll("[data-close]").forEach(btn=>btn.addEventListener("click",()=>closeDialog(btn.dataset.close)));
$("goalInput").addEventListener("change",()=>{state.goal=Math.max(500,Math.min(7000,Number($("goalInput").value)||3000));save();render();syncPushPreferences();toast("Daily goal updated.");});
$("intervalInput").addEventListener("change",saveReminderSettings);$("startInput").addEventListener("change",saveReminderSettings);$("endInput").addEventListener("change",saveReminderSettings);
function saveReminderSettings(){state.interval=Number($("intervalInput").value);state.start=$("startInput").value||"08:00";state.end=$("endInput").value||"22:00";save();syncPushPreferences();renderToday();toast("Reminder schedule saved.");}
$("hapticToggle").addEventListener("click",()=>{state.haptics=state.haptics===false;save();renderToday();vibrate(18);});
$("motionToggle").addEventListener("click",()=>{state.reduceMotion=!state.reduceMotion;save();renderToday();});
$("prevMonth").addEventListener("click",()=>{calendarCursor.setMonth(calendarCursor.getMonth()-1);renderCalendar();});$("nextMonth").addEventListener("click",()=>{const next=new Date(calendarCursor);next.setMonth(next.getMonth()+1);if(next<=new Date(new Date().getFullYear(),new Date().getMonth(),1)){calendarCursor=next;renderCalendar();}});

// Local backup and restore; the exported object retains the v1 schema and key.
$("exportBtn").addEventListener("click",()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`paani-backup-${dateKey()}.json`;a.click();URL.revokeObjectURL(url);toast("Your backup is ready.");});
$("importBtn").addEventListener("click",()=>$("importFile").click());
$("importFile").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!data.days||typeof data.days!=="object")throw Error("Invalid backup");const current=state;state={...structuredClone(DEFAULTS),...data,days:{...data.days}};Object.values(state.days).forEach(day=>{if(!Array.isArray(day.entries))day.entries=[];if(!Object.hasOwn(day,"checkedAt"))day.checkedAt=null;});save();render();toast("Backup restored successfully.");}catch{toast("That backup file doesn't look valid.");}e.target.value="";});

// Midnight reconciliation: show once for the previous day, including after the app was closed.
function showDailyCheckin(key){const d=state.days[key];if(!d||d.checkedAt||state.lastCheckinDate===key)return;$("checkinSummary").textContent=`You logged ${fmt(totalFor(key))} ml yesterday. Add anything you forgot, or simply finish your check-in.`;$("checkinInput").value=0;$("checkinForm").dataset.day=key;if(!$ ("checkinDialog").open)openDialog("checkinDialog");}
function finishCheckin(additional){const key=$("checkinForm").dataset.day;if(!key)return;const d=state.days[key]||(state.days[key]={entries:[],checkedAt:null});if(additional>0)d.entries.unshift({id:String(Date.now()),amount:Math.round(additional),label:"Midnight check-in",time:new Date().toISOString()});d.checkedAt=new Date().toISOString();state.lastCheckinDate=key;save();$("checkinDialog").close();render();toast("Yesterday's log is saved. Fresh start today!");}
$("checkinForm").addEventListener("submit",e=>{e.preventDefault();finishCheckin(Number($("checkinInput").value)||0);});$("skipCheckin").addEventListener("click",()=>finishCheckin(0));
function checkMidnight(){const today=dateKey();if(today!==lastDate){lastDate=today;render();}const yesterday=dateKey(new Date(Date.now()-86400000));showDailyCheckin(yesterday);}setInterval(checkMidnight,30000);

// Web Push. A real push subscription requires HTTPS, Home Screen installation on iOS 16.4+, and server env configuration.
function base64UrlToBytes(base64String){const padding="=".repeat((4-base64String.length%4)%4),base64=(base64String+padding).replace(/-/g,"+").replace(/_/g,"/"),raw=atob(base64);return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)));}
async function api(path,body){const response=await fetch(path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||`Request failed (${response.status})`);return data;}
async function getPushConfig(){return api("/api/push/config");}
function currentPushPrefs(){return {enabled:!!state.reminders,interval:Number(state.interval),start:state.start,end:state.end,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"Asia/Kolkata",goal:Number(state.goal),remainingMl:Math.max(0,Number(state.goal)-totalFor()),progressDate:dateKey(),updatedAt:new Date().toISOString()};}
async function syncPushPreferences(){if(!state.pushSubscription)return;try{await api("/api/push/subscribe",{subscription:state.pushSubscription,prefs:currentPushPrefs()});}catch(err){console.warn("Could not sync Paani push settings:",err.message);}}
async function enablePush(){
  if(!window.isSecureContext||!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){toast("Web Push isn't available in this browser context.");return;}
  if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!window.matchMedia("(display-mode: standalone)").matches&&!navigator.standalone){toast("On iPhone, first add Paani to your Home Screen and open it there.");$("pushHelp").textContent="Safari → Share → Add to Home Screen → open the Paani icon, then enable notifications.";return;}
  try{
    const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();if(permission!=="granted"){state.reminders=false;save();render();toast("Notifications weren't allowed. You can enable them in device settings.");return;}
    swRegistration=await navigator.serviceWorker.ready;
    const config=await getPushConfig();if(!config.publicKey)throw new Error("Push server isn't configured yet. Add the VAPID and database settings in Vercel.");
    let subscription=await swRegistration.pushManager.getSubscription();if(!subscription)subscription=await swRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlToBytes(config.publicKey)});
    state.pushSubscription=subscription.toJSON();state.reminders=true;save();await api("/api/push/subscribe",{subscription:state.pushSubscription,prefs:currentPushPrefs()});renderToday();updatePushStatus();toast("Reminders enabled on this device.");
  }catch(err){state.reminders=false;save();renderToday();toast(err.message||"Couldn't enable push notifications.");updatePushStatus();}
}
async function disablePush(){state.reminders=false;save();await syncPushPreferences();renderToday();toast("Reminders paused.");updatePushStatus();}
async function sendTestPush(){if(!state.pushSubscription){toast("Enable reminders first.");return;}const button=$("testPushBtn");button.disabled=true;button.textContent="Sending…";try{await api("/api/push/test",{subscription:state.pushSubscription});toast("Test push sent. Check your notification centre.");}catch(err){toast(err.message||"Test push could not be sent.");}finally{button.disabled=false;button.textContent="Send test notification";}}
async function updatePushStatus(){const status=$("pushStatus");if(!status)return;const supported="serviceWorker"in navigator&&"PushManager"in window&&"Notification"in window;if(!supported){status.textContent="Web Push isn't supported in this browser";return;}if(Notification.permission==="denied"){status.textContent="Notifications blocked in browser settings";return;}if(!state.pushSubscription){status.textContent=Notification.permission==="granted"?"Permission granted · device not subscribed":"Not enabled on this device";return;}try{const reg=swRegistration||await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();status.textContent=sub?"Device subscribed · background push ready":"Subscription needs refreshing";}catch{status.textContent="Could not check push status";}}
$("reminderToggle").addEventListener("click",()=>state.reminders?disablePush():enablePush());$("reminderSetupBtn").addEventListener("click",()=>goPage("settings"));$("testPushBtn").addEventListener("click",sendTestPush);$("refreshPushBtn").addEventListener("click",async()=>{await updatePushStatus();toast("Notification status refreshed.");});

if("serviceWorker" in navigator){window.addEventListener("load",async()=>{try{swRegistration=await navigator.serviceWorker.register("/sw.js");await navigator.serviceWorker.ready;await updatePushStatus();}catch(err){console.warn("Service worker registration failed",err);}});}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){render();checkMidnight();updatePushStatus();syncPushPreferences();}});
render();checkMidnight();updatePushStatus();
