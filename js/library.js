'use strict';
/* ---------- stock library (all US stocks & ETFs) ---------- */
// ASSETS rows: [symbol, name, exchange, flags] flags: s=shortable, e=ETF-like, f=fractionable
let ASSETS=null,ASSETS_SRC='',libBusy=null;const libAsked=new Set();
const POPULAR=['SPY','QQQ','IWM','DIA','AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA','AMD','AVGO','NFLX','JPM','BAC','XOM','COST','WMT','PLTR','COIN','MSTR','SMCI','MU','INTC','UBER','SHOP','SOFI','HOOD','BA','DIS','NKE','KO','PEP','V','MA','LLY','UNH','TLT','GLD'];
try{const c=JSON.parse(localStorage.getItem('zenithdesk.assets')||'null');if(c&&c.rows&&c.rows.length>1000){ASSETS=c.rows;ASSETS_SRC=c.src;if(Date.now()-c.at>3*864e5)setTimeout(()=>libLoad(true).catch(()=>{}),5000)}}catch(e){}
const etfLike=n=>/\b(ETF|ETN|Fund|Trust|Shares|iShares|SPDR|ProShares|Direxion|Invesco|Vanguard|Index)\b/i.test(n);
async function libLoad(force){if(ASSETS&&!force)return ASSETS;if(libBusy)return libBusy;
  libBusy=(async()=>{let rows=null,src='';
    if(alpOk()){const r=await fetch('https://paper-api.alpaca.markets/v2/assets?status=active&asset_class=us_equity',{headers:alpHeaders()});
      if(r.ok){const j=await r.json();rows=j.filter(a=>a.tradable&&!/[^A-Z.]/.test(a.symbol)).map(a=>[a.symbol,(a.name||'').replace(/\s+(Common Stock|Class [A-C] Common Stock|Ordinary Shares).*$/i,'').slice(0,70),(a.exchange||'').replace('NYSEARCA','ARCA'),(a.shortable?'s':'')+(etfLike(a.name||'')?'e':'')+(a.fractionable?'f':'')]);src='Alpaca'}}
    if(!rows&&S.settings.apiKey){const r=await fetch('https://finnhub.io/api/v1/stock/symbol?exchange=US&token='+encodeURIComponent(S.settings.apiKey));
      if(r.ok){const j=await r.json();rows=j.filter(a=>/Common Stock|ETP|ADR|REIT/i.test(a.type||'')&&!/[^A-Z.]/.test(a.symbol)).map(a=>[a.symbol,(a.description||'').slice(0,70),({XNAS:'NASDAQ',XNYS:'NYSE',ARCX:'ARCA',XASE:'AMEX',BATS:'BATS'})[a.mic]||a.mic||'',(/ETP/.test(a.type)||etfLike(a.description||'')?'e':'')]);src='Finnhub'}}
    if(!rows)throw new Error('Connect Alpaca or Finnhub in Settings to load the full stock list.');
    rows.sort((a,b)=>a[0]<b[0]?-1:1);ASSETS=rows;ASSETS_SRC=src;
    try{localStorage.setItem('zenithdesk.assets',JSON.stringify({rows,src,at:Date.now()}))}catch(e){}
    return rows})();
  try{return await libBusy}finally{libBusy=null}}
function libSearch(q,f){if(!ASSETS)return[];const Q=q.trim().toUpperCase(),words=Q.split(/\s+/).filter(Boolean);const out=[];
  for(const a of ASSETS){if(f.ex&&f.ex!=='all'&&a[2]!==f.ex)continue;if(f.type==='etf'&&!a[3].includes('e'))continue;if(f.type==='stock'&&a[3].includes('e'))continue;if(f.short&&!a[3].includes('s'))continue;
    if(!Q){out.push([a,3]);continue}
    const n=a[1].toUpperCase();let sc=a[0]===Q?0:a[0].startsWith(Q)?1:words.every(w=>n.includes(w))?2:-1;if(sc>=0)out.push([a,sc])}
  out.sort((x,y)=>x[1]-y[1]||(x[1]===1?x[0][0].length-y[0][0].length:0)||(x[0][0]<y[0][0]?-1:1));return out.map(x=>x[0])}
