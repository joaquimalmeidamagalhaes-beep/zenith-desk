'use strict';
/* ---------- beginner mode: simple ticket ("Buy $100 of Apple") + one-line term hints ---------- */
const UI_KEY='zenithdesk.ui';
// new people start in Simple; someone who already traded here keeps the advanced ticket
function uiMode(){let m=localStorage.getItem(UI_KEY);if(m!=='simple'&&m!=='pro'){m=(S.fills&&S.fills.length)?'pro':'simple';localStorage.setItem(UI_KEY,m)}return m}
function setUiMode(m){localStorage.setItem(UI_KEY,m);buildTicket();if(route()==='ajustes')render();toast(m==='simple'?'Simple ticket on':'Advanced ticket on',m==='simple'?'Pick an amount in dollars. Switch back any time.':'Order types, limit prices, short selling and sizing by risk.')}
const modeSw=()=>`<span class="modesw" role="group" aria-label="Ticket mode"><button data-mode="simple" class="${uiMode()==='simple'?'on':''}">Simple</button><button data-mode="pro" class="${uiMode()==='pro'?'on':''}">Advanced</button></span>`;
function bindModeSw(el){el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=e=>{e.preventDefault();if(b.dataset.mode!==uiMode())setUiMode(b.dataset.mode)})}

/* company name from the stock library, without the legal suffixes */
const CO_FALLBACK={AAPL:'Apple',NVDA:'Nvidia',TSLA:'Tesla',AMZN:'Amazon',MSFT:'Microsoft',GOOGL:'Google',META:'Meta',KO:'Coca-Cola',NKE:'Nike',DIS:'Disney',AMD:'AMD',AVGO:'Broadcom',MU:'Micron',COST:'Costco',NFLX:'Netflix',SPY:'S&P 500 ETF',QQQ:'Nasdaq-100 ETF'};
function coName(s){const a=ASSETS&&ASSETS.find(x=>x[0]===s);if(!a||!a[1])return CO_FALLBACK[s]||s;
  const n=String(a[1]).replace(/\s*(Class [A-C] )?(Common Stock|Ordinary Shares|Common Shares|American Depositary Shares.*|ETF Trust|Trust|Series 1)\b.*$/i,'').replace(/,?\s+(Inc\.?|Corporation|Corp\.?|Co\.?|Ltd\.?|Plc|N\.V\.|S\.A\.|Holdings?)$/i,'').trim();
  return n.length>26?s:n||s}

