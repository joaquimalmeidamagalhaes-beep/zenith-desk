'use strict';
/* ---------- scanner: movers, unusual volume, highs (Alpaca market data) ---------- */
let SCAN=null,SCANP=null,scTab=localStorage.getItem('zenithdesk.scTab')||'gain',scMin=localStorage.getItem('zenithdesk.scMin')!=='0';
const SC_TABS=[['gain','Top gainers'],['lose','Top losers'],['act','Most active'],['rvol','Unusual volume'],['h52','Near 52-week high'],['hod','At the day’s high']];
function sessFrac(){const s=session();if(s.k!=='open')return 1;const t=ny().min-570;return Math.max(.08,Math.min(1,t/390))}
async function scanLoad(force){if(SCANP)return SCANP;if(SCAN&&!force&&Date.now()-SCAN.at<60000)return SCAN;
  return SCANP=(async()=>{const H={headers:alpHeaders()},D='https://data.alpaca.markets';const out={at:Date.now(),gain:[],lose:[],act:[],rows:{},err:''};
    try{const[m,a]=await Promise.all([fetch(D+'/v1beta1/screener/stocks/movers?top=50',H),fetch(D+'/v1beta1/screener/stocks/most-actives?by=volume&top=50',H)]);
      if(!m.ok||!a.ok)throw new Error('screener '+(m.ok?a.status:m.status));const mj=await m.json(),aj=await a.json();
      out.gain=mj.gainers||[];out.lose=mj.losers||[];out.act=aj.most_actives||[];
      const U=[...new Set([...S.watchlist,...out.act.map(x=>x.symbol),...out.gain.slice(0,15).map(x=>x.symbol),...POPULAR.slice(0,30)])].filter(x=>/^[A-Z.]{1,6}$/.test(x)).slice(0,100);
      const sn=await (await fetch(D+'/v2/stocks/snapshots?feed=iex&symbols='+U.join(','),H)).json();
      const bars={};let tok=null;const st=new Date(Date.now()-372*864e5).toISOString().slice(0,10);
      for(let i=0;i<6;i++){const r=await fetch(`${D}/v2/stocks/bars?timeframe=1Day&feed=iex&adjustment=split&limit=10000&start=${st}&symbols=${U.join(',')}${tok?'&page_token='+tok:''}`,H);if(!r.ok)break;const j=await r.json();for(const k in j.bars||{})bars[k]=(bars[k]||[]).concat(j.bars[k]);tok=j.next_page_token;if(!tok)break}
      const td=todayNY(),fr=sessFrac();
      U.forEach(x=>{const q=sn[x];if(!q||!q.dailyBar)return;const db=q.dailyBar,last=q.latestTrade?.p??db.c,pc=q.prevDailyBar?.c;const isToday=ny(Date.parse(db.t)).date===td||session().k!=='open';
        const B=(bars[x]||[]).filter(b=>ny(Date.parse(b.t)).date!==ny(Date.parse(db.t)).date);const v20=B.slice(-20).map(b=>b.v);const avg=v20.length?v20.reduce((a,b)=>a+b,0)/v20.length:null;
        const hi52=B.length?Math.max(...B.map(b=>b.h)):null;const rvol=avg&&isToday?db.v/(avg*fr):null;
        out.rows[x]={sym:x,last,chg:pc?(last/pc-1)*100:null,d:pc?last-pc:null,vol:db.v,hi:db.h,lo:db.l,avg,rvol,hi52,dist52:hi52?(last/hi52-1)*100:null,new52:hi52!=null&&db.h>=hi52}})}
    catch(e){out.err=e.message||'offline'}SCAN=out;SCANP=null;return out})()}
const kfmt=v=>v==null?'—':v>=1e9?n2(v/1e9,1)+'B':v>=1e6?n2(v/1e6,1)+'M':v>=1e3?n2(v/1e3,0)+'K':String(v);
function scanList(){if(!SCAN)return[];const R=SCAN.rows;const okP=r=>!scMin||(r.last??r.price)>=5;
  const nm=x=>ASSETS&&ASSETS.find(a=>a[0]===x)?.[1]||'';
  if(scTab==='gain'||scTab==='lose')return(SCAN[scTab]).map(g=>({sym:g.symbol,last:g.price,chg:g.percent_change,d:g.change,vol:R[g.symbol]?.vol,rvol:R[g.symbol]?.rvol,nm:nm(g.symbol)})).filter(okP).slice(0,30);
  if(scTab==='act')return SCAN.act.map(a=>({...(R[a.symbol]||{}),sym:a.symbol,vol:a.volume,trades:a.trade_count,nm:nm(a.symbol)})).filter(r=>r.last==null||okP(r)).slice(0,30);
  const rows=Object.values(R).filter(okP).map(r=>({...r,nm:nm(r.sym)}));
  if(scTab==='rvol')return rows.filter(r=>r.rvol>=1.5).sort((a,b)=>b.rvol-a.rvol);
  if(scTab==='h52')return rows.filter(r=>r.dist52!=null&&r.dist52>=-3).sort((a,b)=>b.dist52-a.dist52);
  return rows.filter(r=>r.hi&&r.last>=r.hi*0.997&&r.chg>0).sort((a,b)=>b.chg-a.chg)}