let libQ='',libF={ex:'all',type:'all',short:false,tab:'all'},libLimit=150;
const viewLib=v=>{const pop=POPULAR.map(s=>ASSETS&&ASSETS.find(a=>a[0]===s)||[s,'','','']);
  const base=libF.tab==='popular'?pop:libF.tab==='watch'?S.watchlist.map(s=>ASSETS&&ASSETS.find(a=>a[0]===s)||[s,'','','']):null;
  const list=base?base.filter(a=>!libQ||a[0].includes(libQ.toUpperCase())||a[1].toUpperCase().includes(libQ.toUpperCase())):libSearch(libQ,libF);
  const exs=ASSETS?[...new Set(ASSETS.map(a=>a[2]).filter(Boolean))].sort():[];
  v.innerHTML=`<div class="page"><div class="ph"><div><h1>Stock library</h1><div class="subt" style="margin-bottom:0">${ASSETS?`${ASSETS.length.toLocaleString('en-US')} US stocks and ETFs you can trade · from ${ASSETS_SRC}`:'Every US stock and ETF, searchable by ticker or company name.'}</div></div>
    <div style="display:flex;gap:6px">${[['all','All'],['popular','Popular'],['watch','My watchlist']].map(([k,l])=>`<button class="btn sm ${libF.tab===k?'pri':''}" data-tab="${k}">${l}</button>`).join('')}</div></div>
   <div class="card flat" style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <input id="lq" value="${esc(libQ)}" placeholder="Search ticker or company, e.g. TSLA or “coca cola”" style="flex:1;min-width:220px" autocomplete="off" spellcheck="false">
    ${libF.tab==='all'?`<select id="lex" style="width:auto"><option value="all">All exchanges</option>${exs.map(x=>`<option ${libF.ex===x?'selected':''}>${x}</option>`).join('')}</select>
    <select id="lty" style="width:auto"><option value="all">Stocks &amp; ETFs</option><option value="stock" ${libF.type==='stock'?'selected':''}>Stocks only</option><option value="etf" ${libF.type==='etf'?'selected':''}>ETFs &amp; funds</option></select>
    ${ASSETS_SRC==='Alpaca'?`<label class="chkl"><input type="checkbox" id="lsh" ${libF.short?'checked':''}> Shortable</label>`:''}`:''}
    ${ASSETS?`<button class="btn sm" id="lrf" title="Reload the list">↻</button>`:''}</div>
   <div class="card flat">${!ASSETS&&libF.tab==='all'?`<div class="empty" id="lload"><b>Loading the full list…</b>${hasData()||alpOk()?'':'Connect Alpaca or Finnhub in Settings to load every stock.'}</div>`:
    list.length?`<table><thead><tr><th>Symbol</th><th>Name</th><th>Exchange</th><th class="n">Last</th><th class="n">Today</th><th></th></tr></thead><tbody>${list.slice(0,libLimit).map(a=>{const q=Q[a[0]]||{};const inW=S.watchlist.includes(a[0]);
      return`<tr><td style="white-space:nowrap">${logo(a[0],20)}<a href="#" data-open="${a[0]}"><b>${a[0]}</b></a>${a[3].includes('e')?' <span class="pill" style="font-size:10px">ETF</span>':''}</td><td class="ink2">${esc(a[1]||'')}</td><td class="muted">${esc(a[2]||'')}</td><td class="n">${q.last!=null?px(q.last):'—'}</td><td class="n ${cls(q.dp)}">${q.dp!=null?pct(q.dp):'—'}</td>
      <td class="n" style="white-space:nowrap"><button class="btn sm" data-open="${a[0]}">Chart</button> <button class="btn sm ${inW?'':'pri'}" data-w="${a[0]}">${inW?'✓ Watching':'+ Watchlist'}</button></td></tr>`}).join('')}</tbody></table>
      ${list.length>libLimit?`<div style="text-align:center;margin-top:10px"><button class="btn sm" id="lmore">Show more (${(list.length-libLimit).toLocaleString('en-US')} left)</button></div>`:''}`:'<div class="empty"><b>No matches</b>Try another ticker or name.</div>'}</div></div>`;
  const q=id=>v.querySelector('#'+id);
  let t;q('lq').oninput=()=>{clearTimeout(t);t=setTimeout(()=>{libQ=q('lq').value;libLimit=150;const pos=q('lq').selectionStart;viewLib(v);const i=v.querySelector('#lq');i.focus();i.setSelectionRange(pos,pos)},150)};
  v.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{libF.tab=b.dataset.tab;libLimit=150;viewLib(v)});
  if(q('lex'))q('lex').onchange=()=>{libF.ex=q('lex').value;viewLib(v)};if(q('lty'))q('lty').onchange=()=>{libF.type=q('lty').value;viewLib(v)};if(q('lsh'))q('lsh').onchange=()=>{libF.short=q('lsh').checked;viewLib(v)};
  if(q('lmore'))q('lmore').onclick=()=>{libLimit+=300;viewLib(v)};
  if(q('lrf'))q('lrf').onclick=()=>libLoad(true).then(()=>{viewLib(v);toast('Stock list updated')}).catch(e=>toast('Could not load',e.message,'down'));
  v.querySelectorAll('[data-open]').forEach(x=>x.onclick=e=>{e.preventDefault();const s=x.dataset.open;if(!S.watchlist.includes(s))S.watchlist.push(s);selectSym(s);location.hash='operar'});
  v.querySelectorAll('[data-w]').forEach(x=>x.onclick=()=>{const s=x.dataset.w;if(S.watchlist.includes(s))S.watchlist=S.watchlist.filter(w=>w!==s);else{S.watchlist.push(s);fetchQuote(s)}save();syncSubs();viewLib(v)});
  if(!ASSETS&&libF.tab==='all')libLoad().then(()=>{if(route()==='biblioteca')viewLib(v)}).catch(e=>{const el=v.querySelector('#lload');if(el)el.innerHTML=`<b>Couldn’t load the list</b>${esc(e.message)}`});
  // quotes for what is on screen (Alpaca: one snapshot call)
  if(prov()==='alpaca'&&hasData()){const vis=list.slice(0,Math.min(libLimit,150)).map(a=>a[0]).filter(s=>(!Q[s]||Q[s].last==null)&&!libAsked.has(s));vis.forEach(s=>libAsked.add(s));if(vis.length&&!viewLib._busy){viewLib._busy=true;fetchSnaps(vis.slice(0,150)).finally(()=>{viewLib._busy=false;if(route()==='biblioteca'&&!document.querySelector('#lq:focus'))viewLib(document.getElementById('view'))})}}
};

