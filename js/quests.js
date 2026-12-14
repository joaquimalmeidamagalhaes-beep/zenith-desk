'use strict';
/* ---------- first-week missions, daily streak and the daily box ---------- */
// keep ids and XP in step with quest_xp() in supabase/migration-12-missions-streak-push.sql
const DEF_WL=['SPY','QQQ','AAPL','NVDA','TSLA','AMD','MSFT','AVGO','MU','COST'];
const QUESTS=[
  {id:'watch',ic:'⭐',t:'Add a stock you know to your watchlist',d:'Type a company name in the search box, like “Apple” or “Nike”.',xp:25,go:'search',
   ok:()=>S.watchlist.some(s=>!DEF_WL.includes(s))},
  {id:'buy',ic:'🛒',t:'Make your first buy',d:'Tap Buy and pick an amount. $100 is plenty to start.',xp:50,go:'buy',
   ok:()=>S.fills.some(f=>f.side==='buy')},
  {id:'stop',ic:'🛡️',t:'Protect a buy with a safety net',d:'A stop loss sells by itself if the price falls too far.',xp:50,go:'buy',
   ok:()=>S.orders.some(o=>o.reduceOnly&&o.type==='stp'&&o.status!=='rejeitada')},
  {id:'close',ic:'✅',t:'Sell and close your first trade',d:'Win or lose, closing a trade is how you learn.',xp:50,go:'sell',
   ok:()=>S.trades.some(t=>t.closeTs)},
  {id:'green',ic:'💚',t:'Close a trade with a profit',d:'Any profit counts, even a few cents.',xp:75,go:'trade',
   ok:()=>S.trades.some(t=>t.closeTs&&t.pl>0)},
  {id:'note',ic:'📝',t:'Write a note on a trade in your journal',d:'Why did you buy? How did you feel? Future you will thank you.',xp:25,go:'journal',
   ok:()=>S.trades.some(t=>String(t.nota||t.notas||'').trim())},
  {id:'league',ic:'🏆',t:'Join a league',d:'Compete with friends, or join a public group of your level.',xp:50,go:'league',
   ok:()=>!!((typeof lgList!=='undefined'&&lgList&&lgList.length)||(typeof lgPub!=='undefined'&&lgPub)||(typeof PUB!=='undefined'&&PUB&&PUB.active))},
  {id:'streak3',ic:'🔥',t:'Open your daily box 3 days in a row',d:'Come back tomorrow and the day after.',xp:75,go:null,
   ok:()=>(STREAK&&STREAK.best>=3)}];
const QB={xp:100,box:1};
const QKEY='zenithdesk.quests';
let QS=(()=>{try{return JSON.parse(localStorage.getItem(QKEY))||null}catch(e){return null}})();
const QS_NEW=!QS;if(!QS)QS={start:Date.now(),done:{},claimed:{}};
let STREAK=null,QSRV=null,dailyBusy=false;   // QSRV: true when migration 12 answers, false when it doesn't
const qSave=()=>{try{localStorage.setItem(QKEY,JSON.stringify(QS))}catch(e){}};
const qDone=q=>!!(QS.done[q.id]||QS.claimed[q.id]);
const qOpen=()=>QUESTS.filter(q=>!QS.claimed[q.id]);
const qAllClaimed=()=>QUESTS.every(q=>QS.claimed[q.id])&&QS.claimed.all;
/* called after every save: mark newly finished missions */
function questsCheck(silent){if(qAllClaimed())return;let n=0;const got=[];
  for(const q of QUESTS){if(qDone(q))continue;let ok=false;try{ok=q.ok()}catch(e){}
    if(ok){QS.done[q.id]=Date.now();n++;if(!silent)got.push(q)}}
  if(got.length){const xp=got.reduce((a,q)=>a+q.xp,0);
    toast(`${got.length>1?'🎯 '+got.length+' missions':got[0].ic+' Mission'} complete!`,`${got.map(q=>q.t).join(' · ')}. ${ME?'Collect':'Sign in to collect'} +${xp} XP from 🎯 Missions.`);
    if(S.settings.som)try{beep(988,.07);setTimeout(()=>beep(1319,.09),90)}catch(e){}}
  if(n){qSave();renderQBtn();const l=document.getElementById('qsl');if(l)l.innerHTML=questStrip()}}
if(QS_NEW){questsCheck(true);qSave()}
async function questsPull(){if(!sb||!ME)return;
  const [a,b]=await Promise.all([sb.rpc('my_quests'),sb.rpc('my_streak')]);
  if(a.error){QSRV=false;renderQBtn();return}
  QSRV=true;QS.claimed=a.data||{};Object.keys(QS.claimed).forEach(k=>{if(k!=='all')QS.done[k]=QS.done[k]||Date.parse(QS.claimed[k])});qSave();
  if(!b.error)STREAK=b.data;questsCheck();renderQBtn()}
