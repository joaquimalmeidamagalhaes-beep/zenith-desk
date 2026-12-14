'use strict';
/* ---------- web push: market open + new shop, League week closed, keep your streak ---------- */
// public half of the VAPID key pair; the private half is only in the Supabase secret VAPID_PRIVATE_KEY
const VAPID_PUBLIC='BMZuRA-pdqTHlw4ZxIda_ABCpyg5275oy2RfMjsY1sSyD89rzRIyPYFlhuL6jT0rwn8zeCcyaSIscQ9m6UMYtvY';
const PUSH_KEY='zenithdesk.push';
const PUSH_KINDS=[['open','🔔 Market open and the new daily shop','Weekdays at 9:30 AM New York time'],['league','🏆 League week closed','Fridays after the close, if you are in a league'],['streak','🔥 Don’t lose your streak','6 PM New York time, only if you haven’t opened your daily box']];
const pushPrefs=()=>{try{return{open:true,league:true,streak:true,...JSON.parse(localStorage.getItem(PUSH_KEY)||'{}').prefs}}catch(e){return{open:true,league:true,streak:true}}};
const pushSaved=()=>{try{return JSON.parse(localStorage.getItem(PUSH_KEY)||'{}')}catch(e){return{}}};
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushCan=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
function pushState(){if(isIOS()&&!isStandalone())return'ios-install';if(!pushCan())return'unsupported';if(Notification.permission==='denied')return'denied';
  return pushSaved().endpoint&&Notification.permission==='granted'?'on':'off'}
function b64u(s){const p='='.repeat((4-s.length%4)%4);const b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function pushOn(prefs){if(!ME){showLogin();return false}
  if(pushState()==='ios-install'){pushIOSHelp();return false}
  if(!pushCan())return toast('Notifications aren’t supported here','Try Chrome, Edge, Firefox or Safari.','warn'),false;
  const perm=await Notification.requestPermission();if(perm!=='granted'){toast('Notifications are blocked','Allow them for this site in your browser settings, then try again.','warn');return false}
  try{const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID_PUBLIC)});
    const j=sub.toJSON();prefs=prefs||pushPrefs();
    const {error}=await sb.rpc('push_save',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_prefs:prefs});
    if(error)throw new Error(/push_save|function/.test(error.message)?'The server isn’t ready for notifications yet.':error.message);
    localStorage.setItem(PUSH_KEY,JSON.stringify({endpoint:j.endpoint,prefs}));toast('Notifications on 🔔','You’ll get a tap on the shoulder for the market open, your streak and the League.');return true}
  catch(e){toast('Could not turn on notifications',e.message||String(e),'down');return false}}
async function pushOff(){try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();const ep=sub?sub.endpoint:pushSaved().endpoint;
  if(sub)await sub.unsubscribe();if(ep&&sb&&ME)await sb.rpc('push_drop',{p_endpoint:ep})}catch(e){}
  const p=pushSaved();delete p.endpoint;localStorage.setItem(PUSH_KEY,JSON.stringify(p));toast('Notifications off')}
async function pushSetPref(k,v){const p=pushSaved();p.prefs={...pushPrefs(),[k]:v};localStorage.setItem(PUSH_KEY,JSON.stringify(p));
  if(pushState()==='on')await pushOn(p.prefs)}
async function pushTest(btn){if(btn)btn.disabled=true;try{const {data,error}=await sb.functions.invoke('push',{body:{kind:'test'}});
  if(error||!data||data.error)throw new Error(data&&data.error||'The notification service isn’t set up yet.');toast(data.sent?'Test sent':'Nothing sent',data.sent?'It should pop up in a few seconds.':'This device isn’t registered. Turn notifications off and on again.')}
  catch(e){toast('Could not send a test',e.message,'down')}finally{if(btn)btn.disabled=false}}
