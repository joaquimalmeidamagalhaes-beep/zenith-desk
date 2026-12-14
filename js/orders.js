'use strict';
/* ---------- conta ---------- */
function acct(){
  if(isAlp()&&S.alp&&S.alp.acct)return alpAcct();
  let mv=0,gross=0,open=0;
  for(const[s,p]of Object.entries(S.positions)){const l=lastPx(s)??p.avg;mv+=p.qty*l;gross+=Math.abs(p.qty*l);open+=(l-p.avg)*p.qty}
  const eq=S.cash+mv;const today=todayNY();
  const realDay=S.fills.filter(f=>ny(f.ts).date===today).reduce((a,f)=>a+(f.realized||0)-(f.fee||0),0);
  const bp=S.settings.conta==='caixa'?Math.max(0,S.cash):Math.max(0,eq*S.settings.alavancagem-gross);
  const tradesToday=S.trades.filter(t=>ny(t.openTs).date===today).length;
  return{eq,mv,gross,open,realDay,dayPL:realDay+open,bp,tradesToday};
}
function dayInfo(d=todayNY()){return S.days[d]=S.days[d]||{lock:false,pre:'',pos:''}}
function dayTradeCount5(){const days=[];let t=Date.now();for(let i=0;i<14&&days.length<5;i++){const n=ny(t);if(isTradingDay(n))days.push(n.date);t-=86400000}
  return S.trades.filter(x=>x.closeTs&&ny(x.openTs).date===ny(x.closeTs).date&&days.includes(ny(x.closeTs).date)).length}