const SC_HELP={gain:'Biggest % gains today across the market (Alpaca movers). Big gappers are volatile: size small.',lose:'Biggest % drops today. Falling knives: wait for a base before buying.',act:'Most shares traded today. Liquid names fill fast and with tight spreads.',rvol:'Volume today vs the 20-day average, adjusted for the time of day. RVOL 2 = twice the normal pace: something is going on.',h52:'Within 3% of the 52-week high. ★ = made a new 52-week high today. Breakouts often start here.',hod:'Trading at the high of the day and up. Strength right now, good for momentum day trades.'};
function viewScan(v){if(!alpOk()){v.innerHTML=`<div class="page"><h1>Scanner</h1><div class="card"><div class="empty"><b>The scanner uses Alpaca market data</b>Click “Connect with Alpaca” in <a href="#ajustes">Settings → Market data</a>. It’s free.</div></div></div>`;return}
  const draw=()=>{const L=scanList();const busy=!SCAN&&SCANP;
    v.innerHTML=`<div class="page"><div style="display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><h1>Scanner</h1><div class="subt" style="margin-bottom:0">Find stocks that are moving. ${SCAN?`Updated ${tNY(SCAN.at)} ET · ${session().t}`:''}</div></div>
      <div style="margin-left:auto;display:flex;gap:10px;align-items:center"><label class="chkl"><input type="checkbox" id="scmin" ${scMin?'checked':''}> Hide stocks under $5</label><button class="btn" id="scref">${IC.replay.replace('<svg','<svg width="14" height="14"')} Refresh</button></div></div>
      <div class="seg sctabs">${SC_TABS.map(([k,l])=>`<button class="${scTab===k?'on':''}" data-sc="${k}">${l}</button>`).join('')}</div>
      <div class="hint" style="margin:0 0 10px">${SC_HELP[scTab]}</div>
      <div class="card" style="padding:0;overflow:auto">${busy?'<div class="empty">Scanning the market…</div>':SCAN?.err?`<div class="empty"><b>Scanner unavailable</b>${esc(SCAN.err)}</div>`:L.length?`<table class="sctbl"><thead><tr><th>Symbol</th><th class="n">Last</th><th class="n">Change</th><th class="n">Volume (IEX)</th><th class="n">RVOL</th><th class="n">vs 52w high</th><th></th></tr></thead><tbody>${L.map(r=>`<tr data-go="${r.sym}"><td style="white-space:nowrap">${logo(r.sym,20)}<b>${r.sym}</b> <span class="muted nmc">${esc((r.nm||'').slice(0,34))}</span></td><td class="n">${px(r.last)}</td><td class="n ${cls(r.chg)}"><b>${pct(r.chg)}</b></td><td class="n">${kfmt(r.vol)}</td><td class="n ${r.rvol>=2?'warnc':''}">${r.rvol!=null?n2(r.rvol,1)+'x':'—'}</td><td class="n">${r.dist52!=null?(r.new52?'★ new high':pct(r.dist52,1)):'—'}</td><td class="n" style="white-space:nowrap"><button class="btn sm" data-wl="${r.sym}" ${S.watchlist.includes(r.sym)?'disabled':''}>${S.watchlist.includes(r.sym)?'✓ In watchlist':'+ Watchlist'}</button> <button class="btn sm pri" data-op="${r.sym}">Chart</button></td></tr>`).join('')}</tbody></table>`:`<div class="empty"><b>Nothing here right now</b>${session().k==='open'?'Try another tab or refresh in a minute.':'The market is '+session().t.toLowerCase()+'. Lists show the last session.'}</div>`}</div>
      <div class="muted" style="font-size:11px;margin-top:8px">Gainers, losers and most active come from Alpaca’s market-wide screener. Unusual volume and highs scan your watchlist, the most active stocks and popular names, using IEX volume (a slice of total volume, so compare ratios, not raw numbers). Not advice.</div></div>`;
    v.querySelectorAll('[data-sc]').forEach(b=>b.onclick=()=>{scTab=b.dataset.sc;localStorage.setItem('zenithdesk.scTab',scTab);draw()});
    v.querySelector('#scmin').onchange=e=>{scMin=e.target.checked;localStorage.setItem('zenithdesk.scMin',scMin?'1':'0');draw()};
    v.querySelector('#scref').onclick=()=>{SCAN=null;scanLoad(true).then(()=>{if(route()==='scanner')draw()});draw()};
    v.querySelectorAll('[data-wl]').forEach(b=>b.onclick=e=>{e.stopPropagation();wlAdd(b.dataset.wl);draw()});
    v.querySelectorAll('[data-go]').forEach(r=>r.onclick=e=>{if(e.target.closest('[data-wl]'))return;const x=r.dataset.go;if(!S.watchlist.includes(x))S.watchlist.push(x);selectSym(x);location.hash='operar'})};
  draw();if(!SCAN||Date.now()-SCAN.at>60000)scanLoad().then(()=>{if(route()==='scanner')draw()})}
