'use strict';
/* ---------- Trade screen bottom panel: send order, positions/orders/alerts tabs, modify, protect ---------- */
function sendTicket(){const s=S.sel,t=tk.type,q=parseInt(tk.qty)||0;const buy=tk.side==='buy';
  const cs=chkState();if(cs&&!cs.ok)return toast('Finish the pre-trade checklist',cs.items.filter(i=>!i[2]).map(i=>i[1]).join(' · '),'warn');
  const o={sym:s,side:tk.side,type:t,qty:q,tif:tk.tif,estilo:tk.estilo||S.settings.estiloPadrao};
  if(t==='lmt'||t==='stplmt')o.limit=num(tk.limit);if(t==='stp'||t==='stplmt')o.stop=num(tk.stop);
  const kids=[];
  if(tk.bracket){const sl=num(tk.sl),tp=num(tk.tp),ref=refPrice();
    if(sl){if(ref&&(buy?sl>=ref:sl<=ref))return toast('Invalid stop loss',`It must be ${buy?'below':'above'} the entry.`,'down');kids.push({side:buy?'sell':'buy',type:'stp',stop:sl})}
    if(tp){if(ref&&(buy?tp<=ref:tp>=ref))return toast('Invalid target',`It must be ${buy?'above':'below'} the entry.`,'down');kids.push({side:buy?'sell':'buy',type:'lmt',limit:tp})}}
  if(submit(o,kids)){if(isPhone())sheet();tk.qty='';tkChk=new Set();const i=document.getElementById('t_qty');if(i)i.value='';updTicket()}}
