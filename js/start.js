'use strict';
/* ---------- first screen for new traders + screens that unlock as you advance ----------
   Only in the Simple (beginner) mode. stage(): 0 = no closed trade yet (starter screen),
   1 = 1–2 closed trades (journal and reports unlocked), 9 = everything (3+ closed trades,
   Advanced mode, or "Show every screen"). The choice is in localStorage zenithdesk.full. */
const FULL_KEY='zenithdesk.full';
function stage(){if(uiMode()!=='simple'||localStorage.getItem(FULL_KEY)==='1'||S.settings.broker==='league')return 9;const c=S.trades.filter(t=>t.closeTs).length;return c>=3?9:c>=1?1:0}
const ROUTE_STAGE={diario:1,relatorios:1,ordens:9,scanner:9,biblioteca:9,replay:9,plus:9};
const navOk=k=>(ROUTE_STAGE[k]||0)<=stage();
function showAll(on){localStorage.setItem(FULL_KEY,on?'1':'0');closeModal();render()}
/* tell once when new screens appear */
function unlockCheck(){const st=stage(),k='zenithdesk.stage',was=+(localStorage.getItem(k)||0);if(st<=was){if(st<was)localStorage.setItem(k,st);return}localStorage.setItem(k,st);if(!was&&st!==1)return;
  const names=ROUTES.filter(([r])=>ROUTE_STAGE[r]>was&&ROUTE_STAGE[r]<=st).map(x=>tr(x[1]));if(names.length)setTimeout(()=>toast('🔓 New screens',names.join(' · ')),400)}
const starterSyms=()=>{const pick=['AAPL','NVDA','TSLA','AMZN','MSFT','GOOGL','META','KO','NKE','DIS'];const own=Object.keys(S.positions);return[...new Set([...own,...S.watchlist.filter(s=>!DEF_WL.includes(s)),...pick])].slice(0,8)};
function V_start(v){const a=acct(),syms=starterSyms();if(!syms.includes(S.sel)){S.sel=syms[0];fetchQuote(S.sel)}
  v.innerHTML=`<div class="starter">
   <div class="st-top">
    <div class="st-money"><span class="muted">Your money</span><b id="stEq">${$(a.eq)}</b><small class="muted">Practice money: nothing here is real, so mistakes cost nothing.</small></div>
    <div class="st-mis" id="stMis"></div>
   </div>
   <h3 class="st-h">1. Pick a company</h3>
   <div class="st-chips" id="stChips"></div>
   <h3 class="st-h">2. Choose how much</h3>
   <section class="pane ticket" id="ticket"></section>
   <div id="stPos"></div>
   <div class="st-foot"><button class="btn sm ghost" onclick="showAll(true)">Show the full trading screen</button></div>
  </div>`;
  stChips();stMission();stPositions();buildTicket()}
function stChips(){const el=document.getElementById('stChips');if(!el)return;
  el.innerHTML=starterSyms().map(s=>{const q=Q[s]||{},n=coName(s);return`<button class="st-chip ${s===S.sel?'on':''}" data-s="${s}">${logo(s,28)}<span><b>${esc(n===s?s:n)}</b><small class="${cls(q.dp)}">${n===s?'':s+' · '}${q.last!=null?$(q.last):'—'}</small></span></button>`}).join('')
   +`<button class="st-chip more" id="stMore">🔎 <span><b>Another company</b><small class="muted">Search by name</small></span></button>`;
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{selectSym(b.dataset.s);tk.side='buy';stChips();buildTicket()});
  document.getElementById('stMore').onclick=()=>libPicker('',s=>{if(!S.watchlist.includes(s))S.watchlist.push(s);selectSym(s);tk.side='buy';save();stChips();buildTicket()})}
function stMission(){const el=document.getElementById('stMis');if(!el)return;const q=QUESTS.find(x=>!qDone(x));const done=QUESTS.filter(qDone).length;
  el.innerHTML=q?`<span class="muted">Your next mission · ${done}/${QUESTS.length}</span><div class="st-mq"><span class="st-ic">${q.ic}</span><div><b>${esc(q.t)}</b><small class="muted">${esc(q.d)}</small></div></div><div class="st-ma"><span class="qxp">+${q.xp} XP</span><button class="btn sm pri" onclick="questGo('${q.go}')">Go</button><button class="btn sm ghost" onclick="questsModal()">All missions</button></div>`
   :`<span class="muted">Missions</span><b>All done 🎉</b>`}
function stPositions(){const el=document.getElementById('stPos');if(!el)return;const ps=Object.entries(S.positions);if(!ps.length){el.innerHTML='';return}
  el.innerHTML=`<h3 class="st-h">What you own</h3><div class="st-pos">`+ps.map(([s,p])=>{const l=lastPx(s)??p.avg,pl=(l-p.avg)*p.qty;return`<button class="st-p" data-s="${s}">${logo(s,26)}<span><b>${esc(coName(s))}</b><small class="muted">${Math.abs(p.qty)} × ${$(p.avg)}</small></span><b class="${cls(pl)}">${s$(pl)}</b></button>`}).join('')+`</div>`;
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{selectSym(b.dataset.s);tk.side='sell';stChips();buildTicket();document.getElementById('ticket')?.scrollIntoView({block:'nearest',behavior:'smooth'})})}
function stTick(){if(!document.querySelector('.starter'))return;const e=document.getElementById('stEq');if(e)e.textContent=$(acct().eq);stChips();stMission();stPositions()}
/* empty states that point to the next step: the next mission, or the ticket */
function emptyNext(title,body,buy){const q=QUESTS.find(x=>!qDone(x));
  return`<div class="empty cta"><b>${title}</b><span>${body}</span>${q&&!buy?`<span class="cta-m"><span>How about the next mission?</span> <span>${q.ic}</span> <b>${esc(q.t)}</b></span>`:''}<button class="btn sm pri" onclick="${buy?"tk.side='buy';location.hash==='#operar'||location.hash===''?(isPhone()&&!document.querySelector('.starter')?openTicket('buy'):buildTicket()):location.hash='operar'":q?`questGo('${q.go}')`:"location.hash='operar'"}">${buy?'Buy a stock':q?'Start the mission':'Go to Trade'}</button></div>`}
