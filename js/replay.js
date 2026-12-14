'use strict';
/* ---------- market replay: a past day, candle by candle, separate $10,000 account ---------- */
const RP={sym:localStorage.getItem('zenithdesk.rpSym')||'SPY',date:null,tf:'1',bars:[],i:0,play:false,speed:1,timer:null,acct:null,chart:null,cs:null,el:null,pos:null,lines:[],status:'',busy:false};
function rpAcct(){if(!RP.acct){try{RP.acct=JSON.parse(localStorage.getItem('zenithdesk.replay'))}catch(e){}if(!RP.acct||typeof RP.acct.cash!=='number')RP.acct={cash:10000,trades:[]}}return RP.acct}
const rpSave=()=>localStorage.setItem('zenithdesk.replay',JSON.stringify(rpAcct()));
function lastSessionDay(){let t=Date.now()-(nyT(Date.now())%86400<57900?864e5:0);for(let k=0;k<12;k++){const d=new Date(t).toISOString().slice(0,10);const dw=new Date(t).getUTCDay();if(dw>0&&dw<6&&!HOL.has(d)&&etMs(d,16,0)<Date.now())return d;t-=864e5}return new Date(Date.now()-864e5).toISOString().slice(0,10)}
const rpBar=()=>RP.bars[RP.i];
function rpEq(){const a=rpAcct(),b=rpBar();let u=0;if(RP.pos&&b)u=(b.c-RP.pos.entry)*RP.pos.qty*(RP.pos.dir==='long'?1:-1);return{eq:a.cash+u,u}}
async function rpLoad(){if(RP.busy)return;const sy=sym(document.getElementById('rps')?.value||RP.sym),date=document.getElementById('rpd')?.value||RP.date,tf=document.getElementById('rptf')?.value||RP.tf;
  if(!sy||!date)return;if(!alpOk()){RP.status='need';return rpUI()}
  rpStop();RP.busy=true;RP.sym=sy;RP.date=date;RP.tf=tf;localStorage.setItem('zenithdesk.rpSym',sy);RP.status=`Loading ${sy} · ${date}…`;rpUI();
  try{let bars=[],tok=null;for(let k=0;k<4;k++){const r=await fetch(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(sy)}/bars?timeframe=${tf}Min&feed=iex&adjustment=split&limit=10000&sort=asc&start=${new Date(etMs(date,9,30)).toISOString()}&end=${new Date(etMs(date,16,0)).toISOString()}${tok?'&page_token='+tok:''}`,{headers:alpHeaders()});
      if(!r.ok)throw new Error(r.status===403||r.status===401?'Alpaca refused the keys':'Alpaca error '+r.status);const j=await r.json();bars=bars.concat(j.bars||[]);tok=j.next_page_token;if(!tok)break}
    RP.bars=bars.map(b=>{const ms=Date.parse(b.t);return{ms,time:nyT(ms),o:b.o,h:b.h,l:b.l,c:b.c,v:b.v}});
    if(RP.bars.length<5){RP.status=`No IEX data for ${sy} on ${date}. Pick another day (markets were closed?) or a more liquid stock.`;RP.bars=[]}
    else{RP.i=Math.min(4,RP.bars.length-1);RP.pos=null;RP.status=''}
  }catch(e){RP.status=e.message;RP.bars=[]}RP.busy=false;rpDraw();rpUI()}
function rpDraw(){const box=document.getElementById('rpc');if(!box)return;if(RP.chart){try{RP.chart.remove()}catch(e){}RP.chart=null}if(!RP.bars.length){box.innerHTML=`<div class="nochart">${RP.status==='need'?'':'Pick a stock and a day, then press Load.'}</div>`;return}
  loadLWC().then(L=>{box.innerHTML='';const ch=L.createChart(box,{autoSize:true,...touchOpts(),layout:{background:{type:'solid',color:'#0a0e13'},textColor:'#a3b1c2',fontSize:11},grid:{vertLines:{color:'rgba(31,41,51,.6)'},horzLines:{color:'rgba(31,41,51,.6)'}},rightPriceScale:{borderColor:'#1f2933'},timeScale:{borderColor:'#1f2933',timeVisible:true,secondsVisible:false,rightOffset:8},crosshair:{mode:0}});
    RP.cs=ch.addCandlestickSeries({upColor:'#2fd18f',downColor:'#f2685b',borderVisible:false,wickUpColor:'#2fd18f',wickDownColor:'#f2685b'});RP.chart=ch;RP.el=box;
    RP.cs.setData(RP.bars.slice(0,RP.i+1).map(b=>({time:b.time,open:b.o,high:b.h,low:b.l,close:b.c})));rpLines();rpMarkers()})}
function rpLines(){if(!RP.cs)return;RP.lines.forEach(l=>{try{RP.cs.removePriceLine(l)}catch(e){}});RP.lines=[];const P=RP.pos;if(!P)return;
  const add=(price,color,title)=>price>0&&RP.lines.push(RP.cs.createPriceLine({price,color,lineWidth:1,lineStyle:2,axisLabelVisible:true,title}));
  add(P.entry,'#5aa6ff',(P.dir==='long'?'Long ':'Short ')+P.qty);add(P.stop,'#f2685b','Stop');add(P.target,'#2fd18f','Target')}
function rpMarkers(){if(!RP.cs)return;const T=rpAcct().trades.filter(t=>t.sym===RP.sym&&t.date===RP.date);const mk=[];
  T.forEach(t=>{mk.push({time:t.openT,position:t.dir==='long'?'belowBar':'aboveBar',color:'#5aa6ff',shape:t.dir==='long'?'arrowUp':'arrowDown',text:(t.dir==='long'?'Buy ':'Short ')+t.qty});mk.push({time:t.closeT,position:t.dir==='long'?'aboveBar':'belowBar',color:t.pl>=0?'#2fd18f':'#f2685b',shape:'circle',text:s$(t.pl)})});
  if(RP.pos)mk.push({time:RP.pos.openT,position:RP.pos.dir==='long'?'belowBar':'aboveBar',color:'#5aa6ff',shape:RP.pos.dir==='long'?'arrowUp':'arrowDown',text:'Open'});
  mk.sort((a,b)=>a.time-b.time);try{RP.cs.setMarkers(mk.filter(m=>m.time<=rpBar().time))}catch(e){}}
function rpClose(px0,why){const P=RP.pos;if(!P)return;const b=rpBar();const exit=+px0.toFixed(2);const pl=+((exit-P.entry)*P.qty*(P.dir==='long'?1:-1)).toFixed(2);const a=rpAcct();a.cash=+(a.cash+pl).toFixed(2);
  let adj=0;if(a.cash<FLOOR){adj=+(FLOOR-a.cash).toFixed(2);a.cash=FLOOR}
  a.trades.push({id:uid(),sym:RP.sym,date:RP.date,dir:P.dir,qty:P.qty,entry:P.entry,exit,pl:pl+adj,openT:P.openT,closeT:b.time,why});if(a.trades.length>500)a.trades=a.trades.slice(-500);RP.pos=null;rpSave();
  toast(`Replay ${why||'exit'}: ${RP.sym}`,`${s$(pl+adj)}${adj?' (floor at $'+FLOOR+')':''}`,pl>=0?'':'down');rpLines();rpMarkers()}
function rpOrder(side){const b=rpBar();if(!b)return;const P=RP.pos;
  if(P){if((side==='buy')===(P.dir==='short'))return rpClose(b.c+(side==='buy'?.01:-.01),'manual exit');return toast('One position at a time in replay','Close it first.','warn')}
  const qty=parseInt(document.getElementById('rpq')?.value)||0;if(qty<1)return toast('Enter a quantity','','warn');
  const {eq}=rpEq();if(eq<=FLOOR+100)return toast('Equity floor','Reset the replay account to keep practicing.','down');
  const entry=+(b.c+(side==='buy'?.01:-.01)).toFixed(2);if(qty*entry>eq*2+1e-6)return toast('Not enough buying power',`2x leverage: up to ${$(eq*2)} (needs ${$(qty*entry)})`,'down');
  const stop=num(document.getElementById('rpst')?.value)||null,target=num(document.getElementById('rptg')?.value)||null;
  if(stop&&(side==='buy'?stop>=entry:stop<=entry))return toast('Stop is on the wrong side of the price','','warn');
  if(target&&(side==='buy'?target<=entry:target>=entry))return toast('Target is on the wrong side of the price','','warn');
  RP.pos={dir:side==='buy'?'long':'short',qty,entry,stop,target,openT:b.time};rpLines();rpMarkers();rpUI()}
function rpStep(){if(RP.i>=RP.bars.length-1){rpStop();if(RP.pos)rpClose(rpBar().c,'end of day');RP.status='End of the session. Load another day to keep practicing.';return rpUI()}
  RP.i++;const b=rpBar();try{RP.cs&&RP.cs.update({time:b.time,open:b.o,high:b.h,low:b.l,close:b.c})}catch(e){}
  const P=RP.pos;if(P){const L=P.dir==='long';
    if(P.stop&&(L?b.l<=P.stop:b.h>=P.stop))rpClose(L?Math.min(b.o,P.stop)-.01:Math.max(b.o,P.stop)+.01,'stop');
    else if(P.target&&(L?b.h>=P.target:b.l<=P.target))rpClose(L?Math.max(b.o,P.target):Math.min(b.o,P.target),'target');
    else if(rpEq().eq<=FLOOR)rpClose(b.c,'margin call')}
  if(b.ms>=etMs(RP.date,15,55)&&RP.pos)rpClose(b.c,'3:55 PM auto-close');
  rpMarkers();rpUI()}
function rpStart(){rpStop();if(!RP.bars.length)return;RP.play=true;RP.timer=setInterval(()=>{if(route()!=='replay'){rpStop();return rpUI()}rpStep()},1000/RP.speed);rpUI()}
function rpStop(){RP.play=false;clearInterval(RP.timer);RP.timer=null}
function rpUI(){const g=id=>document.getElementById(id);if(!g('rpside'))return;const a=rpAcct(),b=rpBar(),{eq,u}=rpEq(),P=RP.pos;
  const T=a.trades.filter(t=>t.sym===RP.sym&&t.date===RP.date),dayPl=T.reduce((x,t)=>x+t.pl,0);
  g('rpst0').innerHTML=RP.status==='need'?'<span class="warnc">Replay uses Alpaca’s free historical bars. Add your Alpaca paper Key ID and Secret in Settings → Market data.</span> <a href="#ajustes">Open Settings</a>':esc(RP.status);
  g('rpclk').textContent=b?`${ny(b.ms).hh} ET · candle ${RP.i+1} of ${RP.bars.length}`:'—';g('rpbar').style.width=(RP.bars.length?(RP.i+1)/RP.bars.length*100:0)+'%';
  g('rpplay').innerHTML=RP.play?'⏸ Pause':'▶ Play';g('rpplay').disabled=g('rpstep').disabled=!RP.bars.length;
  document.querySelectorAll('#rpspd button').forEach(x=>x.classList.toggle('on',+x.dataset.v===RP.speed));
  g('rpside').innerHTML=`<div class="rp-k"><div><span>Replay equity</span><b>${$(eq)}</b></div><div><span>This day</span><b class="${cls(dayPl+u)}">${s$(dayPl+u)}</b></div><div><span>Price</span><b>${b?px(b.c):'—'}</b></div></div>
    ${P?`<div class="rp-pos ${P.dir}"><b>${P.dir==='long'?'Long':'Short'} ${P.qty} ${esc(RP.sym)}</b> @ ${px(P.entry)}<span class="${cls(u)}" style="float:right;font-weight:700">${s$(u)}</span><div class="muted" style="font-size:11.5px">${P.stop?'Stop '+px(P.stop):'No stop'} · ${P.target?'Target '+px(P.target):'No target'}</div></div>
      <button class="btn" style="width:100%;margin-top:8px" id="rpx">Close position at ${b?px(b.c):''}</button>`:
    `<div class="fgrid" style="grid-template-columns:1fr 1fr 1fr"><label class="f">Qty<input id="rpq" inputmode="numeric" value="${localStorage.getItem('zenithdesk.rpQty')||100}"></label><label class="f">Stop<input id="rpst" inputmode="decimal" placeholder="optional"></label><label class="f">Target<input id="rptg" inputmode="decimal" placeholder="optional"></label></div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn buy" style="flex:1" id="rpb" ${b?'':'disabled'}>Buy</button><button class="btn sell" style="flex:1" id="rpsl" ${b?'':'disabled'}>Sell short</button></div>
      <div class="hint">Fills at the candle’s close (+$0.01). Stops and targets trigger on the next candles. 2x leverage, positions close at 3:55 PM.</div>`}
    <h3 style="margin:16px 0 6px;font-size:13px">Trades this day</h3>${T.length?`<table class="rp-t"><tbody>${T.slice().reverse().map(t=>`<tr><td>${t.dir==='long'?'Long':'Short'} ${t.qty}</td><td class="muted">${px(t.entry)} → ${px(t.exit)}</td><td class="muted" style="font-size:11px">${esc(t.why||'')}</td><td class="n ${cls(t.pl)}"><b>${s$(t.pl)}</b></td></tr>`).join('')}</tbody></table>`:'<div class="muted" style="font-size:12px">No trades yet.</div>'}
    <div class="muted" style="font-size:11.5px;margin-top:14px;display:flex;justify-content:space-between;gap:8px">${a.trades.length} replay trades in total · ${s$(a.trades.reduce((x,t)=>x+t.pl,0))}<a href="#" id="rprs">Reset replay account</a></div>`;
  const q=g('rpq');if(q)q.onchange=()=>localStorage.setItem('zenithdesk.rpQty',q.value);
  if(g('rpb'))g('rpb').onclick=()=>rpOrder('buy');if(g('rpsl'))g('rpsl').onclick=()=>rpOrder('sell');if(g('rpx'))g('rpx').onclick=()=>rpOrder(P.dir==='long'?'sell':'buy');
  g('rprs').onclick=e=>{e.preventDefault();RP.acct={cash:10000,trades:[]};RP.pos=null;rpSave();rpLines();rpMarkers();rpUI();toast('Replay account reset','Back to $10,000')}}
function viewReplay(v){if(document.getElementById('rpc')&&RP.el===document.getElementById('rpc')&&RP.chart){rpUI();return}
  if(!RP.date)RP.date=lastSessionDay();
  v.innerHTML=`<div class="page"><div class="ph"><div><h1>Market replay</h1><div class="subt" style="margin-bottom:0">Pick a stock and a past day and trade it candle by candle. Separate $10,000 replay account: nothing here touches your simulator or the League.</div></div></div>
    <div class="card rp-top"><input id="rps" list="symdl" value="${esc(RP.sym)}" style="text-transform:uppercase;width:120px" placeholder="Symbol"><input id="rpd" type="date" value="${RP.date}" max="${lastSessionDay()}"><select id="rptf"><option value="1" ${RP.tf==='1'?'selected':''}>1-minute candles</option><option value="5" ${RP.tf==='5'?'selected':''}>5-minute candles</option></select><button class="btn sm" id="rpsc" title="Famous trading days (Zenith+)">✦ Scenarios</button><button class="btn pri" id="rpld">Load day</button><span id="rpst0" class="muted" style="font-size:12px"></span></div>
    <div class="rp-grid"><div class="card rp-chart"><div id="rpc" class="rpc"></div>
      <div class="rp-ctl"><button class="btn sm" id="rprst" title="Back to 9:30">⏮</button><button class="btn sm pri" id="rpplay">▶ Play</button><button class="btn sm" id="rpstep" title="Next candle (→)">Next candle ⏭</button>
        <div class="seg" id="rpspd">${[1,5,20].map(x=>`<button data-v="${x}">${x}x</button>`).join('')}</div><span class="muted" id="rpclk" style="margin-left:auto;font-size:12px"></span></div>
      <div class="rp-prog"><i id="rpbar"></i></div></div>
      <div class="card" id="rpside"></div></div></div>`;
  const g=id=>v.querySelector('#'+id);g('rpld').onclick=rpLoad;g('rpsc').onclick=plusScenarios;g('rpplay').onclick=()=>{RP.play?rpStop():rpStart();rpUI()};g('rpstep').onclick=()=>{rpStop();rpStep()};
  g('rprst').onclick=()=>{rpStop();if(RP.pos)rpClose(rpBar().c,'restart');RP.i=Math.min(4,RP.bars.length-1);rpDraw();rpUI()};
  v.querySelectorAll('#rpspd button').forEach(x=>x.onclick=()=>{RP.speed=+x.dataset.v;if(RP.play)rpStart();rpUI()});
  rpDraw();rpUI()}
document.addEventListener('keydown',e=>{if(route()!=='replay'||/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||''))return;if(e.key==='ArrowRight'){rpStop();rpStep();e.preventDefault()}if(e.key===' '){RP.play?rpStop():rpStart();rpUI();e.preventDefault()}});

