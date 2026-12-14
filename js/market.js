'use strict';
/* ---------- market data (Finnhub or Alpaca) ---------- */
const Q={};
Object.entries(S.lastQuotes||{}).forEach(([k,v])=>Q[k]={...v,src:'cache'});
let WS=null,wsState='off',wsSubs=new Set(),wsRetry=0,restOk=null,wsErr='',dataErr='';
const prov=()=>S.settings.provider==='alpaca'?'alpaca':'finnhub';
const PROV_NAME={finnhub:'Finnhub',alpaca:'Alpaca (IEX)'};
const alpOk=()=>!!(S.settings.alpTok||(S.settings.alpKey&&S.settings.alpSecret));
const hasData=()=>prov()==='alpaca'?alpOk():!!S.settings.apiKey;
const alpHeaders=(k,sec)=>{if(k==null&&S.settings.alpTok)return{Authorization:'Bearer '+S.settings.alpTok};return{'APCA-API-KEY-ID':k??S.settings.alpKey,'APCA-API-SECRET-KEY':sec??S.settings.alpSecret}};
const isoTs=t=>Date.parse(String(t).replace(/(\.\d{3})\d+/,'$1'));
function neededSyms(){return[...new Set([S.sel,...Object.keys(S.positions),...S.orders.filter(o=>o.status==='aberta'||o.status==='pendente').map(o=>o.sym),...S.alerts.filter(a=>a.on).map(a=>a.sym),...S.watchlist])].filter(Boolean).slice(0,prov()==='alpaca'?30:45)}
function connectWS(){
  if(WS){const w=WS;WS=null;w.onclose=null;try{w.close()}catch(e){}}
  wsErr='';wsSubs=new Set();
  if(!hasData()){wsState='off';renderFeed();return}
  wsState='connecting';renderFeed();
  const alp=prov()==='alpaca';
  let me;try{me=WS=new WebSocket(alp?'wss://stream.data.alpaca.markets/v2/iex':'wss://ws.finnhub.io?token='+encodeURIComponent(S.settings.apiKey))}catch(e){wsState='error';renderFeed();return}
  me.onopen=()=>{if(alp)me.send(JSON.stringify(S.settings.alpTok?{action:'auth',key:'oauth',secret:S.settings.alpTok}:{action:'auth',key:S.settings.alpKey,secret:S.settings.alpSecret}));else{wsState='on';wsRetry=0;syncSubs();renderFeed()}};
  me.onmessage=ev=>{let m;try{m=JSON.parse(ev.data)}catch(e){return}
    if(alp){const last={};(Array.isArray(m)?m:[m]).forEach(x=>{
        if(x.T==='success'&&x.msg==='authenticated'){wsState='on';wsRetry=0;restOk=true;syncSubs();renderFeed()}
        else if(x.T==='error'){wsErr=x.code===406?'Live stream already open on another device or tab (free plan allows 1). Using quotes every few seconds here.':x.code===402||x.code===401?'Alpaca rejected the keys. Check the Key ID and Secret.':(x.msg||'stream error');if(x.code===402||x.code===401){restOk=false;dataErr='Alpaca stream rejected the keys (code '+x.code+'). Check that they are Paper keys and the Secret is complete.'}renderFeed()}
        else if(x.T==='t'){const t=isoTs(x.t);if(!last[x.S]||t>=last[x.S].t)last[x.S]={p:x.p,t}}});
      Object.entries(last).forEach(([s,t])=>onTick(s,t.p,t.t,'ao vivo'));return}
    if(m.type==='trade'&&m.data){const last={};m.data.forEach(t=>{if(!last[t.s]||t.t>=last[t.s].t)last[t.s]=t});Object.values(last).forEach(t=>onTick(t.s,t.p,t.t,'ao vivo'))}};
  me.onclose=()=>{if(WS!==me)return;wsState='error';renderFeed();if(alp&&restOk===false)return;
    const w=wsErr.startsWith('Live stream already')?60000:Math.min(30000,2000*2**wsRetry++);setTimeout(()=>{if(WS===me&&hasData()&&wsState!=='on')connectWS()},w)};
}
function syncSubs(){if(!WS||WS.readyState!==1||wsState!=='on')return;const need=new Set(neededSyms());const add=[...need].filter(s=>!wsSubs.has(s)),del=[...wsSubs].filter(s=>!need.has(s));
  if(prov()==='alpaca'){if(add.length)WS.send(JSON.stringify({action:'subscribe',trades:add}));if(del.length)WS.send(JSON.stringify({action:'unsubscribe',trades:del}))}
  else{add.forEach(s=>WS.send(JSON.stringify({type:'subscribe',symbol:s})));del.forEach(s=>WS.send(JSON.stringify({type:'unsubscribe',symbol:s})))}
  add.forEach(s=>wsSubs.add(s));del.forEach(s=>wsSubs.delete(s))}
function applyQuote(s,x){const q=Q[s]=Q[s]||{};
  if(!x.c){q.invalid=true;scheduleUI();return}
  Object.assign(q,{pc:x.pc,o:x.o,h:x.h,l:x.l,v:x.v,invalid:false});
  if(q.src==='ao vivo'&&Date.now()-q.ts<30000){if(q.pc){q.d=q.last-q.pc;q.dp=(q.last/q.pc-1)*100}scheduleUI(s)}
  else onTick(s,x.c,x.t,'cotação')}