/* ---------- motor de ordens ---------- */
const TYPE={mkt:'Market',lmt:'Limit',stp:'Stop',stplmt:'Stop limit'};
const STATUSL={aberta:'Working',pendente:'Waiting for entry',executada:'Filled',cancelada:'Canceled',expirada:'Expired',rejeitada:'Rejected'};
const canExecuteNow=()=>session().k==='open'||S.settings.foraHorario;
function validate(o){
  const st=S.settings,a=acct(),p=S.positions[o.sym],cur=p?p.qty:0;
  if(!o.qty||o.qty<=0||!Number.isInteger(o.qty))return'Invalid quantity.';
  if((o.type==='lmt'||o.type==='stplmt')&&!(o.limit>0))return'Enter the limit price.';
  if((o.type==='stp'||o.type==='stplmt')&&!(o.stop>0))return'Enter the stop (trigger) price.';
  if(S.settings.broker==='league'){const q=Q[o.sym];if(!q||q.last==null||!(q.src==='ao vivo'||q.src==='cotação')||Date.now()-(q._rx||q.ts)>180000)return'League mode needs a live quote for this symbol. Connect market data in Settings (manual prices are off in the League).'}
  if(o.reduceOnly)return null;
  const nq=cur+(o.side==='buy'?o.qty:-o.qty);
  const opening=Math.abs(nq)>Math.abs(cur)||Math.sign(nq)===-Math.sign(cur);
  if(opening){
    if(dayInfo().lock)return'Daily lock is on: you hit your max daily loss. You can only close positions today.';
    if(!isAlp()&&a.eq<=FLOOR+100)return`Equity floor: your equity (${$(a.eq)}) is at the $${FLOOR} minimum. You can only close positions${S.settings.broker==='league'?' until next week’s reset':'. Reset the account in Settings to start over'}.`;
    if(cur===0&&a.tradesToday>=st.maxTradesDia)return`Daily limit of ${st.maxTradesDia} trades reached.`;
    if(cur===0&&Object.keys(S.positions).length>=st.maxPos)return`Maximum of ${st.maxPos} open positions reached.`;
    if(nq<0&&st.conta==='caixa')return'A cash account can’t sell short. Switch to a margin account in Settings.';
    const ref=o.limit||o.stop||lastPx(o.sym);if(!ref)return'No quote for this symbol. Connect market data or enter a manual price.';
    const add=(Math.abs(nq)-(Math.sign(nq)===Math.sign(cur)?Math.abs(cur):0))*ref;
    if(st.conta==='caixa'&&o.side==='buy'&&o.qty*ref>S.cash+1e-6)return`You need more cash: this order costs ${$(o.qty*ref)} and you have ${$(S.cash)}.`;
    if(st.conta==='margem'&&add>a.bp+1e-6)return`You need more balance: this order costs ${$(add)} and you have ${$(a.bp)} available. Try a smaller amount.`;
    if(st.pdtAntigo&&a.eq<25000&&st.estiloPadrao==='day'&&dayTradeCount5()>=3)return'Old PDT rule: 3 day trades in the last 5 sessions with an account under $25,000.';
  }
  if(o.type==='mkt'&&!lastPx(o.sym))return'No quote to fill a market order.';
  return null;
}
function submit(o,children){
  o={id:uid(),createdAt:Date.now(),status:'aberta',tif:'dia',estilo:S.settings.estiloPadrao,...o};
  o.validDate=sessionDateFor(o.createdAt);
  const err=validate(o);
  if(err){o.status='rejeitada';o.reason=err;S.orders.push(o);save();toast('Order rejected',err,'down');beep(220,.18);scheduleUI();return null}
  if(isAlp())return alpSubmit(o,children);
  if(o.type==='mkt'&&!canExecuteNow()){o.status='rejeitada';o.reason='Market closed: market orders only fill during regular hours (9:30 AM–4:00 PM ET). Use a limit order, or turn on “fill outside market hours” in Settings to practice.';S.orders.push(o);toast('Order rejected',o.reason,'down');save();scheduleUI();return null}
  S.orders.push(o);
  (children||[]).forEach(c=>S.orders.push({id:uid(),createdAt:Date.now(),status:'pendente',parent:o.id,oco:o.id,sym:o.sym,qty:o.qty,estilo:o.estilo,reduceOnly:true,tif:'gtc',...c}));
  toast('Order sent',`${o.side==='buy'?'Buy':'Sell'} ${o.qty} ${o.sym} · ${TYPE[o.type]}${o.limit?' '+px(o.limit):''}${o.stop?' stop '+px(o.stop):''}`);
  processOrders(o.sym);save();scheduleUI();syncSubs();return o;
}
function processOrders(s){
  if(isAlp())return;
  if(S.settings.broker==='league'&&!(Q[s]&&(Q[s].src==='ao vivo'||Q[s].src==='cotação')))return;
  const l=lastPx(s);if(l==null||!canExecuteNow())return;
  const slip=S.settings.slippage||0;
  for(const o of S.orders.filter(o=>o.sym===s&&o.status==='aberta').sort((a,b)=>a.createdAt-b.createdAt)){
    if(o.status!=='aberta')continue;
    const buy=o.side==='buy';let at=null;
    if((o.type==='stp'||o.type==='stplmt')&&!o.triggered){if(buy?l>=o.stop:l<=o.stop){o.triggered=true;o.triggeredAt=Date.now()}else continue}
    if(o.type==='mkt'||o.type==='stp')at=buy?l+slip:Math.max(0.01,l-slip);
    else if(buy?l<=o.limit:l>=o.limit)at=buy?Math.min(l,o.limit):Math.max(l,o.limit);
    if(at!=null)fill(o,Math.round(at*10000)/10000);
  }
}
function fill(o,price){
  const p=S.positions[o.sym];const cur=p?p.qty:0;
  if(o.reduceOnly){const sq=o.side==='buy'?1:-1;if(cur===0||Math.sign(cur)===sq){o.status='cancelada';o.reason='No position to reduce';return}o.qty=Math.min(o.qty,Math.abs(cur))}
  else{const err=fillCheck(o,price,cur);if(err){o.status='rejeitada';o.reason=err;toast('Order rejected at fill',err,'down');S.orders.filter(c=>c.parent===o.id&&c.status==='pendente').forEach(c=>{c.status='cancelada';c.reason='Parent order rejected'});return}}
  o.status='executada';o.fillPx=price;o.filledAt=Date.now();
  const f=applyFill(o.sym,o.side==='buy'?o.qty:-o.qty,price,S.settings.comissao||0,o);
  S.orders.filter(c=>c.parent===o.id&&c.status==='pendente').forEach(c=>{c.status='aberta';c.qty=o.qty;c.activatedAt=Date.now()});
  if(o.oco&&o.parent)S.orders.filter(c=>c.oco===o.oco&&c.id!==o.id&&(c.status==='aberta'||c.status==='pendente')).forEach(c=>{c.status='cancelada';c.reason='OCO: the other order filled'});
  if(!S.positions[o.sym])S.orders.filter(c=>c.sym===o.sym&&c.reduceOnly&&(c.status==='aberta'||c.status==='pendente')).forEach(c=>{c.status='cancelada';c.reason='Position closed'});
  beep(o.side==='buy'?990:660);
  toast(`Filled: ${o.side==='buy'?'bought':'sold'} ${o.qty} ${o.sym}`,`at ${$(price)}${f.realized?` · P&L ${s$(f.realized-f.fee)}`:''}`,o.side==='buy'?'up':'down');
  checkRisk();syncSubs();if(S.settings.broker==='league')leaguePost();
}
function fillCheck(o,price,cur){
  const st=S.settings;const nq=cur+(o.side==='buy'?o.qty:-o.qty);
  if(!(Math.abs(nq)>Math.abs(cur)||Math.sign(nq)===-Math.sign(cur)))return null;
  if(dayInfo().lock)return'Daily lock is on.';
  if(st.conta==='caixa'){if(nq<0)return'A cash account can’t sell short.';if(o.side==='buy'&&o.qty*price>S.cash+1e-6)return'Not enough cash.'}
  else{const add=(Math.abs(nq)-(Math.sign(nq)===Math.sign(cur)?Math.abs(cur):0))*price;if(add>acct().bp+1e-6)return'Not enough buying power.'}
  return null;
}
function newTrade(s,dir,estilo,ts=Date.now()){const t={id:uid(),sym:s,dir,openTs:ts,closeTs:null,inQty:0,inVal:0,outQty:0,outVal:0,maxQty:0,pl:0,fees:0,fills:[],estilo:estilo||S.settings.estiloPadrao,stopPlan:null,alvoPlan:null,setup:'',erros:[],emocao:'',nota:0,notas:'',stopMoves:0};S.trades.push(t);return t}
function applyFill(s,q,price,fee,o,ts=Date.now()){
  const P=isAlp()?alpState().jpos:S.positions;
  const p=P[s]||{qty:0,avg:0,openTs:ts};const q0=p.qty;let realized=0;
  if(!isAlp())S.cash-=q*price+fee;
  let tr=S.trades.find(t=>t.sym===s&&!t.closeTs);
  const f={id:uid(),orderId:o.id,sym:s,side:q>0?'buy':'sell',qty:Math.abs(q),px:price,ts,fee,realized:0};
  let nq;
  if(q0===0||Math.sign(q0)===Math.sign(q)){
    if(q0===0||!tr){p.openTs=ts;tr=newTrade(s,q>0?'long':'short',o.estilo,ts)}
    p.avg=(q0*p.avg+q*price)/(q0+q);nq=q0+q;
    tr.inQty+=Math.abs(q);tr.inVal+=Math.abs(q)*price;tr.maxQty=Math.max(tr.maxQty,Math.abs(nq));
    const kids=S.orders.filter(c=>c.parent===o.id);const sl=kids.find(c=>c.type==='stp'),tp=kids.find(c=>c.type==='lmt');
    if(sl&&tr.stopPlan==null)tr.stopPlan=sl.stop;if(tp&&tr.alvoPlan==null)tr.alvoPlan=tp.limit;
  }else{
    const cq=Math.min(Math.abs(q),Math.abs(q0));
    if(!tr){tr=newTrade(s,q0>0?'long':'short',o.estilo,p.openTs||ts);tr.inQty=Math.abs(q0);tr.inVal=Math.abs(q0)*p.avg;tr.maxQty=Math.abs(q0);tr.setup='Imported position'}realized=cq*(price-p.avg)*Math.sign(q0);
    tr.outQty+=cq;tr.outVal+=cq*price;tr.pl+=realized;nq=q0+q;
    if(nq===0||Math.sign(nq)!==Math.sign(q0))tr.closeTs=ts;
    if(nq!==0&&Math.sign(nq)!==Math.sign(q0)){const rem=Math.abs(nq);tr.fees+=fee;tr.fills.push(f.id);fee=0;
      tr=newTrade(s,nq>0?'long':'short',o.estilo,ts);tr.inQty=rem;tr.inVal=rem*price;tr.maxQty=rem;p.avg=price;p.openTs=ts}
  }
  p.qty=nq;if(nq===0)delete P[s];else P[s]=p;
  tr.fees+=fee;if(!tr.fills.includes(f.id))tr.fills.push(f.id);f.realized=realized;S.fills.push(f);
  return f;
}
function cancelOrder(id,silent){const o=S.orders.find(x=>x.id===id);if(!o)return;if(isAlp())return alpCancel(o,silent);if(o.status==='aberta'||o.status==='pendente'){o.status='cancelada';o.reason='Canceled by you';S.orders.filter(c=>c.parent===id&&c.status==='pendente').forEach(c=>{c.status='cancelada';c.reason='Parent order canceled'});save();scheduleUI();if(!silent)toast('Order canceled',`${o.sym} · ${TYPE[o.type]}`)}}
function flatten(s,why){const p=S.positions[s];if(!p)return;
  if(!lastPx(s))return toast('No quote to close '+s,'Enter a manual price.','down');
  if(!canExecuteNow())return toast('Market closed','To close outside market hours, turn on “fill outside market hours” in Settings.','warn');
  if(isAlp())return alpFlatten(s);
  S.orders.filter(o=>o.sym===s&&(o.status==='aberta'||o.status==='pendente')).forEach(o=>{o.status='cancelada';o.reason='Position closed'});
  submit({sym:s,side:p.qty>0?'sell':'buy',type:'mkt',qty:Math.abs(p.qty),reduceOnly:true,tag:why||'zerar'})}
function checkRisk(){const a=acct();const d=dayInfo();if(!d.lock&&S.settings.perdaMaxDia>0&&a.realDay<=-S.settings.perdaMaxDia){d.lock=true;toast('Daily lock activated',`Today’s loss (${$(-a.realDay)}) hit your limit. New entries are blocked until the next session.`,'warn');beep(300,.3)}save()}
function checkAlerts(s){const l=lastPx(s);S.alerts.filter(a=>a.on&&a.sym===s).forEach(a=>{if(a.cond==='acima'?l>=a.px:l<=a.px){a.on=false;a.hitAt=Date.now();toast(`Alert: ${s} reached ${$(a.px)}`,`Now ${$(l)}`,'warn');beep(1200,.25);setTimeout(()=>beep(1200,.25),300)}})}