let smp={amt:'100',sl:5,tp:0,part:'all'};
const SMP_AMTS=[100,250,500,1000],SMP_SL=[0,3,5,10],SMP_TP=[0,5,10,20];
function buildSimple(el){const s=S.sel,buy=tk.side==='buy',name=coName(s);
  el.innerHTML=`<h4>${buy?'Buy':'Sell'} ${esc(name===s?s:name)} ${modeSw()}<button class="shx" onclick="sheet()" aria-label="Close">✕</button></h4>
  <div class="side-tg"><button class="buy ${buy?'on':''}" data-side="buy">Buy</button><button class="sell ${!buy?'on':''}" data-side="sell">Sell</button></div>
  <div class="tk-body smp">
    <div id="qsl">${questStrip()}</div>
    <div class="smp-co" id="s_co"></div>
    ${buy?`<div class="smp-q">How much do you want to invest?</div>
    <div class="smp-amts">${SMP_AMTS.map(a=>`<button class="chip ${+smp.amt===a?'on':''}" data-amt="${a}">$${a.toLocaleString('en-US')}</button>`).join('')}</div>
    <label class="smp-in"><span>$</span><input id="s_amt" inputmode="decimal" value="${esc(smp.amt)}" aria-label="Amount in dollars"></label>
    <div class="smp-opt"><div class="smp-ol">🛡️ ${term('stop','Safety net')}<small>Sell by itself if the price falls this much</small></div>
      <div class="seg sm">${SMP_SL.map(v=>`<button data-sl="${v}" class="${smp.sl===v?'on':''}">${v?'−'+v+'%':'Off'}</button>`).join('')}</div></div>
    <div class="smp-opt"><div class="smp-ol">🎯 ${term('target','Take profit')}<small>Sell by itself after it rises this much</small></div>
      <div class="seg sm">${SMP_TP.map(v=>`<button data-tp="${v}" class="${smp.tp===v?'on':''}">${v?'+'+v+'%':'Off'}</button>`).join('')}</div></div>`
    :`<div id="s_sellbody"></div>`}
    <div class="smp-sum" id="s_sum"></div>
    <button class="btn big ${buy?'buy':'sell'}" id="s_go"></button>
    <div id="t_ban" style="display:flex;flex-direction:column;gap:8px"></div>
    <div class="muted smp-foot">Want limit prices, ${term('short','short selling')} or sizing by risk? <a href="#" data-mode="pro">Use the advanced ticket</a></div>
  </div>`;
  bindModeSw(el);
  el.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{tk.side=b.dataset.side;buildTicket()});
  el.querySelectorAll('[data-amt]').forEach(b=>b.onclick=()=>{smp.amt=b.dataset.amt;buildTicket()});
  el.querySelectorAll('[data-sl]').forEach(b=>b.onclick=()=>{smp.sl=+b.dataset.sl;buildTicket()});
  el.querySelectorAll('[data-tp]').forEach(b=>b.onclick=()=>{smp.tp=+b.dataset.tp;buildTicket()});
  const ai=el.querySelector('#s_amt');if(ai)ai.addEventListener('input',()=>{smp.amt=ai.value;el.querySelectorAll('[data-amt]').forEach(b=>b.classList.toggle('on',+b.dataset.amt===num(ai.value)));updSimple()});
  el.querySelector('#s_go').onclick=sendSimple;
  updSimple()}
/* what the order will be, from the current price */
function smpPlan(){const s=S.sel,l=lastPx(s),buy=tk.side==='buy',p=S.positions[s];
  if(buy){const amt=num(smp.amt)||0;const q=l?Math.floor(amt/l):0;
    const sl=smp.sl&&l?Math.round(l*(1-smp.sl/100)*100)/100:null,tp=smp.tp&&l?Math.round(l*(1+smp.tp/100)*100)/100:null;
    return{buy,l,amt,q,cost:q*(l||0),sl,tp,loss:sl?q*(l-sl):null,gain:tp?q*(tp-l):null}}
  const own=p&&p.qty>0?p.qty:0;const q=own?(smp.part==='half'?Math.max(1,Math.floor(own/2)):own):0;
  return{buy,l,own,q,short:p&&p.qty<0,pl:own&&l?(l-p.avg)*q:null,val:l?q*l:null}}
