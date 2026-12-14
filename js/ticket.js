'use strict';
/* ---------- order ticket (Trade screen): build, live preview ---------- */
function buildTicket(){const el=document.getElementById('ticket');if(!el)return;const s=S.sel;if(uiMode()==='simple')return buildSimple(el);
  el.innerHTML=`<h4>Order ticket · ${s} ${modeSw()}<button class="shx" onclick="sheet()" aria-label="Close">✕</button><span class="kbds"><span class="kbd">B</span> <span class="kbd">S</span> <span class="kbd">Z</span></span></h4>
  <div class="side-tg"><button class="buy ${tk.side==='buy'?'on':''}" data-side="buy">Buy</button><button class="sell ${tk.side==='sell'?'on':''}" data-side="sell">Sell</button></div>
  <div class="tk-body">
    <div class="f2"><label class="f">${term('mkt','Order type')}<select id="t_type">${Object.entries(TYPE).map(([k,l])=>`<option value="${k}" ${tk.type===k?'selected':''}>${l}</option>`).join('')}</select></label>
    <label class="f">${term('swing','Style')}<select id="t_est"><option value="day" ${tk.estilo==='day'?'selected':''}>Day trade</option><option value="swing" ${tk.estilo==='swing'?'selected':''}>Swing</option></select></label></div>
    <div class="f2"><label class="f" id="l_stop">${term('stp','Stop price')}<input id="t_stop" inputmode="decimal" value="${esc(tk.stop)}"></label><label class="f" id="l_lim">${term('lmt','Limit price')}<div class="inrow"><input id="t_lim" inputmode="decimal" value="${esc(tk.limit)}"><button class="btn sm" id="t_last" title="Use last price">Last</button></div></label></div>
    <label class="f">Quantity<div class="inrow"><input id="t_qty" inputmode="numeric" value="${esc(tk.qty)}"><button class="btn sm" id="t_risk" title="Sizes the position from your risk per trade and the stop loss">Size by risk</button></div></label>
    <label class="chkl"><input type="checkbox" id="t_br" ${tk.bracket?'checked':''}> <span>Attach stop loss & target (${term('oco','OCO')})</span></label>
    <div class="f2" id="brk"><label class="f">${term('stop','Stop loss')}<input id="t_sl" inputmode="decimal" value="${esc(tk.sl)}"></label><label class="f">${term('target','Target')}<input id="t_tp" inputmode="decimal" value="${esc(tk.tp)}"></label></div>
    <label class="f">${term('tif','Time in force')}<select id="t_tif"><option value="dia" ${tk.tif==='dia'?'selected':''}>Day (expires 4:00 PM ET)</option><option value="gtc" ${tk.tif==='gtc'?'selected':''}>Good till canceled (GTC)</option></select></label>
    <div class="box" id="t_prev"></div>
    <div id="t_chk"></div>
    <button class="btn big" id="t_go"></button>
    <div style="display:flex;gap:6px"><button class="btn sm" style="flex:1" id="t_flat">Close ${s}</button><button class="btn sm" style="flex:1" id="t_cxl">Cancel ${s} orders</button></div>
    <div id="t_ban" style="display:flex;flex-direction:column;gap:8px"></div>
  </div>`;
  bindModeSw(el);el.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{tk.side=b.dataset.side;buildTicket()});
  const bind=(id,k,ev='input')=>{const i=document.getElementById(id);i.addEventListener(ev,()=>{tk[k]=i.type==='checkbox'?i.checked:i.value;if(id==='t_type'||id==='t_br')buildTicket();else updTicket()})};
  bind('t_type','type','change');bind('t_est','estilo','change');bind('t_stop','stop');bind('t_lim','limit');bind('t_qty','qty');bind('t_br','bracket','change');bind('t_sl','sl');bind('t_tp','tp');bind('t_tif','tif','change');
  document.getElementById('t_last').onclick=()=>{const l=lastPx(s);if(l){tk.limit=l.toFixed(2);document.getElementById('t_lim').value=tk.limit;updTicket()}else toast('No quote','Enter a manual price.','warn')};
  document.getElementById('t_risk').onclick=()=>{const ref=refPrice();const sl=num(tk.bracket?tk.sl:null);if(!ref||!sl||sl===ref)return toast('Set the stop loss first','Size comes from the distance between entry and stop.','warn');const r=S.settings.capital*S.settings.riscoPct/100;let q=Math.floor(r/Math.abs(ref-sl));const bpq=Math.floor(acct().bp/ref);if(q>bpq){q=bpq;toast('Size capped by buying power',`Risk-based size would be ${Math.floor(r/Math.abs(ref-sl))} shares, but only ${bpq} fit. A stop this tight needs more capital than you have.`,'warn')}tk.qty=String(q);document.getElementById('t_qty').value=q;updTicket()};
  document.getElementById('t_go').onclick=sendTicket;
  document.getElementById('t_flat').onclick=()=>S.positions[s]?flatten(s):toast('No position in '+s);
  document.getElementById('t_cxl').onclick=()=>{const os=S.orders.filter(o=>o.sym===s&&(o.status==='aberta'||o.status==='pendente'));os.forEach(o=>cancelOrder(o.id,true));toast(os.length?`${os.length} order(s) canceled`:'No working orders in '+s)};
  updTicket()}
