'use strict';
/* ---------- Alpaca paper broker ---------- */
const isAlp=()=>S.settings.broker==='alpaca';
const ALP_TRADE='https://paper-api.alpaca.markets/v2';
const ap=x=>String(x>=1?Math.round(x*100)/100:Math.round(x*10000)/10000);
const ATYPE={mkt:'market',lmt:'limit',stp:'stop',stplmt:'stop_limit'},RTYPE={market:'mkt',limit:'lmt',stop:'stp',stop_limit:'stplmt',trailing_stop:'stp'};
const ASTAT={filled:'executada',canceled:'cancelada',replaced:'cancelada',expired:'expirada',done_for_day:'expirada',rejected:'rejeitada',suspended:'rejeitada',held:'pendente'};
function alpState(){return S.alp=S.alp||{after:new Date(Date.now()-1000).toISOString(),seen:[],jpos:{},seeded:false,acct:null,meta:{},syncedAt:0,err:''}}
async function alpReq(path,opt={},keys){const h=keys?alpHeaders(keys.k,keys.s):alpHeaders();if(opt.body)h['Content-Type']='application/json';
  const r=await fetch(ALP_TRADE+path,{...opt,headers:h});let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok){const e=new Error(j&&j.message||('HTTP '+r.status));e.status=r.status;throw e}return j}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function alpSubmit(o,children){const A=alpState();
  const cid='zd-'+uid();const exit=!!o.reduceOnly;
  const body={symbol:o.sym,qty:String(o.qty),side:o.side,type:ATYPE[o.type],time_in_force:o.tif==='gtc'?'gtc':'day',client_order_id:cid};
  if(o.limit)body.limit_price=ap(o.limit);if(o.stop)body.stop_price=ap(o.stop);
  const sl=(children||[]).find(c=>c.type==='stp'),tp=(children||[]).find(c=>c.type==='lmt');
  if(sl&&tp){body.order_class='bracket';body.stop_loss={stop_price:ap(sl.stop)};body.take_profit={limit_price:ap(tp.limit)}}
  else if(sl){body.order_class='oto';body.stop_loss={stop_price:ap(sl.stop)}}
  else if(tp){body.order_class='oto';body.take_profit={limit_price:ap(tp.limit)}}
  A.meta[cid]={estilo:o.estilo,tag:o.tag,exit,t:Date.now()};
  const tmp={...o,id:cid,cid,local:true,createdAt:Date.now(),status:'aberta'};S.orders.push(tmp);save();scheduleUI();syncSubs();
  try{await alpReq('/orders',{method:'POST',body:JSON.stringify(body)});
    toast('Order sent to Alpaca',`${o.side==='buy'?'Buy':'Sell'} ${o.qty} ${o.sym} · ${TYPE[o.type]}${o.limit?' '+px(o.limit):''}${o.stop?' stop '+px(o.stop):''}`);alpSync()}
  catch(e){tmp.status='rejeitada';tmp.reason='Alpaca: '+e.message;toast('Order rejected',tmp.reason,'down');beep(220,.18);save();scheduleUI()}
  return tmp}
async function alpCancel(o,silent){
  if(!o.alpId){o.status='cancelada';o.reason='Canceled by you';save();scheduleUI();return}
  try{await alpReq('/orders/'+o.alpId,{method:'DELETE'});if(!silent)toast('Cancel sent',`${o.sym} · ${TYPE[o.type]}`)}
  catch(e){if(!silent)toast('Could not cancel',e.message,'down')}
  alpSync()}
async function alpReplace(o,c){
  const body={};if(c.qty&&c.qty!==o.qty)body.qty=String(c.qty);if(c.limit&&c.limit!==o.limit)body.limit_price=ap(c.limit);if(c.stop&&c.stop!==o.stop)body.stop_price=ap(c.stop);
  if(!Object.keys(body).length)return;
  try{const n=await alpReq('/orders/'+o.alpId,{method:'PATCH',body:JSON.stringify(body)});const m=alpState().meta;if(m[o.cid]&&n&&n.client_order_id)m[n.client_order_id]=m[o.cid];toast('Order modified')}
  catch(e){toast('Could not modify',e.message,'down')}
  alpSync()}
const alpOpenFor=s=>S.orders.filter(o=>o.sym===s&&o.alpId&&(o.status==='aberta'||o.status==='pendente'));
async function alpCancelAll(s){const ids=[...new Set(alpOpenFor(s).map(o=>o.parentAlp||o.alpId))];
  await Promise.all(ids.map(id=>alpReq('/orders/'+id,{method:'DELETE'}).catch(()=>{})));
  for(let i=0;i<8;i++){await sleep(500);try{const l=await alpReq('/orders?status=open&symbols='+encodeURIComponent(s));if(!l.length)return}catch(e){return}}}
async function alpFlatten(s){
  toast('Closing '+s,'Canceling its orders, then closing at market.');
  await alpCancelAll(s);
  try{await alpReq('/positions/'+encodeURIComponent(s),{method:'DELETE'});toast('Close sent',s)}catch(e){toast('Could not close '+s,e.message,'down')}
  alpSync()}