function updSimple(){const el=document.getElementById('ticket');if(!el||!el.querySelector('.smp'))return;const s=S.sel,name=coName(s),q=Q[s]||{},P=smpPlan();
  const co=document.getElementById('s_co');if(co)co.innerHTML=`${logo(s,30)}<div><b>${esc(name)}</b><span class="muted"> ${name!==s?s:''}</span><div class="muted" style="font-size:12px">${P.l?`${$(P.l)} a share · <span class="${cls(q.dp)}">${pct(q.dp)} today</span>`:'No price yet'}</div></div>`;
  const go=document.getElementById('s_go'),sum=document.getElementById('s_sum');let ok=false,txt='',btn='';
  if(P.buy){
    if(!P.l){txt='Waiting for a price for '+esc(s)+'.';btn='Buy'}
    else if(P.amt<=0){txt='Choose an amount.';btn='Buy'}
    else if(!P.q){txt=`One share of ${esc(name)} costs <b>${$(P.l)}</b>. Choose at least that much.`;btn='Buy'}
    else{ok=true;txt=`You get <b>${P.q} share${P.q>1?'s':''}</b> of ${esc(name)} for about <b>${$(P.cost)}</b>.`
      +(P.sl?`<div>🛡️ If it falls to <b>${$(P.sl)}</b>, it sells and you lose about <b class="down">${$(P.loss)}</b>.</div>`:`<div class="warnc">No safety net: if the price keeps falling, nothing sells for you.</div>`)
      +(P.tp?`<div>🎯 If it rises to <b>${$(P.tp)}</b>, it sells and you make about <b class="up">${$(P.gain)}</b>.</div>`:'');
      btn=`Buy ${$(P.cost)} of ${name}`}
  }else{const sb_=document.getElementById('s_sellbody');
    if(sb_){const h=P.own?`<div class="smp-q">You own <b>${P.own} share${P.own>1?'s':''}</b>. How many do you want to sell?</div><div class="seg sm" style="margin-bottom:6px"><button data-part="all" class="${smp.part==='all'?'on':''}">All ${P.own}</button>${P.own>1?`<button data-part="half" class="${smp.part==='half'?'on':''}">Half (${Math.floor(P.own/2)})</button>`:''}</div>`
        :P.short?`<div class="banner">You have a ${term('short','short position')} in ${esc(s)}. Close it from the advanced ticket or the Positions tab.</div>`
        :`<div class="banner">You don’t own ${esc(name)}. Buy first, then sell here.<div class="muted" style="margin-top:4px;font-size:12px">Selling something you don’t own is called ${term('short','short selling')}. It is in the advanced ticket.</div></div>`;
      if(sb_._h!==h){sb_.innerHTML=h;sb_._h=h;sb_.querySelectorAll('[data-part]').forEach(b=>b.onclick=()=>{smp.part=b.dataset.part;sb_._h='';updSimple()})}}
    if(P.own&&P.l){ok=true;txt=`You get about <b>${$(P.val)}</b>`+(P.pl!=null?`, a <b class="${cls(P.pl)}">${P.pl>=0?'profit':'loss'} of ${$(Math.abs(P.pl))}</b>.`:'.');btn=`Sell ${P.q} share${P.q>1?'s':''} of ${name}`}
    else btn='Sell'}
  const closed=!canExecuteNow();
  if(ok&&closed&&P.buy)txt+=`<div class="muted" style="margin-top:4px">The market is closed. Your order waits and buys at the open at ${$(P.l)} or less.</div>`;
  if(ok&&closed&&!P.buy){ok=false;txt+=`<div class="muted" style="margin-top:4px">The market is closed. You can sell from 9:30 AM to 4:00 PM New York time.</div>`}
  if(sum)sum.innerHTML=txt;if(go){go.disabled=!ok;go.textContent=btn}
  const msgs=[];const sess=session();
  if(dayInfo().lock)msgs.push(['bad','<b>Daily lock is on.</b> You hit your max daily loss. You can only sell today.']);
  if(!hasData())msgs.push(['acc','<b>No live prices yet.</b> Connect a free Alpaca account in <a href="#ajustes">Settings</a> to see real prices.']);
  else if(sess.k!=='open')msgs.push(['',`<b>${sess.t}.</b> US stocks trade 9:30 AM–4:00 PM New York time.`]);
  const b=document.getElementById('t_ban');if(b){const h=msgs.map(([c,t])=>`<div class="banner ${c}">${t}</div>`).join('');if(b._h!==h){b.innerHTML=h;b._h=h}}}
function sendSimple(){const s=S.sel,P=smpPlan();if(!P.q)return;
  if(P.buy){const kids=[];if(P.sl)kids.push({side:'sell',type:'stp',stop:P.sl});if(P.tp)kids.push({side:'sell',type:'lmt',limit:P.tp});
    const o={sym:s,side:'buy',qty:P.q,estilo:S.settings.estiloPadrao,tag:'simple'};
    if(canExecuteNow())o.type='mkt';else{o.type='lmt';o.limit=Math.round(P.l*100)/100}
    if(submit(o,kids)&&isPhone())sheet()}
  else{if(smp.part==='all')flatten(s,'simple');else if(submit({sym:s,side:'sell',type:'mkt',qty:P.q,reduceOnly:true,tag:'simple'})&&isPhone())sheet()}}