function refPrice(){const t=tk.type;return num(t==='lmt'||t==='stplmt'?tk.limit:t==='stp'?tk.stop:null)||lastPx(S.sel)}
function updTicket(){if(uiMode()==='simple')return updSimple();const el=document.getElementById('t_prev');if(!el)return;const s=S.sel,t=tk.type;
  document.getElementById('l_stop').style.display=(t==='stp'||t==='stplmt')?'':'none';document.getElementById('l_lim').style.display=(t==='lmt'||t==='stplmt')?'':'none';
  document.getElementById('brk').style.display=tk.bracket?'':'none';
  const q=parseInt(tk.qty)||0,ref=refPrice(),sl=num(tk.sl),tp=num(tk.tp),buy=tk.side==='buy';
  const riskU=S.settings.capital*S.settings.riscoPct/100;let risk=null,rew=null,warn='';
  if(tk.bracket&&ref&&sl){if(buy?sl>=ref:sl<=ref)warn=`Stop loss must be ${buy?'below':'above'} the entry.`;else risk=Math.abs(ref-sl)*q}
  if(tk.bracket&&ref&&tp){if(buy?tp<=ref:tp>=ref)warn=warn||`Target must be ${buy?'above':'below'} the entry.`;else rew=Math.abs(tp-ref)*q}
  const rr=risk&&rew?rew/risk:null;const a=acct();
  el.innerHTML=`<div class="kv"><span>Reference price</span><b>${ref?$(ref):'—'}</b></div><div class="kv"><span>Order value</span><b>${q&&ref?$(q*ref):'—'}</b></div>
   <div class="kv"><span>${term('risk','Risk to stop')}</span><b class="${risk>riskU*1.05?'down':''}">${risk!=null&&q?$(risk)+' ('+n2(risk/a.eq*100,2)+'%)':'—'}</b></div>
   <div class="kv"><span>Reward at target</span><b class="up">${rew!=null&&q?$(rew):'—'}</b></div><div class="kv"><span>${term('rr','Risk/reward')}</span><b class="${rr!=null&&rr<1.5?'warnc':''}">${rr?'1 : '+n2(rr,1):'—'}</b></div>
   <div class="kv"><span>${term('bp','Buying power')}</span><b>${$(a.bp)}</b></div>
   ${warn?`<div class="down" style="font-size:12px;margin-top:6px">${warn}</div>`:''}${risk>riskU*1.05&&q?`<div class="warnc" style="font-size:12px;margin-top:6px">Risk is above your default of ${$(riskU)}. Use “Size by risk”.</div>`:''}
   ${tk.bracket&&!sl?'<div class="muted" style="font-size:12px;margin-top:6px">No stop loss set.</div>':''}`;
  const go=document.getElementById('t_go');go.className='btn big '+(buy?'buy':'sell');
  go.textContent=`${buy?'Buy':'Sell'} ${q||''} ${s} · ${TYPE[t]}${(t==='lmt'||t==='stplmt')&&tk.limit?' '+tk.limit:''}`;
  const cs=chkState(),ce=document.getElementById('t_chk');
  if(ce){if(!cs){ce.innerHTML='';ce._h='';go.disabled=false}else{const n=cs.items.filter(i=>i[2]).length;
    const h=`<div class="pchk ${cs.ok?'ok':''}"><div class="ph"><b>Pre-trade checklist</b><span>${n}/${cs.items.length}</span></div>${cs.items.map(([k,l,v,auto])=>`<div class="pi ${v?'on':''} ${auto?'auto':''}" ${auto?'':`data-ck="${k}"`}><span class="bx">${v?'✓':''}</span><span>${esc(l)}${auto?' <i>auto</i>':''}</span></div>`).join('')}</div>`;if(ce._h!==h){ce.innerHTML=h;ce._h=h}
    ce.onclick=e=>{const x=e.target.closest('[data-ck]');if(!x)return;const k=x.dataset.ck;tkChk.has(k)?tkChk.delete(k):tkChk.add(k);updTicket()};
    go.disabled=!cs.ok;if(!cs.ok)go.textContent=`Check ${cs.items.length-n} more item${cs.items.length-n>1?'s':''} to ${buy?'buy':'sell'}`}}
  const sess=session();const msgs=[];
  if(dayInfo().lock)msgs.push(['bad','<b>Daily lock is on.</b> You hit your max daily loss. You can only close positions.']);
  const er=NEWS[s]?.earn;if(er?.next){const dd=Math.round((Date.parse(er.next.date)-Date.parse(todayNY()))/864e5);if(dd>=0&&dd<=7)msgs.push(['',`<b>Earnings ${dd===0?'today':dd===1?'tomorrow':'in '+dd+' days'}</b> (${er.next.date}${er.next.hour==='bmo'?', before the open':er.next.hour==='amc'?', after the close':''}). Prices can gap past your stop. Think twice before holding a swing through it.`])}
  if(!hasData())msgs.push(['acc','<b>No live data.</b> Paste a free API key in <a href="#ajustes">Settings</a>, or use “Manual price” to simulate.']);
  if(sess.k!=='open'&&!S.settings.foraHorario)msgs.push(['','<b>'+sess.t+'.</b> Limit and stop orders stay working until regular hours (9:30 AM–4:00 PM ET). To practice now, turn on “fill outside market hours” in <a href="#ajustes">Settings</a>.']);
  document.getElementById('t_ban').innerHTML=msgs.map(([c,t])=>`<div class="banner ${c}">${t}</div>`).join('')}