function renderBottom(){const tb=document.getElementById('btabs');if(!tb)return;if(uiMode()==='simple'&&btab!=='posicoes'&&btab!=='ordens')btab='posicoes';
  const openO=S.orders.filter(o=>o.status==='aberta'||o.status==='pendente');const today=todayNY();const fillsT=S.fills.filter(f=>ny(f.ts).date===today);const npos=Object.keys(S.positions).length;
  const T=[['posicoes',`Positions (${npos})`],['ordens',`Working orders (${openO.length})`],['exec',`Today’s fills (${fillsT.length})`],['alertas',`Alerts (${S.alerts.filter(a=>a.on).length})`],['news','News & earnings']];
  tb.innerHTML=T.map(([k,l])=>`<button class="${btab===k?'on':''}" data-t="${k}">${l}</button>`).join('')+`<div class="sp">${npos?'<button class="btn sm dangero" id="flatAll">Flatten all</button>':''}</div>`;
  tb.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{btab=b.dataset.t;renderBottom()});
  const fa=document.getElementById('flatAll');if(fa)fa.onclick=()=>modal(`<h2>Flatten all positions?</h2><div class="subt">Sends market orders to close ${npos} position(s) and cancels the orders attached to them.</div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn sell" id="ok">Flatten all</button></div>`,m=>m.querySelector('#ok').onclick=()=>{closeModal();Object.keys(S.positions).forEach(s=>flatten(s,'flatten all'))});
  const b=document.getElementById('bbody');if(btab!=='news')b.dataset.k='';
  if(btab==='posicoes'){const ps=Object.entries(S.positions);
    b.innerHTML=ps.length?`<table><thead><tr><th>Symbol</th><th>${term('long','Side')}</th><th class="n">Qty</th><th class="n">Avg price</th><th class="n">Last</th><th class="n">P&L</th><th class="n">%</th><th class="n">${term('stop','Stop')}</th><th class="n">${term('target','Target')}</th><th>Style</th><th>Time</th><th></th></tr></thead><tbody>${ps.map(([s,p])=>{const l=lastPx(s)??p.avg;const pl=(l-p.avg)*p.qty;const tr=S.trades.find(t=>t.sym===s&&!t.closeTs);const so=S.orders.find(o=>o.sym===s&&o.status==='aberta'&&o.type==='stp'&&o.reduceOnly);const to=S.orders.find(o=>o.sym===s&&o.status==='aberta'&&o.type==='lmt'&&o.reduceOnly);
      return`<tr><td style="white-space:nowrap">${logo(s,16)}<a href="#" data-sel="${s}"><b>${s}</b></a></td><td><span class="pill ${p.qty>0?'up':'down'}">${p.qty>0?'Long':'Short'}</span></td><td class="n">${Math.abs(p.qty)}</td><td class="n">${px(p.avg)}</td><td class="n">${px(l)}</td><td class="n ${cls(pl)}"><b>${s$(pl)}</b></td><td class="n ${cls(pl)}">${pct((l/p.avg-1)*100*Math.sign(p.qty))}</td><td class="n down">${so?px(so.stop):'<span class="warnc">no stop</span>'}</td><td class="n up">${to?px(to.limit):'—'}</td><td>${tr?.estilo==='swing'?'Swing':'Day'}</td><td class="muted">${dur(Date.now()-p.openTs)}</td>
      <td class="n"><button class="btn sm" data-prot="${s}">Stop/target</button> <button class="btn sm dangero" data-flat="${s}">Close</button></td></tr>`}).join('')}</tbody></table>`:(uiMode()==='simple'?emptyNext('You don’t own any stock yet','Pick a company and buy a small amount, like $100.',true):`<div class="empty"><b>No open positions</b>Sitting out is a decision too.</div>`);
    if(ps.length)b.insertAdjacentHTML('beforeend',`<div class="mcards">${ps.map(([s,p])=>{const l=lastPx(s)??p.avg;const pl=(l-p.avg)*p.qty;const st=S.orders.find(o=>o.sym===s&&o.reduceOnly&&o.type==='stp'&&(o.status==='aberta'||o.status==='pendente')),tg=S.orders.find(o=>o.sym===s&&o.reduceOnly&&o.type==='lmt'&&(o.status==='aberta'||o.status==='pendente'));
      return`<div class="mcard"><div class="mc1">${logo(s,22)}<a href="#" data-sel="${s}"><b>${s}</b></a><span class="pill ${p.qty>0?'up':'down'}">${p.qty>0?'Long':'Short'} ${Math.abs(p.qty)}</span><span class="mcpl ${cls(pl)}"><b>${s$(pl)}</b><small>${pct((l/p.avg-1)*100*Math.sign(p.qty))}</small></span></div>
      <div class="mc2"><span>Avg <b>${px(p.avg)}</b></span><span>Last <b>${px(l)}</b></span><span>Stop <b class="down">${st?px(st.stop):'—'}</b></span><span>Target <b class="up">${tg?px(tg.limit):'—'}</b></span></div>
      <div class="mc3"><button class="btn sm" data-prot="${s}">Stop/target</button><button class="btn sm dangero" data-flat="${s}">Close</button></div></div>`}).join('')}</div>`);
    b.querySelectorAll('[data-flat]').forEach(x=>x.onclick=()=>flatten(x.dataset.flat));b.querySelectorAll('[data-prot]').forEach(x=>x.onclick=()=>protect(x.dataset.prot));
  }else if(btab==='ordens'){
    b.innerHTML=openO.length?`<table><thead><tr><th>Time</th><th>Symbol</th><th>Side</th><th>Type</th><th class="n">Qty</th><th class="n">Limit</th><th class="n">Stop</th><th>TIF</th><th>Status</th><th></th></tr></thead><tbody>${openO.sort((a,c)=>c.createdAt-a.createdAt).map(o=>`<tr><td class="muted">${tBR(o.createdAt)}</td><td><b>${o.sym}</b></td><td class="${o.side==='buy'?'up':'down'}">${o.side==='buy'?'Buy':'Sell'}</td><td>${TYPE[o.type]}${o.reduceOnly?' <span class="pill" style="font-size:10px">'+(o.type==='stp'?'stop loss':'target')+'</span>':''}</td><td class="n">${o.qty}</td><td class="n">${px(o.limit)}</td><td class="n">${px(o.stop)}${o.triggered?' ✓':''}</td><td>${o.tif==='gtc'?'GTC':'Day'}</td><td>${STATUSL[o.status]}</td><td class="n"><button class="btn sm" data-mod="${o.id}">Modify</button> <button class="btn sm dangero" data-cxl="${o.id}">Cancel</button></td></tr>`).join('')}</tbody></table>`:`<div class="empty"><b>No working orders</b></div>`;
    if(openO.length)b.insertAdjacentHTML('beforeend',`<div class="mcards">${openO.map(o=>`<div class="mcard"><div class="mc1"><b>${o.sym}</b><span class="pill ${o.side==='buy'?'up':'down'}">${o.side==='buy'?'Buy':'Sell'} ${o.qty}</span><span class="muted">${esc(TYPE[o.type]||o.type)}</span><span class="mcpl">${o.limit?'<b>'+px(o.limit)+'</b>':''}${o.stop?'<small>stop '+px(o.stop)+'</small>':''}</span></div>
      <div class="mc3"><span class="muted" style="flex:1;font-size:11.5px">${tBR(o.createdAt)} · ${o.tif==='gtc'?'GTC':'Day'}</span><button class="btn sm" data-mod="${o.id}">Modify</button><button class="btn sm dangero" data-cxl="${o.id}">Cancel</button></div></div>`).join('')}</div>`);
    b.querySelectorAll('[data-cxl]').forEach(x=>x.onclick=()=>cancelOrder(x.dataset.cxl));b.querySelectorAll('[data-mod]').forEach(x=>x.onclick=()=>modifyOrder(x.dataset.mod));
  }else if(btab==='exec'){
    b.innerHTML=fillsT.length?`<table><thead><tr><th>Time (ET)</th><th>Symbol</th><th>Side</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Value</th><th class="n">Fee</th><th class="n">P&L</th></tr></thead><tbody>${[...fillsT].reverse().map(f=>`<tr><td class="muted">${ny(f.ts).hh}</td><td><b>${f.sym}</b></td><td class="${f.side==='buy'?'up':'down'}">${f.side==='buy'?'Buy':'Sell'}</td><td class="n">${f.qty}</td><td class="n">${px(f.px)}</td><td class="n">${$(f.qty*f.px)}</td><td class="n">${$(f.fee)}</td><td class="n ${cls(f.realized)}">${f.realized?s$(f.realized-f.fee):'—'}</td></tr>`).join('')}</tbody></table>`:`<div class="empty"><b>No fills today</b></div>`;
  }else if(btab==='news'){const s=S.sel,c=NEWS[s];
    if(!c){if(b.dataset.k!=='load'+s){b.dataset.k='load'+s;b.innerHTML='<div class="empty">Loading news…</div>'}loadNews(s).then(()=>{if(btab==='news'&&S.sel===s&&curView==='operar'){renderBottom();updTicket();renderQHead()}})}
    else{const k=s+c.at;if(b.dataset.k!==k){b.dataset.k=k;b.innerHTML=newsHTML(s,c)}}return
  }else{const al=S.alerts.slice().reverse();
    b.innerHTML=al.length?`<table><thead><tr><th>Symbol</th><th>Condition</th><th class="n">Price</th><th>Status</th><th></th></tr></thead><tbody>${al.map(a=>`<tr><td><b>${a.sym}</b></td><td>${a.cond==='acima'?'Rises to':'Falls to'}</td><td class="n">${px(a.px)}</td><td>${a.on?'<span class="pill acc">Active</span>':'<span class="pill">Triggered '+(a.hitAt?tBR(a.hitAt):'')+'</span>'}</td><td class="n"><button class="btn sm dangero" data-da="${a.id}">Remove</button></td></tr>`).join('')}</tbody></table>`:`<div class="empty"><b>No alerts</b>Use “+ Alert” above the chart.</div>`;
    b.querySelectorAll('[data-da]').forEach(x=>x.onclick=()=>{S.alerts=S.alerts.filter(a=>a.id!==x.dataset.da);save();renderBottom()})}
  b.querySelectorAll('[data-sel]').forEach(x=>x.onclick=e=>{e.preventDefault();selectSym(x.dataset.sel);V.operar(document.getElementById('view'))});
}
function manualPrice(s){const q=Q[s]||{};if(S.settings.broker==='league')return toast('Manual prices are off in the League','Everyone trades on live quotes, so results are fair.','warn');
  modal(`<h2>Manual price · ${s}</h2><div class="subt">For when there’s no live data: type the price you see on a trusted source. Working orders react to this price.</div>
  <div class="fgrid"><label class="f">Last price ($)<input name="p" inputmode="decimal" value="${q.last??''}"></label><label class="f">Previous close (optional)<input name="pc" inputmode="decimal" value="${q.pc??''}"><span class="hint">Used for the day’s change</span></label></div>
  <div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ok">Apply</button></div>`,m=>m.querySelector('#ok').onclick=()=>{const p=num(val(m,'p')),pc=num(val(m,'pc'));if(!p)return toast('Enter a price');Q[s]=Q[s]||{};if(pc)Q[s].pc=pc;closeModal();onTick(s,p,Date.now(),'manual')})}