/* ---------- one-line explanations: tap a dotted word ---------- */
const GLOSS={
  stop:['Stop loss','An order that sells by itself if the price falls to a level you choose, so a small loss can’t become a big one.'],
  target:['Take profit (target)','An order that sells by itself when the price reaches your goal, locking in the gain.'],
  short:['Short selling','Selling shares you borrowed, hoping to buy them back cheaper. You profit if the price falls, and lose if it rises.'],
  long:['Long','You own the shares and profit if the price goes up.'],
  rsi:['RSI','Relative Strength Index, 0 to 100: above 70 the stock rose fast (maybe stretched), below 30 it fell fast.'],
  ma:['Moving average','The average price of the last N bars, drawn as a line. Price above it often means an uptrend.'],
  vwap:['VWAP','The average price paid today, weighted by volume. Big traders use it as the day’s “fair” price.'],
  mkt:['Market order','Buy or sell right now at the best price available.'],
  lmt:['Limit order','Buy only at this price or lower (sell only at this price or higher). It may never fill.'],
  stp:['Stop order','Waits until the price touches your stop, then becomes a market order.'],
  oco:['OCO (one cancels the other)','A stop loss and a target together: when one fills, the other is canceled.'],
  tif:['Time in force','How long the order stays working: until today’s close (Day) or until you cancel it (GTC).'],
  rr:['Risk/reward','How much you can win for each $1 you risk. 1 : 2 means you risk $1 to make $2.'],
  bp:['Buying power','How much you can still buy, counting the margin (borrowed money) your account allows.'],
  equity:['Equity','What your account is worth now: cash plus your positions at today’s prices.'],
  daypl:['Day P&L','Profit and loss today, closed and open trades together.'],
  openpl:['Open P&L','Profit or loss on positions you still hold. It is not real until you sell.'],
  risk:['Risk per trade','How much you lose if the stop is hit. Pros risk 1–2% of the account per trade.'],
  swing:['Swing trade','A trade you hold for days or weeks to catch a bigger move.'],
  day:['Day trade','A trade you open and close on the same day.'],
  margin:['Margin','Money the broker lends you to buy more than your cash. It multiplies gains and losses.'],
  slippage:['Slippage','The difference between the price you expected and the price you got.'],
  pdt:['Pattern day trader rule','A US rule: accounts under $25,000 can’t make more than 3 day trades in 5 days.']};
const term=(k,label)=>GLOSS[k]?`<span class="term" data-term="${k}" tabindex="0" role="button">${label||GLOSS[k][0]}</span>`:(label||k);
let tipEl=null;
function tipClose(){if(tipEl){tipEl.remove();tipEl=null}}
function tipShow(t){tipClose();const g=GLOSS[t.dataset.term];if(!g)return;tipEl=document.createElement('div');tipEl.className='tip-pop';tipEl.innerHTML=`<b>${esc(g[0])}</b>${esc(g[1])}`;document.body.appendChild(tipEl);
  const r=t.getBoundingClientRect(),w=tipEl.offsetWidth,h=tipEl.offsetHeight;let x=Math.min(Math.max(8,r.left+r.width/2-w/2),innerWidth-w-8),y=r.bottom+8;if(y+h>innerHeight-8)y=r.top-h-8;tipEl.style.left=x+'px';tipEl.style.top=Math.max(8,y)+'px';tipEl._at=Date.now()}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('.term');if(t){e.preventDefault();e.stopPropagation();if(tipEl&&tipEl._t===t)return tipClose();tipShow(t);tipEl._t=t;return}if(tipEl&&!e.target.closest('.tip-pop'))tipClose()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')tipClose();const t=e.target.closest&&e.target.closest('.term');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();tipShow(t);tipEl._t=t}});
addEventListener('scroll',()=>{if(tipEl&&Date.now()-tipEl._at>400)tipClose()},true);addEventListener('resize',tipClose);
