'use strict';
/* ---------- navegação ---------- */
const route=()=>(location.hash.slice(1)||'operar').split('/')[0];
let curView=null;
function renderRail(){const r=route();document.getElementById('rail').innerHTML=`<div class="logo">${IC.logo}</div>`+ROUTES.map(([k,l,i])=>`<a href="#${k}" class="${r===k?'on':''}" data-tip="${l}">${i}</a>`).join('');
  const more=!MNAV.includes(r);document.getElementById('mnav').innerHTML=MNAV.map(k=>{const[,l,i]=ROUTES.find(x=>x[0]===k);return`<a href="#${k}" class="${r===k?'on':''}">${i}<span>${MNAV_L[k]||l}</span></a>`}).join('')+`<a href="#" class="${more?'on':''}" id="mmore">${IC.more}<span>${more?(MNAV_L[r]||ROUTES.find(x=>x[0]===r)?.[1]||'More'):'More'}</span></a>`;
  document.getElementById('mmore').onclick=e=>{e.preventDefault();moreSheet()}}
const MNAV=['operar','diario','scanner','liga'],MNAV_L={operar:'Trade',diario:'Journal',relatorios:'Reports',biblioteca:'Library',ordens:'Orders',replay:'Replay',loja:'Shop',plus:'Zenith+',ajustes:'Settings'};
const touchOpts=()=>matchMedia('(pointer:coarse)').matches?{handleScroll:{vertTouchDrag:false,horzTouchDrag:true,mouseWheel:true,pressedMouseMove:true}}:{};
const isPhone=()=>matchMedia('(max-width:900px)').matches;
function moreSheet(){const r=route();modal(`<div class="msh"><h2>More</h2><div class="mgrid">${ROUTES.filter(x=>!MNAV.includes(x[0])).map(([k,l,i])=>`<a href="#${k}" class="${r===k?'on':''}">${i}<span>${l}</span></a>`).join('')}</div></div>`,m=>m.querySelectorAll('a').forEach(a=>a.onclick=()=>closeModal()))}
/* phone sheets (order ticket, watchlist) */
function sheet(k){document.body.classList.remove('sh-ticket','sh-wl');if(k)document.body.classList.add('sh-'+k);document.getElementById('shbd').classList.toggle('on',!!k)}
function openTicket(side){if(side&&tk.side!==side){tk.side=side;buildTicket()}sheet('ticket')}
function renderMe(){const el=document.getElementById('mechip');if(!el)return;if(!sb){el.style.display='none';return}
  if(!ME||!PROFILE){el.href='#perfil';el.innerHTML=`<span class="av ph" style="width:30px;height:30px">${IC.user}</span><span class="nm">Sign in</span>`;el.onclick=e=>{if(!ME){e.preventDefault();showLogin()}};return}
  el.onclick=null;el.title='Your profile';fetchLevels([ME.id]);renderBell();el.innerHTML=avatarLv(PROFILE.avatar,ME.id,32)+`<span class="nm">${esc(PROFILE.username)}${creatorTag(ME.id)}${rkBadge(ME.id,14)}</span>`}
function render(){simRules();renderRail();renderMkt();renderFeed();renderKPIs();renderMe();renderQBtn();curView=V[route()]?route():'operar';V[curView](document.getElementById('view'))}
window.addEventListener('hashchange',()=>{sheet();render()});
let uiPending=false;const uiSyms=new Set();
function scheduleUI(s){if(s)uiSyms.add(s);if(uiPending)return;uiPending=true;requestAnimationFrame(()=>{uiPending=false;renderKPIs();if(curView==='operar'){renderWL();renderQHead();renderBottom();updTicket()}uiSyms.clear()})}
function renderMkt(){const s=session();const e=document.getElementById('mkt');e.className='pill '+(s.k==='open'?'up':s.k==='closed'?'':'warn');e.lastElementChild.textContent=`${s.t} · ET ${ny().hh.slice(0,5)}`}
function renderFeed(){const e=document.getElementById('feed');let t,c='';
  if(!hasData()){t='No live data';c='warn'}
  else if(restOk===false&&wsState!=='on'){t=PROV_NAME[prov()].split(' ')[0]+(dataErr.startsWith('Can’t reach')?': offline':': key rejected');c='down'}
  else if(wsErr&&wsState!=='on'){t='Quotes every 5s';c=''}
  else if(wsState==='on'){t=session().k==='open'?'Real-time':'Connected';c=session().k==='open'?'acc':''}
  else if(wsState==='connecting')t='Connecting…';else t='Polling quotes';
  e.className='pill '+c;e.lastElementChild.textContent=t;e.firstElementChild.className='dot'+(wsState==='on'&&session().k==='open'?' pulse':'');e.style.cursor='pointer';e.title='Market data: '+PROV_NAME[prov()]+(dataErr?' · '+dataErr:wsErr?' · '+wsErr:'')+' (Settings)';e.onclick=()=>location.hash='ajustes'}
function renderKPIs(){const a=acct();
  document.getElementById('kpis').innerHTML=[[term('equity','Equity'),$(a.eq),''],[term('daypl','Day P&L'),s$(a.dayPL),cls(a.dayPL)],[term('openpl','Open P&L'),s$(a.open),cls(a.open)],[term('bp','Buying power'),$(a.bp),'','k-opt'],['Trades today',`${a.tradesToday}/${S.settings.maxTradesDia}`,a.tradesToday>=S.settings.maxTradesDia?'down':'','k-opt']]
  .map(([l,v,c,k])=>`<div class="kpi ${k||''}"><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`).join('')+(dayInfo().lock?'<span class="pill down" style="align-self:center">Daily lock</span>':'')+(S.settings.broker==='league'?`<span class="pill acc" style="align-self:center;cursor:pointer" onclick="location.hash='liga'">League</span>`:'')+(isAlp()?`<span class="pill ${S.alp?.err?'down':'acc'}" style="align-self:center;cursor:pointer" title="${esc(S.alp?.err||'Orders go to your Alpaca paper account'+(S.alp?.syncedAt?' · synced '+tBR(S.alp.syncedAt):''))}" onclick="location.hash='ajustes'">${S.alp?.err?'Alpaca: sync error':'Alpaca paper'}</span>`:'')}
const symq=document.getElementById('symq');
symq.addEventListener('input',()=>{const q=symq.value.trim();const dl=document.getElementById('symdl');if(q.length<1||!ASSETS){dl.innerHTML='';return}dl.innerHTML=libSearch(q,{}).slice(0,12).map(a=>`<option value="${a[0]}">${esc(a[1])}</option>`).join('')});
if(!ASSETS)setTimeout(()=>libLoad().catch(()=>{}),3000);
if(matchMedia('(max-width:900px)').matches)symq.placeholder='Search stocks';
symq.addEventListener('keydown',e=>{if(e.key==='Enter'){let s=sym(symq.value);if(ASSETS&&!ASSETS.some(a=>a[0]===s)){const m=libSearch(symq.value.trim(),{})[0];if(m)s=m[0]}if(s){if(!S.watchlist.includes(s))S.watchlist.push(s);selectSym(s);symq.value='';symq.blur();if(route()!=='operar')location.hash='operar';else render()}}});
function selectSym(s){if(s!==S.sel){tk.limit='';tk.stop='';tk.sl='';tk.tp=''}S.sel=s;save();fetchQuote(s);syncSubs()}