function addAlert(s){const l=lastPx(s);
  modal(`<h2>New alert · ${s}</h2><div class="subt">Plays a sound and shows a notice when the price gets there (while the app is open).</div>
  <div class="fgrid"><label class="f">When price<select name="c"><option value="acima">rises to</option><option value="abaixo">falls to</option></select></label><label class="f">Price ($)<input name="p" inputmode="decimal" value="${l?l.toFixed(2):''}"></label></div>
  <div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ok">Create alert</button></div>`,m=>m.querySelector('#ok').onclick=()=>{const p=num(val(m,'p'));if(!p)return;const c=val(m,'c');S.alerts.push({id:uid(),sym:s,cond:c,px:p,on:true,createdAt:Date.now()});save();syncSubs();closeModal();btab='alertas';renderBottom();toast('Alert created',`${s} ${c==='acima'?'≥':'≤'} ${$(p)}`)})}
function stopWidened(sym,oldStop,newStop){const p=S.positions[sym];if(!p||oldStop==null||newStop==null)return false;return p.qty>0?newStop<oldStop:newStop>oldStop}
function modifyOrder(id){const o=S.orders.find(x=>x.id===id);
  modal(`<h2>Modify order · ${o.sym}</h2><div class="subt">${o.side==='buy'?'Buy':'Sell'} · ${TYPE[o.type]}</div><div class="fgrid">
   <label class="f">Quantity<input name="q" inputmode="numeric" value="${o.qty}"></label>
   ${o.type==='lmt'||o.type==='stplmt'?`<label class="f">Limit<input name="l" inputmode="decimal" value="${o.limit}"></label>`:''}
   ${o.type==='stp'||o.type==='stplmt'?`<label class="f">Stop<input name="s" inputmode="decimal" value="${o.stop}"></label>`:''}</div>
   <div id="w"></div><div class="acts"><button class="btn" onclick="closeModal()">Back</button><button class="btn pri" id="ok">Save</button></div>`,m=>{
   m.addEventListener('input',()=>{const s=num(val(m,'s'));m.querySelector('#w').innerHTML=o.reduceOnly&&o.type==='stp'&&stopWidened(o.sym,o.stop,s)?'<div class="banner" style="margin-top:10px">You’re <b>widening your stop</b>. That raises your loss above the plan.</div>':''});
   m.querySelector('#ok').onclick=()=>{const q=parseInt(val(m,'q'));if(q>0)o.qty=q;const l=num(val(m,'l'));if(l)o.limit=l;const s=num(val(m,'s'));
     if(s&&o.reduceOnly&&o.type==='stp'&&stopWidened(o.sym,o.stop,s)){const tr=S.trades.find(t=>t.sym===o.sym&&!t.closeTs);if(tr)tr.stopMoves=(tr.stopMoves||0)+1}
     if(isAlp()){closeModal();return alpReplace(o,{qty:q>0?q:null,limit:l||null,stop:s||null})}
     if(s)o.stop=s;
     o.modifiedAt=Date.now();save();closeModal();processOrders(o.sym);scheduleUI();toast('Order modified')}})}