function wlAdd(x){if(x&&!S.watchlist.includes(x)){S.watchlist.push(x);save();syncSubs();fetchQuote(x);toast(x+' added to watchlist')}renderWL()}
function wlSug(q){const el=document.getElementById('wlsug');if(!el)return;q=q.trim();if(!q){el.innerHTML='';el.style.display='none';return}
  if(!ASSETS)libLoad().then(()=>{const i=document.getElementById('wladd');if(i&&i.value.trim())wlSug(i.value)}).catch(()=>{});
  const m=ASSETS?libSearch(q,{}).slice(0,8):[[sym(q),'','','']];
  el.style.display=m.length?'block':'none';
  el.innerHTML=m.map(a=>`<div class="it" data-add="${a[0]}">${logo(a[0],16)}<b>${a[0]}</b><span>${esc(a[1]||'')}</span>${S.watchlist.includes(a[0])?'<i>✓</i>':''}</div>`).join('')+`<div class="it more" data-lib="1">Browse all stocks…</div>`;
  el.querySelectorAll('[data-add]').forEach(x=>x.onmousedown=e=>{e.preventDefault();wlAdd(x.dataset.add);const i=document.getElementById('wladd');i.value='';wlSug('')});
  el.querySelector('[data-lib]').onmousedown=e=>{e.preventDefault();const i=document.getElementById('wladd');libPicker(i.value);i.value='';wlSug('')}}
