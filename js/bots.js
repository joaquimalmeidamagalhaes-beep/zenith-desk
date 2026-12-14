'use strict';
/* ---------- bots: deterministic strategies on IEX 5-min bars, posted after the close ---------- */
const BOT_IDS={index:'b0000000-0000-4000-8000-000000000001',momentum:'b0000000-0000-4000-8000-000000000002',reversion:'b0000000-0000-4000-8000-000000000003',breakout:'b0000000-0000-4000-8000-000000000004'};
const BOT_LIST=['SPY','QQQ','AAPL','NVDA','TSLA','AMD','MSFT','META','AMZN','GOOGL'];
const isBotId=id=>/^b0000000-0000-4000-8000-/.test(id||'');
function etMs(d,h,m){const[y,mo,dd]=d.split('-').map(Number);const g=Date.UTC(y,mo-1,dd,h,m);return g-(nyT(g)-Math.floor(g/1000))*1000}
function botDays(){const out=[];const n=ny();const today=n.date;const done=isTradingDay(n)&&n.min>=965;const start=(()=>{const[y,m,d]=seasonOf().split('-').map(Number);return Date.UTC(y,m-1,d-7)})();
  for(let t=start;;t+=864e5){const d=new Date(t).toISOString().slice(0,10);if(d>today||(d===today&&!done))break;const dow=new Date(t).getUTCDay();if(dow>0&&dow<6&&!HOL.has(d))out.push(d)}return out}
function botSim(day,B){const r2=x=>Math.round(x*100)/100,at=(arr,h,m)=>arr.findIndex(b=>b.ts>=etMs(day,h,m)),last=(arr)=>{let j=-1;arr.forEach((b,i)=>{if(b.ts<etMs(day,15,55))j=i});return j};
  const mk=(strategy,sym,arr,ei,entry,stop,target,startJ)=>{entry=r2(entry);const qty=Math.floor(10000/entry);if(qty<1)return null;const lj=last(arr);let exit=null,xj=lj;
    for(let j=startJ;j<=lj;j++){const b=arr[j];if(stop&&b.l<=stop){exit=Math.min(b.o,stop)-.01;xj=j;break}if(target&&b.h>=target){exit=Math.max(b.o,target);xj=j;break}}
    if(exit==null){if(lj<0)return null;exit=arr[lj].c-.01}exit=r2(exit);
    return{bot_id:BOT_IDS[strategy],client_id:strategy+'-'+day,season:seasonOf(etMs(day,12,0)),sym,dir:'long',qty,entry,exit,pl:+((exit-entry)*qty).toFixed(2),open_ts:new Date(arr[ei].ts).toISOString(),close_ts:new Date(Math.min(arr[xj].ts+3e5,etMs(day,15,55))).toISOString()}};
  const T=[];const spy=B.SPY||[];
  if(spy.length&&spy[0].ts<etMs(day,9,35))T.push(mk('index','SPY',spy,0,spy[0].o+.01,null,null,1));
  const perf=BOT_LIST.map(s=>{const a=B[s]||[];const i=at(a,9,55);if(!a.length||i<0||a[0].ts>etMs(day,9,35)||a[i].ts>=etMs(day,10,0))return null;return{s,a,i,p:a[i].c/a[0].o-1}}).filter(Boolean).sort((x,y)=>y.p-x.p);
  if(perf.length>=3){const w=perf[0];const e=w.a[w.i].c+.01;T.push(mk('momentum',w.s,w.a,w.i,e,r2(e*.99),null,w.i+1));
    const l=perf[perf.length-1];const e2=l.a[l.i].c+.01;T.push(mk('reversion',l.s,l.a,l.i,e2,r2(e2*.985),r2(e2*1.01),l.i+1))}
  const qq=B.QQQ||[];const i10=at(qq,10,0);if(qq.length&&i10>0&&qq[0].ts<etMs(day,9,35)){const orh=Math.max(...qq.slice(0,i10).map(b=>b.h)),orl=Math.min(...qq.slice(0,i10).map(b=>b.l));
    for(let j=i10;j<qq.length&&qq[j].ts<etMs(day,15,0);j++){if(qq[j].h>=orh+.01){const e=Math.max(qq[j].o,orh+.01)+.01;T.push(mk('breakout','QQQ',qq,j,e,r2(orl),null,j+1));break}}}
  return T.filter(Boolean)}
let botBusy=false,botAt=0;
async function botsRun(force){if(botBusy||!ME||!sb||!alpOk()||(!force&&Date.now()-botAt<10*6e4))return;if(!(lgList||[]).length&&!lgPub)return;botBusy=true;botAt=Date.now();
  try{const done=new Set(JSON.parse(localStorage.getItem('zenithdesk.botdone')||'[]'));const all=botDays();const nb=await sb.rpc('bars_needed',{p_days:all});const need=new Set(nb.error?[]:(nb.data||[]));const days=all.filter(d=>!done.has(d)||need.has(d));if(!days.length)return;
    const seasons=[...new Set(days.map(d=>seasonOf(etMs(d,12,0))))];const ex=await sb.from('bot_trades').select('client_id').in('season',seasons);if(ex.error)return;const have=new Set((ex.data||[]).map(x=>x.client_id));
    for(const day of days){if(!need.has(day)&&Object.keys(BOT_IDS).every(k=>have.has(k+'-'+day))){done.add(day);continue}
      const B={},RAW={};let tok=null;for(let i=0;i<6;i++){const r=await fetch(`https://data.alpaca.markets/v2/stocks/bars?symbols=${BOT_LIST.join(',')}&timeframe=5Min&feed=iex&adjustment=split&limit=10000&start=${new Date(etMs(day,9,30)).toISOString()}&end=${new Date(etMs(day,16,0)).toISOString()}${tok?'&page_token='+tok:''}`,{headers:alpHeaders()});
        if(!r.ok)throw new Error('bars '+r.status);const j=await r.json();Object.entries(j.bars||{}).forEach(([s,a])=>{RAW[s]=(RAW[s]||[]).concat(a.map(b=>({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c})));B[s]=(B[s]||[]).concat(a.map(b=>({ts:Date.parse(b.t),o:b.o,h:b.h,l:b.l,c:b.c})))});tok=j.next_page_token;if(!tok)break}
      /* share the day's bars with the server (league stats); first copy wins */
      if(need.has(day)&&Object.keys(RAW).length){const {error}=await sb.rpc('bars_put',{p_day:day,p_bars:RAW});if(error)console.warn('bars_put',error.message)}
      const rows=botSim(day,B).filter(t=>!have.has(t.client_id));
      if(rows.length){const {error}=await sb.from('bot_trades').upsert(rows,{onConflict:'client_id',ignoreDuplicates:true});if(error)throw error}
      done.add(day)}
    localStorage.setItem('zenithdesk.botdone',JSON.stringify([...done].slice(-60)));lgAt=0;
  }catch(e){console.warn('bots',e)}finally{botBusy=false}}
setInterval(()=>{if(ME&&!document.hidden)botsRun()},15*6e4);