async function fetchSnaps(list){
  try{const r=await fetch('https://data.alpaca.markets/v2/stocks/snapshots?feed=iex&symbols='+list.map(encodeURIComponent).join(','),{headers:alpHeaders()});
    if(r.status===401||r.status===403){restOk=false;dataErr=`Alpaca rejected the keys (HTTP ${r.status}). Check that Provider is Alpaca, the keys are Paper keys, and the Secret is complete.`;renderFeed();return}
    if(!r.ok){dataErr=`Alpaca data error (HTTP ${r.status})`;return}const j=await r.json();const was=restOk;restOk=true;dataErr='';const m=j.snapshots||j;
    const n=ny(),today=isTradingDay(n)?n.date:null;
    list.forEach(s=>{const x=m[s];if(!x){applyQuote(s,{});return}
      const lt=x.latestTrade||{},db=x.dailyBar||{},pb=x.prevDailyBar||{};
      const dbToday=!today||!db.t||ny(isoTs(db.t)).date===today;
      applyQuote(s,dbToday?{pc:pb.c,o:db.o,h:db.h,l:db.l,v:db.v,c:lt.p||db.c,t:lt.t?isoTs(lt.t):Date.now()}:{pc:db.c,c:lt.p||db.c,t:lt.t?isoTs(lt.t):Date.now()})});
    if(was!==true)renderFeed();
  }catch(e){restOk=false;dataErr='Can’t reach Alpaca from this browser (offline, or blocked by a content blocker/VPN).';renderFeed()}
}
async function fetchQuote(s){
  if(!hasData())return;
  if(prov()==='alpaca')return fetchSnaps([s]);
  try{const r=await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(s)}&token=${encodeURIComponent(S.settings.apiKey)}`);
    if(r.status===401||r.status===403){restOk=false;dataErr=`Finnhub rejected the key (HTTP ${r.status}). If you pasted Alpaca keys, set Provider to Alpaca.`;renderFeed();return}
    if(!r.ok)return;const j=await r.json();restOk=true;dataErr='';
    if(!j||!j.c){applyQuote(s,{});return}
    applyQuote(s,{pc:j.pc,o:j.o,h:j.h,l:j.l,c:j.c,t:j.t*1000});
  }catch(e){restOk=false;dataErr='Can’t reach Finnhub from this browser (offline, or blocked by a content blocker/VPN).';renderFeed()}
}
let pollI=0;
setInterval(()=>{if(!hasData())return;const list=neededSyms();if(!list.length)return;
  if(prov()==='alpaca'){if(pollI++%3===0)fetchSnaps(list);return}
  const pri=[S.sel,...Object.keys(S.positions)];const s=pollI%3===0?pri[(pollI/3|0)%pri.length]:list[pollI%list.length];pollI++;fetchQuote(s)},1500);
function onTick(s,p,ts,src){
  if(!isFinite(p)||p<=0)return;
  const q=Q[s]=Q[s]||{};const prev=q.last;
  q.last=p;q.ts=ts;q.src=src;q._rx=Date.now();q.dir=prev==null?0:p>prev?1:p<prev?-1:0;
  if(q.pc){q.d=p-q.pc;q.dp=(p/q.pc-1)*100}
  if(src==='ao vivo'&&q.h!=null){q.h=Math.max(q.h,p);q.l=Math.min(q.l||p,p)}
  if(src==='ao vivo'||src==='cotação')chartTick(s,p,ts);
  S.lastQuotes[s]={last:p,ts,pc:q.pc,o:q.o,h:q.h,l:q.l,d:q.d,dp:q.dp};
  processOrders(s);floorCheck();checkAlerts(s);save();scheduleUI(s);
}
/* equity floor: equity can never end below $500. At $500 every position is closed (margin call);
   if a gap closes it lower, the difference is covered so the account stays at $500. */
const FLOOR=500;let floorBusy=0;
function floorCheck(){if(isAlp())return;const pos=Object.keys(S.positions);
  if(pos.length){if(acct().eq>FLOOR||Date.now()-floorBusy<4000)return;floorBusy=Date.now();
    toast('Margin call at $'+FLOOR,'Your equity hit the $'+FLOOR+' floor, so every position was closed.','down');beep(200,.4);
    const fh=S.settings.foraHorario;if(S.settings.broker!=='league')S.settings.foraHorario=true;
    pos.forEach(s=>{if(!lastPx(s))return;S.orders.filter(o=>o.sym===s&&(o.status==='aberta'||o.status==='pendente')).forEach(o=>{o.status='cancelada';o.reason='Margin call'});
      submit({sym:s,side:S.positions[s].qty>0?'sell':'buy',type:'mkt',qty:Math.abs(S.positions[s].qty),reduceOnly:true,tag:'margin call'})});
    S.settings.foraHorario=fh;if(Object.keys(S.positions).length)return}
  if(S.cash<FLOOR-0.005){const d=+(FLOOR-S.cash).toFixed(2);S.cash=FLOOR;const t=S.trades.filter(x=>x.closeTs).sort((a,b)=>b.closeTs-a.closeTs)[0];
    if(t){t.pl+=d;t.floorAdj=(t.floorAdj||0)+d;t.notas=((t.notas||'')+' [Equity floor: loss capped by '+$(d)+' so equity stays at $'+FLOOR+']').trim()}
    toast('Equity floor protected','The account stays at $'+FLOOR+' (the gap past the floor was covered).','warn');save()}}
const lastPx=s=>Q[s]?.last;
function srcLabel(s){const q=Q[s];if(!q||q.last==null)return hasData()?'waiting for quote':'no quote · use manual price';
  if(q.src==='manual')return'manual price · '+tBR(q.ts);if(q.src==='cache')return'last saved price · '+dtBR(q.ts);
  const age=Date.now()-q.ts;const when=age<86400000?tBR(q.ts):dtBR(q.ts);
  return(q.src==='ao vivo'?(prov()==='alpaca'?'real-time IEX · ':'real-time · '):'quote · ')+when+(age>120000&&session().k==='open'?' (delayed)':'')}