async function alpProtect(s,sl,tp){const p=S.positions[s];if(!p)return;const side=p.qty>0?'sell':'buy',qty=String(Math.abs(p.qty));
  const exits=alpOpenFor(s).filter(o=>o.reduceOnly);const ids=[...new Set(exits.map(o=>o.parentAlp||o.alpId))];
  await Promise.all(ids.map(id=>alpReq('/orders/'+id,{method:'DELETE'}).catch(()=>{})));
  if(!sl&&!tp){toast('Protection removed');return alpSync()}
  const cid='zd-'+uid();alpState().meta[cid]={exit:true,t:Date.now()};
  const body=sl&&tp?{symbol:s,qty,side,type:'limit',time_in_force:'gtc',order_class:'oco',limit_price:ap(tp),take_profit:{limit_price:ap(tp)},stop_loss:{stop_price:ap(sl)},client_order_id:cid}
    :sl?{symbol:s,qty,side,type:'stop',time_in_force:'gtc',stop_price:ap(sl),client_order_id:cid}:{symbol:s,qty,side,type:'limit',time_in_force:'gtc',limit_price:ap(tp),client_order_id:cid};
  let err;for(let i=0;i<6;i++){try{await alpReq('/orders',{method:'POST',body:JSON.stringify(body)});err=null;break}catch(e){err=e;if(e.status!==403)break;await sleep(600)}}
  if(err)toast('Could not save protection',err.message,'down');else toast('Protection sent to Alpaca');
  alpSync()}
function alpMapOrders(list){const A=alpState(),out=[];
  const one=(x,par)=>{const m=A.meta[x.client_order_id]||(par&&A.meta[par.client_order_id])||{};
    let st=ASTAT[x.status]||'aberta';
    if(par&&x.status==='held'&&(par.status==='filled'||(A.meta[par.client_order_id]||{}).exit))st='aberta';
    out.push({id:x.id,alpId:x.id,parentAlp:par?par.id:null,cid:x.client_order_id,sym:x.symbol,side:x.side==='buy'?'buy':'sell',type:RTYPE[x.type]||'mkt',
      qty:Math.abs(+x.qty)||+x.filled_qty||0,limit:x.limit_price!=null?+x.limit_price:undefined,stop:x.stop_price!=null?+x.stop_price:undefined,
      status:st,reason:x.status==='rejected'?'Rejected by Alpaca':x.status==='replaced'?'Replaced':x.status==='canceled'?'Canceled':x.status==='expired'||x.status==='done_for_day'?'Expired':'',
      createdAt:Date.parse(x.created_at),filledAt:x.filled_at?Date.parse(x.filled_at):null,fillPx:x.filled_avg_price?+x.filled_avg_price:null,
      tif:x.time_in_force==='gtc'?'gtc':'dia',estilo:m.estilo,tag:m.tag,parent:par?par.id:undefined,reduceOnly:!!par||!!m.exit})};
  list.forEach(x=>{one(x,null);(x.legs||[]).forEach(l=>one(l,x))});return out}