async function claimQuest(id,btn){if(!ME)return showLogin();if(btn)btn.disabled=true;
  const {data,error}=await sb.rpc('claim_quest',{p_id:id});
  if(error){if(btn)btn.disabled=false;return toast('Could not collect',/claim_quest|function/.test(error.message)?'Rewards need the latest server update. Try again later.':error.message,'down')}
  QS.claimed[id]=new Date().toISOString();qSave();WAL=null;shopAt=0;
  const xp=data&&data.xp||0;toast(`+${xp} XP`,data&&data.box?'And a free item box! Open it in the Shop.':'Every XP is also a Zenith Coin for the shop.');
  if(S.settings.som)try{beep(784,.06);setTimeout(()=>beep(1047,.06),80);setTimeout(()=>beep(1568,.1),160)}catch(e){}
  fetchLevelsNow();renderQBtn();if(document.getElementById('qlist'))questsModal()}
function fetchLevelsNow(){try{if(ME){LV_AT[ME.id]=0;fetchLevels([ME.id])}}catch(e){}}

/* header button: 🔥 streak and 🎯 missions left */
function renderQBtn(){const b=document.getElementById('qbtn');if(!b)return;const left=qOpen().length,ready=QUESTS.filter(q=>qDone(q)&&!QS.claimed[q.id]).length+(QUESTS.every(q=>QS.claimed[q.id])&&!QS.claimed.all?1:0);
  const st=STREAK&&STREAK.streak||0;const showQ=!qAllClaimed();
  if(!st&&!showQ){b.style.display='none';return}
  b.style.display='';b.title=showQ?'First-week missions and your daily streak':'Your daily streak';
  b.innerHTML=`${st?`<span class="qst">🔥<b>${st}</b></span>`:''}${showQ?`<span class="qms">🎯<b>${QUESTS.length-left}/${QUESTS.length}</b></span>`:''}${ready&&ME?'<i class="qdot"></i>':''}`;
  b.onclick=questsModal}
function questsModal(){const done=QUESTS.filter(qDone).length,st=STREAK||{streak:0,best:0,today:null};
  const allDone=QUESTS.every(q=>QS.claimed[q.id]);
  const dn=st.streak?((st.streak-1)%7)+1:0;const dots=Array.from({length:7},(_,i)=>{const n=dn;return`<i class="${i<n?'on':''} ${i===6?'big':''}">${i===6?'🎁':''}</i>`}).join('');
  modal(`<div class="qm"><h2>🎯 Your first week</h2><div class="subt">Learn by doing. Each mission gives XP, and XP is also Zenith Coins for the shop.</div>
    <div class="qstreak card"><div class="qs1"><span class="qflame">🔥</span><div><b>${st.streak||0}-day streak</b><div class="muted" style="font-size:12px">${!ME?'Sign in to collect a daily box every day.':st.today?'Today’s box collected. Come back tomorrow!':'Today’s daily box is waiting.'} Best: ${st.best||0}</div></div>
      ${ME&&!st.today?'<button class="btn pri sm" id="qdaily">Open daily box</button>':''}</div>
      <div class="qdots" title="Every 7th day in a row gives a real item box">${dots}</div><div class="muted" style="font-size:11.5px">Every day: XP (more the longer your streak). Every 7th day in a row: an item box 🎁</div></div>
    <div class="qbar"><i style="width:${Math.round(done/QUESTS.length*100)}%"></i></div><div class="muted" style="font-size:12px;margin:-2px 0 8px">${done} of ${QUESTS.length} done</div>
    <div id="qlist">${QUESTS.map(q=>{const d=qDone(q),c=!!QS.claimed[q.id];
      return`<div class="qrow ${d?'done':''} ${c?'claimed':''}"><span class="qic">${c?'✓':q.ic}</span><div class="qt"><b>${esc(q.t)}</b><small>${esc(q.d)}</small></div>
        <span class="qxp">+${q.xp} XP</span>${c?'<span class="qok">Collected</span>':d?(ME?`<button class="btn pri sm" data-claim="${q.id}">Collect</button>`:'<button class="btn sm" data-login>Sign in</button>'):q.go?`<button class="btn sm" data-go="${q.go}">Go</button>`:'<span class="qok muted">Soon</span>'}</div>`}).join('')}
      <div class="qrow final ${allDone?'done':''} ${QS.claimed.all?'claimed':''}"><span class="qic">🎁</span><div class="qt"><b>Finish all ${QUESTS.length}</b><small>A free item box and +${QB.xp} XP</small></div>
        ${QS.claimed.all?'<span class="qok">Collected</span>':allDone&&ME?'<button class="btn pri sm" data-claim="all">Collect</button>':'<span class="qok muted">'+done+'/'+QUESTS.length+'</span>'}</div></div>
    ${!ME?'<div class="banner acc" style="margin-top:10px">Your progress is saved on this device. <a href="#" data-login>Sign in</a> to collect the rewards.</div>':QSRV===false?'<div class="banner" style="margin-top:10px">Rewards are almost ready: the server update is coming. Your progress is saved.</div>':''}
    ${typeof pushPromptHTML==='function'?pushPromptHTML():''}
    <div class="acts"><button class="btn" onclick="closeModal()">Close</button></div></div>`,m=>{
    m.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>claimQuest(b.dataset.claim,b));
    m.querySelectorAll('[data-login]').forEach(b=>b.onclick=e=>{e.preventDefault();closeModal();showLogin()});
    m.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{closeModal();questGo(b.dataset.go)});
    const dl=m.querySelector('#qdaily');if(dl)dl.onclick=()=>{closeModal();dailyCheck(true)};
    if(typeof pushPromptBind==='function')pushPromptBind(m)})}
