'use strict';
/* ---------- automatic trade review ---------- */
function planChecks(t){const C=[],st=S.settings;
  if(t.stopPlan){C.push([1,`Had a stop at ${px(t.stopPlan)} before the trade`]);const risk=Math.abs(t.inAvg-t.stopPlan)*t.maxQty,bud=(st.riscoPct||1)/100*(st.capital||10000);
    C.push([risk<=bud*1.15?1:0,`Risked ${$(risk)} · your plan allows ${$(bud)} (${st.riscoPct||1}% of capital)`]);
    if(t.R!=null)C.push([t.R>=-1.15?1:0,t.R<-1.15?`Lost ${n2(-t.R,1)}R: the exit was past your stop`:'The loss stayed inside the planned stop']);}
  else C.push([0,'No stop planned before the entry']);
  C.push([t.stopMoves?0:1,t.stopMoves?`Stop moved away ${t.stopMoves}x during the trade`:'Stop never moved against you']);
  if(t.alvoPlan){const hit=t.dir==='long'?t.outAvg>=t.alvoPlan-0.01:t.outAvg<=t.alvoPlan+0.01;C.push([hit?1:null,hit?'Exited at the target':t.net>0?'Took profit before the target':'The target was not reached'])}
  return C}
const planScore=t=>{const c=planChecks(t).filter(x=>x[0]!==null);return[c.filter(x=>x[0]).length,c.length]};
async function tradeBars(t){if(!alpOk())return null;const end=Math.min(Date.now()-16*6e4,t.closeTs+40*6e4);
  const r=await fetch(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(t.sym)}/bars?timeframe=1Min&feed=iex&adjustment=split&limit=10000&sort=asc&start=${new Date(t.openTs-30*6e4).toISOString()}&end=${new Date(Math.max(end,t.closeTs+6e4)).toISOString()}`,{headers:alpHeaders()});
  if(!r.ok)throw new Error('Alpaca '+r.status);const j=await r.json();return(j.bars||[]).map(b=>{const ms=Date.parse(b.t);return{ms,time:nyT(ms),o:b.o,h:b.h,l:b.l,c:b.c}})}
function tradeStats(t,B){const L=t.dir==='long',sg=L?1:-1,inB=B.filter(b=>b.ms>=t.openTs-6e4&&b.ms<=t.closeTs);if(!inB.length)return null;
  const hi=Math.max(...inB.map(b=>b.h)),lo=Math.min(...inB.map(b=>b.l));const mfe=Math.max(0,L?hi-t.inAvg:t.inAvg-lo),mae=Math.max(0,L?t.inAvg-lo:hi-t.inAvg);
  const aft=B.filter(b=>b.ms>t.closeTs&&b.ms<=t.closeTs+30*6e4);const a30=aft.length?aft[aft.length-1].c:null;const best=aft.length?(L?Math.max(...aft.map(b=>b.h)):Math.min(...aft.map(b=>b.l))):null;
  const rps=t.stopPlan?Math.abs(t.inAvg-t.stopPlan):null;
  return{mfe,mae,mfe$:mfe*t.maxQty,mae$:mae*t.maxQty,mfeR:rps?mfe/rps:null,maeR:rps?mae/rps:null,after:a30!=null?(a30-t.outAvg)*sg:null,afterBest:best!=null?(best-t.outAvg)*sg:null,captured:mfe>0?((t.outAvg-t.inAvg)*sg)/mfe:null}}
function autoText(t,X){const c=planChecks(t),[ok,n]=planScore(t);let s=`Auto review: plan ${ok}/${n}.`;c.filter(x=>x[0]===0).forEach(x=>s+=' ⚠ '+x[1]+'.');
  if(X){s+=` Best move in your favor ${s$(X.mfe$)}${X.mfeR!=null?' ('+n2(X.mfeR,1)+'R)':''}, worst against ${s$(-X.mae$)}${X.maeR!=null?' ('+n2(X.maeR,1)+'R)':''}.`;if(X.captured!=null&&X.mfe>0)s+=` You kept ${Math.round(Math.max(-1,X.captured)*100)}% of the best move.`;
    if(X.after!=null)s+=X.after>0?` 30 min after the exit the price was ${s$(X.after*t.maxQty)} further in your favor.`:` 30 min after the exit it had moved ${s$(X.after*t.maxQty)} against the trade: good exit.`}
  return s}
function arvHTML(t){const C=planChecks(t),[ok,n]=planScore(t);return`<div class="arv"><div class="arv-h"><b>Automatic review</b><span class="pill ${ok===n?'up':ok>=n-1?'acc':'down'}">Plan ${ok}/${n}</span></div>
  <ul class="arv-c">${C.map(([g,x])=>`<li class="${g===1?'ok':g===0?'bad':'mid'}">${g===1?'✓':g===0?'✗':'•'} ${esc(x)}</li>`).join('')}</ul>
  <div id="arvx" class="arv-x">${alpOk()?'<div class="muted" style="font-size:12px">Loading the chart of the trade…</div>':'<div class="muted" style="font-size:12px">Add Alpaca keys in Settings to see the trade on the chart with MFE, MAE and what the price did after your exit.</div>'}</div></div>`}
async function arvFill(m,t,t0){const box=m.querySelector('#arvx');if(!box||!alpOk())return;let B;try{B=await tradeBars(t)}catch(e){box.innerHTML=`<div class="muted" style="font-size:12px">Chart unavailable (${esc(e.message)}).</div>`;return}
  if(!B||!B.length){box.innerHTML='<div class="muted" style="font-size:12px">No IEX candles for this trade’s time.</div>';return}const X=tradeStats(t,B);
  if(X){t0.auto={mfe$:+X.mfe$.toFixed(2),mae$:+X.mae$.toFixed(2),after$:X.after!=null?+(X.after*t.maxQty).toFixed(2):null,captured:X.captured,at:Date.now()};save()}
  box.innerHTML=`${X?`<div class="arv-k"><div><span>Best move for you (MFE)</span><b class="up">${s$(X.mfe$)}${X.mfeR!=null?` · ${n2(X.mfeR,1)}R`:''}</b></div><div><span>Worst move against (MAE)</span><b class="down">${s$(-X.mae$)}${X.maeR!=null?` · ${n2(X.maeR,1)}R`:''}</b></div><div><span>Kept of the best move</span><b>${X.captured!=null&&X.mfe>0?Math.round(Math.max(-1,X.captured)*100)+'%':'—'}</b></div><div><span>30 min after exit</span><b class="${X.after==null?'':X.after>0?'warnc':'up'}">${X.after==null?'not yet':X.after>0?'+'+$(X.after*t.maxQty)+' left':'good exit'}</b></div></div>`:''}<div class="arv-ch" id="arvch"></div>`;
  const L=await loadLWC();const el=m.querySelector('#arvch');if(!el)return;const ch=L.createChart(el,{autoSize:true,...touchOpts(),layout:{background:{type:'solid',color:'#0a0e13'},textColor:'#a3b1c2',fontSize:10},grid:{vertLines:{visible:false},horzLines:{color:'rgba(31,41,51,.6)'}},rightPriceScale:{borderColor:'#1f2933'},timeScale:{borderColor:'#1f2933',timeVisible:true}});
  const cs=ch.addCandlestickSeries({upColor:'#2fd18f',downColor:'#f2685b',borderVisible:false,wickUpColor:'#2fd18f',wickDownColor:'#f2685b'});cs.setData(B.map(b=>({time:b.time,open:b.o,high:b.h,low:b.l,close:b.c})));
  const pl=(price,color,title,st=2)=>price>0&&cs.createPriceLine({price,color,lineWidth:1,lineStyle:st,axisLabelVisible:true,title});pl(t.inAvg,'#5aa6ff','Entry',0);pl(t.outAvg,t.net>=0?'#2fd18f':'#f2685b','Exit',0);pl(t.stopPlan,'#f2685b','Stop');pl(t.alvoPlan,'#2fd18f','Target');
  const L0=t.dir==='long';try{cs.setMarkers([{time:nyT(Math.floor(t.openTs/6e4)*6e4),position:L0?'belowBar':'aboveBar',color:'#5aa6ff',shape:L0?'arrowUp':'arrowDown',text:L0?'Buy':'Short'},{time:nyT(Math.floor(t.closeTs/6e4)*6e4),position:L0?'aboveBar':'belowBar',color:t.net>=0?'#2fd18f':'#f2685b',shape:'circle',text:'Exit '+s$(t.net)}].sort((a,b)=>a.time-b.time))}catch(e){}
  ch.timeScale().fitContent();const btn=m.querySelector('#arvnote');if(btn)btn.dataset.x=JSON.stringify(X||null)}
/* after a trade closes: toast with a link to its review */
let arvSeen=new Set(S.trades.filter(t=>t.closeTs).map(t=>t.id));
setInterval(()=>{const c=S.trades.filter(t=>t.closeTs&&!arvSeen.has(t.id));c.forEach(t=>{arvSeen.add(t.id);const ct=closedTrades().find(x=>x.id===t.id);if(!ct)return;const[ok,n]=planScore(ct);
  toast(`${t.sym} closed ${s$(ct.net)} · plan ${ok}/${n}`,'Open the trade journal to see the automatic review.',ok===n?'':'warn')})},3000);