let alpBusy=false;
async function alpSync(){if(!isAlp()||alpBusy||!alpOk())return;alpBusy=true;const A=alpState();
  try{
    if(!A.seeded){const ps=await alpReq('/positions');ps.forEach(x=>{const q=Math.abs(+x.qty)*(x.side==='short'?-1:1);A.jpos[x.symbol]={qty:q,avg:+x.avg_entry_price,openTs:Date.now()};
        if(!S.trades.find(t=>t.sym===x.symbol&&!t.closeTs)){const t=newTrade(x.symbol,q>0?'long':'short',S.settings.estiloPadrao);t.inQty=Math.abs(q);t.inVal=Math.abs(q)*+x.avg_entry_price;t.maxQty=Math.abs(q);t.setup='Imported position'}});A.seeded=true}
    // 1) fills -> journal
    let page=0,newFills=[];
    while(page++<5){const acts=await alpReq('/account/activities/FILL?direction=asc&page_size=100&after='+encodeURIComponent(A.after));
      const fresh=acts.filter(a=>!A.seen.includes(a.id));
      fresh.forEach(a=>{A.seen.push(a.id);newFills.push(a)});
      if(acts.length)A.after=new Date(Date.parse(acts[acts.length-1].transaction_time)-1000).toISOString();
      if(acts.length<100)break}
    if(A.seen.length>400)A.seen=A.seen.slice(-400);
    // 2) orders
    const ol=await alpReq('/orders?status=all&nested=true&limit=200&direction=desc&after='+encodeURIComponent(new Date(Date.now()-14*864e5).toISOString()));
    const mapped=alpMapOrders(ol);const cids=new Set(mapped.map(o=>o.cid));
    S.orders=[...S.orders.filter(o=>!o.alpId&&(o.status==='rejeitada'||(o.local&&!cids.has(o.cid)&&Date.now()-o.createdAt<20000))),...mapped];
    newFills.forEach(a=>{const q=(a.side==='buy'?1:-1)*Math.abs(+a.qty),price=+a.price,o=S.orders.find(x=>x.alpId===a.order_id)||{id:a.order_id};
      const f=applyFill(a.symbol,q,price,0,{id:o.parentAlp||o.id,estilo:o.estilo||S.settings.estiloPadrao},Date.parse(a.transaction_time)||Date.now());
      if(newFills.length<=4){beep(q>0?990:660);toast(`Filled: ${q>0?'bought':'sold'} ${Math.abs(q)} ${a.symbol}`,`at ${$(price)}${f.realized?` · P&L ${s$(f.realized)}`:''}`,q>0?'up':'down')}});
    if(newFills.length>4)toast(`${newFills.length} fills synced from Alpaca`,'Added to your journal.');
    // 3) positions
    const ps=await alpReq('/positions');const old=S.positions;S.positions={};
    ps.forEach(x=>{const s=x.symbol,q=Math.abs(+x.qty)*(x.side==='short'?-1:1);S.positions[s]={qty:q,avg:+x.avg_entry_price,openTs:(old[s]&&old[s].openTs)||(A.jpos[s]&&A.jpos[s].openTs)||Date.now(),_z:old[s]&&old[s]._z};
      if(!Q[s]||Q[s].last==null){Q[s]=Q[s]||{};Q[s].last=+x.current_price;Q[s].ts=Date.now();Q[s].src='cotação';if(x.lastday_price)Q[s].pc=+x.lastday_price}});
    // 4) account
    const ac=await alpReq('/account');A.acct={equity:+ac.equity,cash:+ac.cash,bp:+ac.buying_power,lastEq:+ac.last_equity,dt:+ac.daytrade_count,pdt:!!ac.pattern_day_trader,status:ac.status,blocked:ac.trading_blocked||ac.account_blocked,num:ac.account_number};S.cash=+ac.cash;
    A.syncedAt=Date.now();if(A.err){A.err='';toast('Alpaca reconnected')}
    if(newFills.length)checkRisk();
  }catch(e){const m=e.status===401||e.status===403?'Alpaca rejected the keys. Check them in Settings (paper keys).':'Alpaca: '+e.message;if(A.err!==m)toast('Alpaca sync problem',m,'down');A.err=m}
  finally{alpBusy=false;save();scheduleUI();syncSubs()}}
function alpAcct(){const ac=S.alp.acct;let mv=0,gross=0,open=0;
  for(const[s,p]of Object.entries(S.positions)){const l=lastPx(s)??p.avg;mv+=p.qty*l;gross+=Math.abs(p.qty*l);open+=(l-p.avg)*p.qty}
  const eq=S.cash+mv,today=todayNY();
  const realDay=S.fills.filter(f=>ny(f.ts).date===today).reduce((a,f)=>a+(f.realized||0)-(f.fee||0),0);
  const tradesToday=S.trades.filter(t=>ny(t.openTs).date===today).length;
  return{eq,mv,gross,open,realDay,dayPL:ac.lastEq?eq-ac.lastEq:realDay+open,bp:ac.bp,tradesToday}}
async function switchBroker(to){
  saveNow();let n;try{n=JSON.parse(localStorage.getItem(keyFor(to)))}catch(e){}
  if(!n||n.version!==2){n=fresh();n.watchlist=[...S.watchlist];n.alerts=[]}
  n.settings={...S.settings,broker:to};n.sel=S.sel;n.lastQuotes={...S.lastQuotes,...(n.lastQuotes||{})};
  S=n;localStorage.setItem(MODE_KEY,to);if(to==='league')leagueRules();saveNow();render();if(to==='alpaca')alpSync();if(to==='league'){toast('League mode','Weekly $10,000 account · day trades only · same rules for everyone.');leaguePost()}}
setInterval(()=>{if(isAlp()&&!document.hidden)alpSync()},4000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isAlp())alpSync()});
setInterval(()=>{
  const sess=session().k,n=ny();
  S.orders.forEach(o=>{if((o.status==='aberta'||o.status==='pendente')&&o.tif==='dia'&&!o.alpId&&!o.local){const vd=o.validDate||sessionDateFor(o.createdAt);if(n.date>vd||(n.date===vd&&n.min>=960)){o.status='expirada';o.reason='Day order expired'}}});
  if(S.settings.autoZerar&&sess==='open'&&n.min>=955){const ds=Object.keys(S.positions).filter(s=>{const t=S.trades.find(t=>t.sym===s&&!t.closeTs);return t&&t.estilo==='day'&&!S.positions[s]._z});
    if(ds.length){ds.forEach(s=>{S.positions[s]._z=1;flatten(s,'auto 15h55')});toast('Auto-flatten','Day-trade positions closed at 3:55 PM ET.','warn')}}
  renderMkt();renderFeed();if(curView==='operar')renderQHead();save();
},5000);