function questGo(k){
  if(k==='search'){if(route()!=='operar')location.hash='operar';setTimeout(()=>{const i=document.getElementById(isPhone()?'symq':'wladd')||document.getElementById('symq');i&&i.focus()},150);return}
  if(k==='journal'){location.hash='diario';return}
  if(k==='league'){location.hash='liga';return}
  if(route()!=='operar')location.hash='operar';
  setTimeout(()=>{if(k==='buy'||k==='sell'){tk.side=k;if(isPhone()&&!document.querySelector('.starter'))openTicket(k);else{buildTicket();document.getElementById('ticket')?.scrollIntoView({block:'nearest'})}}},150)}

/* ---------- daily box: once per New York day, on opening the app signed in ---------- */
const dailyKey=()=>'zenithdesk.daily.'+(ME&&ME.id);
async function dailyCheck(force){if(!sb||!ME||dailyBusy)return;if(!force&&localStorage.getItem(dailyKey())===todayNY())return;
  // let the welcome tour, the login screen or another window finish first
  if(!force&&(document.getElementById('tour')||document.getElementById('login')||document.getElementById('scrim')?.classList.contains('on'))){setTimeout(()=>dailyCheck(),4000);return}
  dailyBusy=true;try{const {data,error}=await sb.rpc('claim_daily');if(error){QSRV=QSRV??false;return}
    localStorage.setItem(dailyKey(),data.day||todayNY());STREAK={streak:data.streak,best:data.best,today:data.streak,days:data.days};renderQBtn();questsCheck();
    if(data.new||force)dailyModal(data);if(data.new){WAL=null;shopAt=0;fetchLevelsNow()}}finally{dailyBusy=false}}
function dailyModal(d){const n=d.streak,wk=n%7||7;
  modal(`<div class="dbx"><div class="dbx-stage" id="dbs">${typeof boxArt==='function'?boxArt(150):'🎁'}</div>
    <h2>${n>1?`🔥 ${n}-day streak!`:'Your daily box'}</h2>
    <div class="dbx-rw" id="dbr" style="visibility:hidden"><b class="up">+${d.xp} XP</b>${d.box?' · <b>an item box 🎁</b>':''}</div>
    <div class="qdots">${Array.from({length:7},(_,i)=>`<i class="${i<wk?'on':''} ${i===6?'big':''}">${i===6?'🎁':''}</i>`).join('')}</div>
    <p class="muted" style="font-size:12.5px;margin:6px 0 0">${d.box?'Seven days in a row! Your item box is in Shop › Boxes.':`Come back tomorrow for +${10+5*Math.min(n,6)} XP. ${7-wk} more day${7-wk===1?'':'s'} to an item box.`}</p>
    ${typeof pushPromptHTML==='function'?pushPromptHTML('streak'):''}
    <div class="acts">${d.box?'<a class="btn pri" href="#loja/caixas" onclick="closeModal()">Open the item box</a>':''}<button class="btn ${d.box?'':'pri'}" onclick="closeModal()">Nice!</button></div></div>`,m=>{
    if(typeof pushPromptBind==='function')pushPromptBind(m);
    setTimeout(()=>{m.querySelector('.zbox')?.classList.add('op');const r=m.querySelector('#dbr');if(r){r.style.visibility='';r.classList.add('pop')}
      if(S.settings.som)try{beep(660,.06);setTimeout(()=>beep(990,.08),90)}catch(e){}},500)})}
/* Trade screen: one line with the next mission (Simple mode only) */
function questStrip(){if(qAllClaimed()||uiMode()!=='simple')return'';const q=QUESTS.find(x=>!qDone(x));const r=QUESTS.find(x=>qDone(x)&&!QS.claimed[x.id]);
  const x=r&&ME?r:q;if(!x)return'';return`<button class="qstrip" onclick="questsModal()"><span>${x.ic}</span><span class="qsx">${x===r?'<b>Mission done!</b> Collect +'+x.xp+' XP':'<b>Next mission:</b> '+esc(x.t)}</span><span class="qxp">+${x.xp} XP</span></button>`}
