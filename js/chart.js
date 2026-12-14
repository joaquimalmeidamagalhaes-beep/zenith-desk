'use strict';
/* own real-time chart (Alpaca IEX bars + live trades), TradingView widget as fallback */
let LWC=null,CH=null,chartTf=localStorage.getItem('zenithdesk.tf')||'5';
const TFM={'1':['1Min',60],'5':['5Min',300],'15':['15Min',900]};
function loadLWC(){return LWC||(LWC=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js';sc.onload=()=>window.LightweightCharts?res(window.LightweightCharts):rej();sc.onerror=()=>{LWC=null;rej()};document.head.appendChild(sc)}))}
const tzOff={};function nyT(ms){const k=Math.floor(ms/36e5);if(tzOff[k]==null){const d=new Date(k*36e5);tzOff[k]=(Date.parse(d.toLocaleString('en-US',{timeZone:'America/New_York'}))-Date.parse(d.toLocaleString('en-US',{timeZone:'UTC'})))/1000}return Math.floor(ms/1000)+tzOff[k]}
function buildChart(s){if(CH){try{CH.chart.remove()}catch(e){}CH=null}
  if(prov()==='alpaca'&&hasData())return buildOwnChart(s).catch(e=>{CH=null;buildTVChart(s,'Real-time chart unavailable ('+(e&&e.message||'load error')+'), showing the delayed TradingView chart.')});
  buildTVChart(s,hasData()?'':'')}
async function buildOwnChart(s){const el=document.getElementById('chart');if(!el)return;
  el.innerHTML=`<div class="own"><div class="tb"><b>${s}</b>${Object.keys(TFM).map(k=>`<button data-tf="${k}" class="${k===chartTf?'on':''}">${k}m</button>`).join('')}<span class="isep"></span>${Object.entries(IND_L).map(([k,[l,c]])=>`<button data-ind="${k}" class="ind ${IND[k]?'on':''}" style="--ic:${c}" title="${esc((GLOSS[k==='rsi'?'rsi':k==='yhl'?'':'ma']||['',''])[1])}">${l}</button>`).join('')}<span class="muted" style="margin-left:auto">Real-time · IEX · ${term('vwap','VWAP')}</span></div><div class="cv"><div class="nochart">Loading ${s} chart…</div></div></div>`;
  el.querySelectorAll('[data-tf]').forEach(b=>b.onclick=()=>{chartTf=b.dataset.tf;localStorage.setItem('zenithdesk.tf',chartTf);buildChart(S.sel)});
  el.querySelectorAll('[data-ind]').forEach(b=>b.onclick=()=>{IND[b.dataset.ind]=!IND[b.dataset.ind];localStorage.setItem('zenithdesk.ind',JSON.stringify(IND));buildChart(S.sel)});
  const L=await loadLWC();const[tfName,sec]=TFM[chartTf];
  const start=new Date(Date.now()-(chartTf==='1'?4:chartTf==='5'?10:25)*864e5).toISOString();
  let bars=[],tok=null;
  for(let i=0;i<5;i++){const r=await fetch(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(s)}/bars?timeframe=${tfName}&feed=iex&adjustment=split&limit=10000&sort=asc&start=${start}${tok?'&page_token='+tok:''}`,{headers:alpHeaders()});
    if(!r.ok)throw new Error('bars '+r.status);const j=await r.json();bars=bars.concat(j.bars||[]);tok=j.next_page_token;if(!tok)break}
  if(S.sel!==s||!document.getElementById('chart'))return;
  const cv=el.querySelector('.cv');cv.innerHTML='';
  const chart=L.createChart(cv,{autoSize:true,...touchOpts(),layout:{background:{type:'solid',color:'#0a0e13'},textColor:'#a3b1c2',fontSize:11},grid:{vertLines:{color:'rgba(31,41,51,.6)'},horzLines:{color:'rgba(31,41,51,.6)'}},
    rightPriceScale:{borderColor:'#1f2933'},timeScale:{borderColor:'#1f2933',timeVisible:true,secondsVisible:false},crosshair:{mode:0}});
  const cs=chart.addCandlestickSeries({upColor:'#2fd18f',downColor:'#f2685b',borderVisible:false,wickUpColor:'#2fd18f',wickDownColor:'#f2685b'});
  const vs=chart.addHistogramSeries({priceFormat:{type:'volume'},priceScaleId:'v',color:'rgba(90,166,255,.35)'});chart.priceScale('v').applyOptions({scaleMargins:{top:.82,bottom:0}});
  const vw=chart.addLineSeries({color:'#f4bf4f',lineWidth:1,priceLineVisible:false,lastValueVisible:false});
  const C=bars.map(b=>({time:nyT(Date.parse(b.t)),open:b.o,high:b.h,low:b.l,close:b.c,v:b.v,vw:b.vw,day:ny(Date.parse(b.t)).date}));
  cs.setData(C.map(({time,open,high,low,close})=>({time,open,high,low,close})));
  vs.setData(C.map(c=>({time:c.time,value:c.v,color:c.close>=c.open?'rgba(47,209,143,.35)':'rgba(242,104,91,.35)'})));
  let pv=0,vv=0,dd=null;const V=[];C.forEach(c=>{if(c.day!==dd){dd=c.day;pv=0;vv=0}pv+=(c.vw||(c.high+c.low+c.close)/3)*c.v;vv+=c.v;if(vv)V.push({time:c.time,value:pv/vv})});vw.setData(V);
  const ind={ma:{},rsi:null};
  Object.entries(IND_L).forEach(([k,[l,col,n]])=>{if(!n||!IND[k])return;const se=chart.addLineSeries({color:col,lineWidth:k==='ma200'?2:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});se.setData(smaData(C,n));ind.ma[k]={s:se,n}});
  if(IND.rsi){chart.priceScale('right').applyOptions({scaleMargins:{top:.05,bottom:.36}});chart.priceScale('v').applyOptions({scaleMargins:{top:.9,bottom:0}});
    const r=chart.addLineSeries({priceScaleId:'rsi',color:IND_L.rsi[1],lineWidth:1,priceLineVisible:false,lastValueVisible:true,crosshairMarkerVisible:false,autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})});
    chart.priceScale('rsi').applyOptions({scaleMargins:{top:.68,bottom:.12},borderColor:'#1f2933'});r.setData(rsiData(C,14));
    [70,30].forEach(v=>r.createPriceLine({price:v,color:'rgba(167,139,250,.45)',lineWidth:1,lineStyle:2,axisLabelVisible:false,title:v===70?'RSI 70':'30'}));ind.rsi=r}
  if(IND.yhl){const rth=C.filter(c=>{const t=c.time%86400;return t>=34200&&t<57600});const days=[...new Set(rth.map(c=>c.day))];const td=todayNY();const pd=days.filter(d=>d<td).pop();
    if(pd){const pb=rth.filter(c=>c.day===pd);const hi=Math.max(...pb.map(c=>c.high)),lo=Math.min(...pb.map(c=>c.low));
      cs.createPriceLine({price:hi,color:'#94a3b8',lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Prev high'});cs.createPriceLine({price:lo,color:'#94a3b8',lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Prev low'})}}
  chart.timeScale().scrollToRealTime();
  CH={sym:s,chart,cs,vs,vw,sec,last:C.length?{...C[C.length-1]}:null,lines:[],ind,closes:C.map(c=>c.close),ltime:C.length?C[C.length-1].time:null};chartLines()}
function chartTick(s,p,ts){if(!CH||CH.sym!==s||!isFinite(p))return;const bt=Math.floor(nyT(ts)/CH.sec)*CH.sec;const l=CH.last;
  try{if(l&&bt===l.time){l.high=Math.max(l.high,p);l.low=Math.min(l.low,p);l.close=p}else if(!l||bt>l.time){CH.last={time:bt,open:p,high:p,low:p,close:p}}else return;
    const c=CH.last;CH.cs.update({time:c.time,open:c.open,high:c.high,low:c.low,close:c.close});indTick()}catch(e){}}
const IND_L={ma9:['MA 9','#5aa6ff',9],ma20:['MA 20','#c084fc',20],ma50:['MA 50','#f59e0b',50],ma200:['MA 200','#e5e7eb',200],rsi:['RSI','#a78bfa'],yhl:['Prev H/L','#94a3b8']};
let IND={ma9:false,ma20:true,ma50:false,ma200:false,rsi:false,yhl:true};try{Object.assign(IND,JSON.parse(localStorage.getItem('zenithdesk.ind')||'{}'))}catch(e){}
function smaData(C,n){const out=[];let sum=0;C.forEach((c,i)=>{sum+=c.close;if(i>=n)sum-=C[i-n].close;if(i>=n-1)out.push({time:c.time,value:sum/n})});return out}
function rsiVals(cl,n){const out=new Array(cl.length).fill(null);if(cl.length<=n)return out;let g=0,l=0;for(let i=1;i<=n;i++){const d=cl[i]-cl[i-1];if(d>0)g+=d;else l-=d}g/=n;l/=n;out[n]=l===0?100:100-100/(1+g/l);
  for(let i=n+1;i<cl.length;i++){const d=cl[i]-cl[i-1];g=(g*(n-1)+Math.max(d,0))/n;l=(l*(n-1)+Math.max(-d,0))/n;out[i]=l===0?100:100-100/(1+g/l)}return out}
function rsiData(C,n){const v=rsiVals(C.map(c=>c.close),n);return C.map((c,i)=>v[i]==null?null:{time:c.time,value:v[i]}).filter(Boolean)}
function indTick(){if(!CH||!CH.ind||!CH.last)return;const c=CH.last,a=CH.closes;if(CH.ltime===c.time)a[a.length-1]=c.close;else{a.push(c.close);CH.ltime=c.time}
  for(const k in CH.ind.ma){const{s:se,n}=CH.ind.ma[k];if(a.length>=n){let sum=0;for(let i=a.length-n;i<a.length;i++)sum+=a[i];se.update({time:c.time,value:sum/n})}}
  if(CH.ind.rsi){const v=rsiVals(a.slice(-300),14).pop();if(v!=null)CH.ind.rsi.update({time:c.time,value:v})}}
function chartLines(){if(!CH)return;CH.lines.forEach(l=>{try{CH.cs.removePriceLine(l)}catch(e){}});CH.lines=[];const s=CH.sym,p=S.positions[s];
  const add=(price,color,title)=>{if(price>0)CH.lines.push(CH.cs.createPriceLine({price,color,lineWidth:1,lineStyle:2,axisLabelVisible:true,title}))};
  if(p)add(p.avg,'#5aa6ff',(p.qty>0?'Long ':'Short ')+Math.abs(p.qty));
  S.orders.filter(o=>o.sym===s&&(o.status==='aberta'||o.status==='pendente')).forEach(o=>{if(o.reduceOnly&&o.type==='stp')add(o.stop,'#f2685b','Stop');else if(o.reduceOnly&&o.type==='lmt')add(o.limit,'#2fd18f','Target');else add(o.limit||o.stop,'#a3b1c2',(o.side==='buy'?'Buy ':'Sell ')+o.qty)});
  S.alerts.filter(a=>a.on&&a.sym===s).forEach(a=>add(a.px,'#f4bf4f','Alert'))}
setInterval(()=>{if(CH&&route()==='operar'&&!document.hidden&&Date.now()-(CH.built||0)>0){chartLines()}},3000);
function buildTVChart(s,why){const el=document.getElementById('chart');if(!el)return;
  el.innerHTML=`<div class="nochart">Loading ${s} chart…<br><span class="hint">The chart needs an internet connection.</span></div><div class="tv"><div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div></div>`;
  const sc=document.createElement('script');sc.src='https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';sc.async=true;
  sc.textContent=JSON.stringify({autosize:true,symbol:s,interval:'5',timezone:'America/New_York',theme:'dark',style:'1',locale:'en',backgroundColor:'#0a0e13',gridColor:'rgba(31,41,51,0.6)',allow_symbol_change:false,hide_side_toolbar:false,save_image:false,calendar:false,studies:['STD;VWAP'],support_host:'https://www.tradingview.com'});
  el.querySelector('.tradingview-widget-container').appendChild(sc);
  const note=document.createElement('div');note.style.cssText='position:absolute;left:8px;bottom:8px;z-index:2;font-size:11px;padding:3px 8px;border-radius:6px;background:rgba(244,191,79,.14);color:var(--warn);pointer-events:none';
  note.textContent=why||'Chart delayed 15 min (TradingView). Prices above are '+(hasData()?'live':'manual')+'. Connect Alpaca in Settings for a real-time chart.';el.appendChild(note)}