function pushIOSHelp(){modal(`<h2>Notifications on iPhone</h2><div class="subt">Apple only allows notifications for web apps on the Home Screen.</div>
  <ol class="ink2" style="line-height:1.7;padding-left:20px"><li>Tap the <b>Share</b> button in Safari (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open Zenith Desk from the new icon and turn notifications on in <b>Settings</b>.</li></ol>
  <div class="acts"><button class="btn pri" onclick="closeModal()">Got it</button></div>`)}
/* small prompt inside the daily box and missions windows */
function pushPromptHTML(why){const st=pushState();if(!ME||st==='on'||st==='unsupported'||st==='denied'||localStorage.getItem('zenithdesk.pushAsk')==='no')return'';
  return`<div class="pushask"><span>🔔</span><div><b>${why==='streak'?'Want a reminder so you don’t lose your streak?':'Get a nudge at the market open?'}</b><small>${st==='ios-install'?'On iPhone, add Zenith Desk to your Home Screen first.':'A few notifications a week. Turn them off any time.'}</small></div><button class="btn sm pri" data-pon>${st==='ios-install'?'How':'Turn on'}</button><button class="btn sm" data-pno aria-label="No thanks">✕</button></div>`}
function pushPromptBind(m){const on=m.querySelector('[data-pon]'),no=m.querySelector('[data-pno]');
  if(on)on.onclick=async()=>{if(pushState()==='ios-install'){closeModal();return pushIOSHelp()}on.disabled=true;if(await pushOn())m.querySelector('.pushask')?.remove();else on.disabled=false};
  if(no)no.onclick=()=>{localStorage.setItem('zenithdesk.pushAsk','no');m.querySelector('.pushask')?.remove()}}
/* Settings card */
function pushCard(){const st=pushState(),pr=pushPrefs();
  const status={on:'<span class="pill up">On for this device</span>',off:'<span class="pill">Off</span>',denied:'<span class="pill down">Blocked in the browser</span>','ios-install':'<span class="pill warn">Add to Home Screen first</span>',unsupported:'<span class="pill">Not supported in this browser</span>'}[st];
  return`<div class="card" id="pushcard"><h3>Notifications ${status}</h3><p class="ink2" style="margin-top:0">A few reminders a week, on this device. Each device turns them on separately.</p>
   ${PUSH_KINDS.map(([k,l,d])=>`<label class="chkl" style="align-items:flex-start"><input type="checkbox" data-pk="${k}" ${pr[k]?'checked':''}><span>${l}<br><small class="muted">${d}</small></span></label>`).join('')}
   ${!ME?'<div class="hint">Sign in to turn on notifications.</div>':st==='denied'?'<div class="hint">Your browser blocked notifications for this site. Allow them in the site settings (the icon next to the address), then reload.</div>':st==='ios-install'?'<div class="hint">On iPhone and iPad, notifications only work after <b>Share › Add to Home Screen</b>, opening the app from that icon.</div>':''}
   <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${st==='on'?'<button class="btn" id="poff">Turn off</button><button class="btn" id="ptest">Send me a test</button>':st==='ios-install'?'<button class="btn pri" id="phow">How to add it</button>':st==='off'?`<button class="btn pri" id="pon" ${ME?'':'disabled'}>Turn on notifications</button>`:''}</div></div>`}
function pushCardBind(v){const c=v.querySelector('#pushcard');if(!c)return;const re=()=>{c.outerHTML=pushCard();pushCardBind(v)};
  c.querySelectorAll('[data-pk]').forEach(i=>i.onchange=async()=>{await pushSetPref(i.dataset.pk,i.checked)});
  const on=c.querySelector('#pon');if(on)on.onclick=async()=>{on.disabled=true;await pushOn();re()};
  const off=c.querySelector('#poff');if(off)off.onclick=async()=>{await pushOff();re()};
  const t=c.querySelector('#ptest');if(t)t.onclick=()=>pushTest(t);
  const h=c.querySelector('#phow');if(h)h.onclick=pushIOSHelp}