function libPicker(q0,onPick,title){let q=q0||'',f={ex:'all',type:'all',short:false},lim=100;
  modal(`<h2>${esc(title||'Add to watchlist')}</h2><div class="subt" id="lpsub">${ASSETS?`${ASSETS.length.toLocaleString('en-US')} US stocks and ETFs`:'Loading the full list…'}</div>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="lpq" value="${esc(q)}" placeholder="Search ticker or company" autocomplete="off" spellcheck="false" style="flex:1;min-width:180px">
   <select id="lpt" style="width:auto"><option value="all">Stocks &amp; ETFs</option><option value="stock">Stocks only</option><option value="etf">ETFs &amp; funds</option></select></div>
   <div id="lpl" style="max-height:52vh;overflow:auto;margin-top:10px"></div>
   <div class="acts"><a href="#biblioteca" class="btn" onclick="closeModal()">Open full library</a><button class="btn pri" onclick="closeModal()">Done</button></div>`,m=>{
    const draw=()=>{const box=m.querySelector('#lpl');if(!box)return;
      const list=ASSETS?(q.trim()?libSearch(q,f):(f.type==='all'?POPULAR.map(s=>ASSETS.find(a=>a[0]===s)).filter(Boolean):libSearch('',f))):[];
      box.innerHTML=!ASSETS?'<div class="muted">Loading…</div>':list.length?`<table><tbody>${list.slice(0,lim).map(a=>{const w=S.watchlist.includes(a[0]);return`<tr><td style="width:96px;white-space:nowrap">${logo(a[0],18)}<b>${a[0]}</b></td><td class="ink2">${esc(a[1])}${a[3].includes('e')?' <span class="pill" style="font-size:10px">ETF</span>':''}</td><td class="muted">${esc(a[2])}</td><td class="n">${onPick?`<button class="btn sm pri" data-p="${a[0]}">Choose</button>`:`<button class="btn sm ${w?'':'pri'}" data-t="${a[0]}">${w?'✓ Added':'+ Add'}</button>`}</td></tr>`}).join('')}</tbody></table>${list.length>lim?`<div style="text-align:center;margin-top:8px"><button class="btn sm" id="lpm">Show more</button></div>`:''}`:'<div class="muted">No matches.</div>';
      if(!q.trim()&&f.type==='all'&&ASSETS)box.insertAdjacentHTML('afterbegin','<div class="muted" style="font-size:12px;margin-bottom:6px">Popular · type to search everything</div>');
      box.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{const s=b.dataset.t;if(S.watchlist.includes(s))S.watchlist=S.watchlist.filter(x=>x!==s);else{S.watchlist.push(s);fetchQuote(s)}save();syncSubs();renderWL();draw()});
      box.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{closeModal();onPick(b.dataset.p)});
      const mm=box.querySelector('#lpm');if(mm)mm.onclick=()=>{lim+=200;draw()}};
    let t;m.querySelector('#lpq').oninput=e=>{clearTimeout(t);t=setTimeout(()=>{q=e.target.value;lim=100;draw()},120)};
    m.querySelector('#lpt').onchange=e=>{f.type=e.target.value;draw()};
    draw();if(!ASSETS)libLoad().then(()=>{const sb2=m.querySelector('#lpsub');if(sb2)sb2.textContent=ASSETS.length.toLocaleString('en-US')+' US stocks and ETFs';draw()}).catch(e=>{const b=m.querySelector('#lpl');if(b)b.innerHTML=`<div class="muted">${esc(e.message)}</div>`})})}