function protect(s){const p=S.positions[s];const buy=p.qty>0;const so=S.orders.find(o=>o.sym===s&&o.status==='aberta'&&o.type==='stp'&&o.reduceOnly);const to=S.orders.find(o=>o.sym===s&&o.status==='aberta'&&o.type==='lmt'&&o.reduceOnly);
  modal(`<h2>Stop & target · ${s}</h2><div class="subt">${buy?'Long':'Short'} ${Math.abs(p.qty)} at ${$(p.avg)}. Both orders are linked (OCO): when one fills, the other is canceled.</div>
  <div class="fgrid"><label class="f">Stop loss<input name="sl" inputmode="decimal" value="${so?so.stop:''}"></label><label class="f">Target<input name="tp" inputmode="decimal" value="${to?to.limit:''}"></label></div><div id="w"></div>
  <div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ok">Save</button></div>`,m=>{
   m.addEventListener('input',()=>{const sl=num(val(m,'sl'));m.querySelector('#w').innerHTML=so&&stopWidened(s,so.stop,sl)?'<div class="banner" style="margin-top:10px">You’re <b>widening your stop</b>. That raises your loss above the plan.</div>':''});
   m.querySelector('#ok').onclick=()=>{const sl=num(val(m,'sl')),tp=num(val(m,'tp'));const l=lastPx(s);
    if(sl&&l&&(buy?sl>=l:sl<=l))return toast('Stop on the wrong side',`With price at ${$(l)}, the stop would fill immediately.`,'down');
    const tr=S.trades.find(t=>t.sym===s&&!t.closeTs);if(so&&tr&&stopWidened(s,so.stop,sl))tr.stopMoves=(tr.stopMoves||0)+1;
    if(isAlp()){if(tr){if(sl&&tr.stopPlan==null)tr.stopPlan=sl;if(tp&&tr.alvoPlan==null)tr.alvoPlan=tp}closeModal();return alpProtect(s,sl,tp)}
    const g=uid();[so,to].forEach(o=>{if(o){o.status='cancelada';o.reason='Replaced'}});
    const base={sym:s,qty:Math.abs(p.qty),side:buy?'sell':'buy',reduceOnly:true,tif:'gtc',oco:g,parent:g,status:'aberta',createdAt:Date.now()};
    if(sl)S.orders.push({...base,id:uid(),type:'stp',stop:sl});if(tp)S.orders.push({...base,id:uid(),type:'lmt',limit:tp});
    if(tr){if(sl&&tr.stopPlan==null)tr.stopPlan=sl;if(tp&&tr.alvoPlan==null)tr.alvoPlan=tp}
    save();closeModal();processOrders(s);scheduleUI();toast('Protection updated')}})}
document.addEventListener('keydown',e=>{if(document.getElementById('scrim').classList.contains('on')){if(e.key==='Escape')closeModal();return}
  if(e.target.matches('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey||curView!=='operar')return;const k=e.key.toLowerCase();
  if(k==='b'||k==='s'){tk.side=k==='b'?'buy':'sell';buildTicket();document.getElementById('t_qty').focus();e.preventDefault()}
  else if(k==='z'&&S.positions[S.sel])flatten(S.sel);else if(k==='/'){symq.focus();e.preventDefault()}});

