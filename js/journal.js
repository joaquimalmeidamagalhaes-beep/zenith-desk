'use strict';
/* ---------- métricas ---------- */
function closedTrades(f){return S.trades.filter(t=>t.closeTs&&(!f||f==='todos'||t.estilo===f)).map(t=>{const inAvg=t.inVal/t.inQty,outAvg=t.outQty?t.outVal/t.outQty:null;const net=t.pl-t.fees;
  const R=t.stopPlan&&Math.abs(inAvg-t.stopPlan)>0?net/(Math.abs(inAvg-t.stopPlan)*t.maxQty):null;return{...t,inAvg,outAvg,net,R,hold:t.closeTs-t.openTs}})}
function stats(tr){const w=tr.filter(t=>t.net>0),l=tr.filter(t=>t.net<=0);const g=w.reduce((a,t)=>a+t.net,0),p=-l.reduce((a,t)=>a+t.net,0);const Rs=tr.filter(t=>t.R!=null).map(t=>t.R);
  let eq=0,pk=0,dd=0;[...tr].sort((a,b)=>a.closeTs-b.closeTs).forEach(t=>{eq+=t.net;pk=Math.max(pk,eq);dd=Math.min(dd,eq-pk)});
  return{n:tr.length,net:g-p,wr:tr.length?w.length/tr.length*100:null,pf:p>0?g/p:(g>0?Infinity:null),avgW:w.length?g/w.length:null,avgL:l.length?-p/l.length:null,
    best:tr.length?Math.max(...tr.map(t=>t.net)):null,worst:tr.length?Math.min(...tr.map(t=>t.net)):null,expR:Rs.length?Rs.reduce((a,b)=>a+b,0)/Rs.length:null,exp$:tr.length?(g-p)/tr.length:null,
    hold:tr.length?tr.reduce((a,t)=>a+t.hold,0)/tr.length:null,fees:tr.reduce((a,t)=>a+t.fees,0),dd,semStop:tr.filter(t=>!t.stopPlan).length}}

/* ---------- DIÁRIO ---------- */
const SETUPS=['Breakout','VWAP pullback','Opening range breakout (ORB)','Gap and go','Reversal','Support/resistance','Trend (swing)','News/earnings','Other'];
const ERROS=['No plan','No stop','Widened stop','Exited too early','Held the loser','Size too big','FOMO','Revenge trade','Overtrading','Against the trend'];
const EMO=['Calm','Confident','Anxious','Afraid','Euphoric','Frustrated','Bored'];
let jFilter='todos';
V.diario=v=>{
  const tr=closedTrades(jFilter);const byDay={};tr.forEach(t=>{const d=ny(t.closeTs).date;(byDay[d]=byDay[d]||[]).push(t)});
  const td=todayNY();if(!byDay[td])byDay[td]=[];Object.keys(S.days).forEach(d=>{if((S.days[d].pre||S.days[d].pos)&&!byDay[d])byDay[d]=[]});
  const days=Object.keys(byDay).sort().reverse();
  v.innerHTML=`<div class="page"><div class="ph"><div><h1>Trade journal</h1><div class="subt" style="margin-bottom:0">Every closed trade lands here automatically. Tag the setup, mark mistakes and review.</div></div>
   <div style="display:flex;gap:6px">${[['todos','All'],['day','Day trade'],['swing','Swing']].map(([k,l])=>`<button class="btn sm ${jFilter===k?'pri':''}" data-f="${k}">${l}</button>`).join('')}</div></div>
   ${closedTrades().length?'':emptyNext('You don’t have any trades yet','Every trade you close shows up here with a review.')}
   ${days.map(d=>{const ts=byDay[d];const net=ts.reduce((a,t)=>a+t.net,0);const w=ts.filter(t=>t.net>0).length;const di=S.days[d]||{};
    return`<div class="card flat day"><div class="dh"><b>${dBR(d)}${d===td?' · today':''}</b><span class="pill ${cls(net)}">${s$(net)}</span><span class="muted">${ts.length} trade${ts.length===1?'':'s'}${ts.length?` · ${w} winner${w===1?'':'s'}`:''}</span>${di.lock?'<span class="pill down">daily lock hit</span>':''}${ts.length?`<span style="margin-left:auto" class="muted">${ts.filter(t=>t.reviewed).length}/${ts.length} reviewed</span>`:''}</div>
     ${ts.length?`<div style="overflow:auto"><table><thead><tr><th>Symbol</th><th>Side</th><th>Style</th><th>Entry → exit (ET)</th><th class="n">Qty</th><th class="n">Avg price</th><th class="n">Net P&L</th><th class="n">R</th><th>Setup</th><th></th></tr></thead><tbody>${ts.sort((a,b)=>a.openTs-b.openTs).map(t=>`<tr><td><b>${t.sym}</b></td><td><span class="pill ${t.dir==='long'?'up':'down'}">${t.dir==='long'?'Long':'Short'}</span></td><td>${t.estilo==='swing'?'Swing':'Day'}</td><td class="muted">${tNY(t.openTs)} → ${tNY(t.closeTs)} · ${dur(t.hold)}</td><td class="n">${t.maxQty}</td><td class="n">${px(t.inAvg)} → ${px(t.outAvg)}</td><td class="n ${cls(t.net)}"><b>${s$(t.net)}</b></td><td class="n ${cls(t.R)}">${t.R!=null?n2(t.R,2)+'R':'<span class="warnc">no stop</span>'}${(([a,b])=>` <span class="pscore ${a===b?'ok':a>=b-1?'mid':'bad'}" title="Plan checks passed">${a}/${b}</span>`)(planScore(t))}</td><td>${t.setup?esc(t.setup):'<span class="muted">—</span>'}</td><td class="n"><button class="btn sm ${t.reviewed?'':'pri'}" data-rv="${t.id}">${t.reviewed?'View':'Review'}</button></td></tr>`).join('')}</tbody></table></div>`:''}
     <div class="notes2"><label class="f">Pre-market plan<textarea data-day="${d}" data-k="pre" placeholder="Symbols in play, key levels, what I will NOT do today...">${esc(di.pre||'')}</textarea></label><label class="f">Post-market review<textarea data-day="${d}" data-k="pos" placeholder="Did I follow the plan? What to repeat? What to avoid tomorrow?">${esc(di.pos||'')}</textarea></label></div></div>`}).join('')}</div>`;
  v.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{jFilter=b.dataset.f;render()});
  v.querySelectorAll('[data-rv]').forEach(b=>b.onclick=()=>review(b.dataset.rv));
  v.querySelectorAll('textarea[data-day]').forEach(t=>t.addEventListener('change',()=>{dayInfo(t.dataset.day)[t.dataset.k]=t.value;save();toast('Note saved')}));
};
function review(id){const t0=S.trades.find(x=>x.id===id);const t=closedTrades().find(x=>x.id===id);const fills=S.fills.filter(f=>t0.fills.includes(f.id));
  const st={setup:t0.setup,erros:[...(t0.erros||[])],nota:t0.nota||0};
  modal(`<h2>${t.sym} · ${t.dir==='long'?'Long':'Short'} <span class="${cls(t.net)}">${s$(t.net)}</span></h2>
  <div class="subt">${dBR(ny(t.openTs).date)} · ${tNY(t.openTs)} → ${tNY(t.closeTs)} ET · ${dur(t.hold)} · ${t.R!=null?n2(t.R,2)+'R':'no planned stop'}${t.stopMoves?` · stop widened ${t.stopMoves}x`:''}</div>${arvHTML(t)}
  <div class="box" style="margin-bottom:14px"><table><tbody>${fills.map(f=>`<tr><td class="muted">${ny(f.ts).hh}</td><td class="${f.side==='buy'?'up':'down'}">${f.side==='buy'?'Buy':'Sell'}</td><td class="n">${f.qty}</td><td class="n">${px(f.px)}</td><td class="n ${cls(f.realized)}">${f.realized?s$(f.realized-f.fee):''}</td></tr>`).join('')}</tbody></table>
  <div class="muted" style="display:flex;gap:16px;font-size:12px;margin-top:6px;padding:0 4px">${t.stopPlan?`<span>Planned stop ${px(t.stopPlan)}</span>`:''}${t.alvoPlan?`<span>Target ${px(t.alvoPlan)}</span>`:''}<span>Fees ${$(t.fees)}</span></div></div>
  <label class="f">Setup<div class="chips" id="cs">${SETUPS.map(x=>`<span class="chip ${st.setup===x?'on':''}" data-v="${x}">${x}</span>`).join('')}</div></label>
  <label class="f" style="margin-top:12px">Mistakes<div class="chips" id="ce">${ERROS.map(x=>`<span class="chip bad ${st.erros.includes(x)?'on':''}" data-v="${x}">${x}</span>`).join('')}</div></label>
  <div class="fgrid" style="margin-top:12px"><label class="f">How I felt<select name="emo"><option value="">—</option>${EMO.map(x=>`<option ${t0.emocao===x?'selected':''}>${x}</option>`).join('')}</select></label>
  <label class="f">Execution rating<div class="stars" id="stars">${[1,2,3,4,5].map(i=>`<span data-i="${i}" class="${i<=st.nota?'on':''}">★</span>`).join('')}</div></label>
  <label class="f full">Notes <a href="#" id="arvnote" style="font-size:11.5px;margin-left:8px">+ add the automatic review</a><textarea name="notas" placeholder="Why I entered, what I saw on the chart, what I’d do differently">${esc(t0.notas||'')}</textarea></label></div>
  <div class="acts"><button class="btn dangero" id="del" style="margin-right:auto">Delete trade</button><button class="btn" id="tcard">🖼️ Share card</button><button class="btn" onclick="closeModal()">Close</button><button class="btn pri" id="ok">Save review</button></div>`,m=>{
   arvFill(m,t,t0);m.querySelector('#tcard').onclick=()=>myTradeCard(t);m.querySelector('#arvnote').onclick=e=>{e.preventDefault();const ta=m.querySelector('[name=notas]');let X=null;try{X=JSON.parse(e.target.dataset.x||'null')}catch(_){}const tx=autoText(t,X);if(!ta.value.includes('Auto review:'))ta.value=(ta.value?ta.value+'\n':'')+tx};
   m.querySelectorAll('#cs .chip').forEach(c=>c.onclick=()=>{st.setup=st.setup===c.dataset.v?'':c.dataset.v;m.querySelectorAll('#cs .chip').forEach(x=>x.classList.toggle('on',x.dataset.v===st.setup))});
   m.querySelectorAll('#ce .chip').forEach(c=>c.onclick=()=>{const v=c.dataset.v;st.erros=st.erros.includes(v)?st.erros.filter(x=>x!==v):[...st.erros,v];c.classList.toggle('on')});
   m.querySelectorAll('#stars span').forEach(s=>s.onclick=()=>{st.nota=+s.dataset.i;m.querySelectorAll('#stars span').forEach(x=>x.classList.toggle('on',+x.dataset.i<=st.nota))});
   m.querySelector('#ok').onclick=()=>{Object.assign(t0,{setup:st.setup,erros:st.erros,nota:st.nota,emocao:val(m,'emo'),notas:val(m,'notas'),reviewed:true});save();closeModal();render();toast('Review saved')};
   const del=m.querySelector('#del');del.onclick=()=>{if(!del.dataset.c){del.dataset.c=1;del.textContent='Confirm: delete and reverse cash';return}
     const ids=new Set(t0.fills);S.fills.filter(f=>ids.has(f.id)).forEach(f=>{S.cash+=(f.side==='buy'?f.qty*f.px:-f.qty*f.px)+f.fee});S.fills=S.fills.filter(f=>!ids.has(f.id));S.trades=S.trades.filter(x=>x.id!==id);save();closeModal();render();toast('Trade deleted','Cash was recalculated.')}})}

/* ---------- RELATÓRIOS ---------- */
let rFilter='todos',calMonth=null;
V.relatorios=v=>{
  const tr=closedTrades(rFilter);const s=stats(tr);calMonth=calMonth||todayNY().slice(0,7);
  const daily={};tr.forEach(t=>{const d=ny(t.closeTs).date;daily[d]=(daily[d]||0)+t.net});
  const st=(l,x,c,h)=>`<div class="card stat" title="${esc(h||'')}"><div class="l">${l}</div><div class="v ${c||''}">${x}</div></div>`;
  const group=kf=>{const g={};tr.forEach(t=>{const k=kf(t);(g[k]=g[k]||[]).push(t)});return Object.entries(g).map(([k,a])=>({k,n:a.length,net:a.reduce((x,t)=>x+t.net,0)}))};
  const byHour=group(t=>{const m=ny(t.openTs).min;return m<570?'Pre-market':m>=960?'After-hours':(h=>((h+11)%12+1)+(h<12?' AM':' PM'))(Math.floor(m/60))}).sort((a,b)=>hourOrd(a.k)-hourOrd(b.k));
  const bySetup=group(t=>t.setup||'No setup').sort((a,b)=>b.net-a.net);
  const byDow=group(t=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][ny(t.openTs).dow]);
  const bySide=group(t=>t.dir==='long'?'Long':'Short');
  const bySym=group(t=>t.sym).sort((a,b)=>b.net-a.net).slice(0,8);
  const errs={};tr.forEach(t=>(t.erros||[]).forEach(e=>{errs[e]=errs[e]||{n:0,net:0};errs[e].n++;errs[e].net+=t.net}));
  v.innerHTML=`<div class="page"><div class="ph"><div><h1>Reports</h1><div class="subt" style="margin-bottom:0">${s.n} closed trade${s.n===1?'':'s'}${rFilter!=='todos'?' · '+(rFilter==='day'?'day trades':'swing'):''}. Figures are net of fees.</div></div>
   <div style="display:flex;gap:6px;flex-wrap:wrap">${[['todos','All'],['day','Day trade'],['swing','Swing']].map(([k,l])=>`<button class="btn sm ${rFilter===k?'pri':''}" data-f="${k}">${l}</button>`).join('')}<button class="btn sm" id="csv">Export CSV</button></div></div>
   <div class="grid g6">${st('Net P&L',s$(s.net),cls(s.net))}${st('Win rate',s.wr==null?'—':n2(s.wr,0)+'%')}${st('Profit factor',s.pf===Infinity?'∞':n2(s.pf,2),s.pf==null?'':s.pf>=1?'up':'down','Gross wins ÷ gross losses')}${st('Expectancy',s.expR!=null?(s.expR>0?'+':'')+n2(s.expR,2)+'R':s$(s.exp$),cls(s.expR??s.exp$),'Average result per trade, in multiples of risk')}${st('Avg win',$(s.avgW),'up')}${st('Avg loss',$(s.avgL),'down')}
   ${st('Largest win',s$(s.best),'up')}${st('Largest loss',s$(s.worst),'down')}${st('Max drawdown',s$(s.dd),s.dd<0?'down':'','Largest drop from a peak in the equity curve')}${st('Avg hold time',s.hold?dur(s.hold):'—')}${st('Fees paid',$(s.fees))}${st('Trades without a stop',s.n?s.semStop+' of '+s.n:'—',s.semStop?'warnc':'')}</div>
   <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Equity curve</h3>${eqChart(tr)}</div><div class="card"><h3>Daily P&L (last 30)</h3>${dayBars(daily)}</div></div>
   <div style="margin-top:12px">${plusInsights(tr)}</div>
   <div class="grid g2" style="margin-top:12px"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0">Calendar</h3><div style="display:flex;gap:6px;align-items:center"><button class="btn sm" id="cp">‹</button><b style="min-width:70px;text-align:center">${mesBR(calMonth)}</b><button class="btn sm" id="cn">›</button></div></div>${calendar(calMonth,daily)}</div>
    <div class="card"><h3>By entry time (ET)</h3>${hbars(byHour)}<h3 style="margin-top:16px">By weekday</h3>${hbars(byDow)}</div></div>
   <div class="grid g3" style="margin-top:12px"><div class="card"><h3>By setup</h3>${hbars(bySetup)}</div><div class="card"><h3>By symbol</h3>${hbars(bySym)}</div><div class="card"><h3>Long vs. short</h3>${hbars(bySide)}<h3 style="margin-top:16px">What each mistake cost</h3>${Object.keys(errs).length?`<table><tbody>${Object.entries(errs).sort((a,b)=>a[1].net-b[1].net).map(([k,x])=>`<tr><td style="padding-left:0">${esc(k)}</td><td class="n muted">${x.n}x</td><td class="n ${cls(x.net)}" style="padding-right:0">${s$(x.net)}</td></tr>`).join('')}</tbody></table>`:'<div class="muted">Mark mistakes in your reviews to see what each one costs.</div>'}</div></div></div>`;
  v.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{rFilter=b.dataset.f;render()});
  const mv=k=>{let[y,m]=calMonth.split('-').map(Number);m+=k;if(m<1){m=12;y--}if(m>12){m=1;y++}calMonth=`${y}-${String(m).padStart(2,'0')}`;render()};
  document.getElementById('cp').onclick=()=>mv(-1);document.getElementById('cn').onclick=()=>mv(1);
  document.getElementById('csv').onclick=()=>{const rows=[['symbol','side','style','opened','closed','qty','entry_price','exit_price','net_pnl','fees','r','planned_stop','setup','mistakes','emotion','rating','notes']];
    closedTrades(rFilter).forEach(t=>rows.push([t.sym,t.dir,t.estilo,new Date(t.openTs).toISOString(),new Date(t.closeTs).toISOString(),t.maxQty,t.inAvg.toFixed(4),t.outAvg?.toFixed(4),t.net.toFixed(2),t.fees.toFixed(2),t.R!=null?t.R.toFixed(2):'',t.stopPlan??'',t.setup,(t.erros||[]).join('; '),t.emocao,t.nota||'',t.notas||'']));
    download(fileSlug()+'-trades.csv',rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\n'),'text/csv')};
};
const mesBR=ym=>{const[y,m]=ym.split('-');return['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m-1]+' '+y};
const hourOrd=k=>k==='Pre-market'?-1:k==='After-hours'?99:(h=>h)(((+k.split(' ')[0])%12)+(k.endsWith('PM')?12:0));
const fileSlug=()=>APP_NAME.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function eqChart(tr){const pts=[0];[...tr].sort((a,b)=>a.closeTs-b.closeTs).forEach(t=>pts.push(pts[pts.length-1]+t.net));
  if(pts.length<2)return'<div class="empty" style="padding:50px 0"><b>No closed trades yet</b>Your curve will show up here.</div>';
  const W=600,H=200,P=24;let mn=Math.min(...pts),mx=Math.max(...pts);if(mx-mn<1){mx+=1;mn-=1}const x=i=>P+i*(W-2*P)/(pts.length-1),y=v=>H-P-(v-mn)/(mx-mn)*(H-2*P);
  const d=pts.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ');const c=pts[pts.length-1]>=0?'var(--up)':'var(--down)';
  return`<svg class="svgc" viewBox="0 0 ${W} ${H}"><line x1="${P}" x2="${W-P}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line2)" stroke-dasharray="4 4"/><path d="${d} L${x(pts.length-1)} ${y(0)} L${x(0)} ${y(0)}Z" fill="${c}" opacity=".1"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2"/><text x="${W-P}" y="14" fill="var(--ink)" font-size="12" font-weight="600" text-anchor="end">${s$(pts[pts.length-1])}</text></svg>`}
function dayBars(daily){const ks=Object.keys(daily).sort().slice(-30);if(!ks.length)return'<div class="empty" style="padding:50px 0"><b>No trading days yet</b></div>';
  const W=600,H=200,P=16;const mx=Math.max(1,...ks.map(k=>Math.abs(daily[k])));const bw=Math.min(40,(W-2*P)/ks.length);const z=H/2;
  return`<svg class="svgc" viewBox="0 0 ${W} ${H}"><line x1="${P}" x2="${W-P}" y1="${z}" y2="${z}" stroke="var(--line2)"/>${ks.map((k,i)=>{const v=daily[k],h=Math.abs(v)/mx*(H/2-P);return`<rect x="${P+i*bw+bw*.15}" y="${v>=0?z-h:z}" width="${bw*.7}" height="${Math.max(1,h)}" rx="2" fill="${v>=0?'var(--up)':'var(--down)'}"><title>${dBR(k)}: ${s$(v)}</title></rect>`}).join('')}</svg>`}
function calendar(ym,daily){const[y,m]=ym.split('-').map(Number);const first=new Date(Date.UTC(y,m-1,1)).getUTCDay();const days=new Date(Date.UTC(y,m,0)).getUTCDate();let h=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<div class="h">${d}</div>`).join('');
  for(let i=0;i<first;i++)h+='<div></div>';let tot=0;
  for(let d=1;d<=days;d++){const k=`${ym}-${String(d).padStart(2,'0')}`;const v=daily[k];const wd=(first+d-1)%7;if(v!=null)tot+=v;h+=`<div class="d ${v>0?'pos':v<0?'neg':''} ${wd===0||wd===6||HOL.has(k)?'off':''}"><div class="n">${d}</div>${v!=null?`<div class="p ${cls(v)}">${s$(v)}</div>`:''}</div>`}
  return`<div class="cal">${h}</div><div class="muted" style="margin-top:8px;font-size:12px">Month total: <b class="${cls(tot)}">${s$(tot)}</b></div>`}
function hbars(rows){if(!rows.length)return'<div class="muted">No data yet.</div>';const mx=Math.max(1,...rows.map(r=>Math.abs(r.net)));
  return rows.map(r=>`<div style="display:grid;grid-template-columns:120px 1fr 100px;gap:8px;align-items:center;margin:5px 0;font-size:12px"><span class="ink2" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.k)}">${esc(r.k)}</span><div style="height:8px;background:var(--bg2);border-radius:4px;position:relative"><i style="position:absolute;top:0;bottom:0;left:0;width:${Math.abs(r.net)/mx*100}%;background:${r.net>=0?'var(--up)':'var(--down)'};border-radius:4px"></i></div><span class="${cls(r.net)}" style="text-align:right">${s$(r.net)} <span class="muted">${r.n}</span></span></div>`).join('')}

/* ---------- ORDENS ---------- */
let oFilter='todas';
V.ordens=v=>{
  const os=S.orders.filter(o=>oFilter==='todas'||o.status===oFilter).sort((a,b)=>b.createdAt-a.createdAt).slice(0,400);
  v.innerHTML=`<div class="page"><div class="ph"><div><h1>Orders &amp; fills</h1><div class="subt" style="margin-bottom:0">Full history, including rejected orders and why.</div></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap">${['todas','aberta','executada','cancelada','expirada','rejeitada'].map(k=>`<button class="btn sm ${oFilter===k?'pri':''}" data-f="${k}">${k==='todas'?'All':STATUSL[k]}</button>`).join('')}</div></div>
  <div class="card flat">${os.length?`<table><thead><tr><th>Created</th><th>Symbol</th><th>Side</th><th>Type</th><th class="n">Qty</th><th class="n">Limit</th><th class="n">Stop</th><th class="n">Fill price</th><th>Status</th><th>Details</th></tr></thead><tbody>${os.map(o=>`<tr><td class="muted">${dtBR(o.createdAt)}</td><td><b>${o.sym}</b></td><td class="${o.side==='buy'?'up':'down'}">${o.side==='buy'?'Buy':'Sell'}</td><td>${TYPE[o.type]}${o.reduceOnly?' · protective':''}</td><td class="n">${o.qty}</td><td class="n">${px(o.limit)}</td><td class="n">${px(o.stop)}</td><td class="n">${px(o.fillPx)}</td><td><span class="pill ${o.status==='executada'?'up':o.status==='rejeitada'?'down':o.status==='aberta'?'acc':''}">${STATUSL[o.status]}</span></td><td class="muted" style="white-space:normal;min-width:220px">${esc(o.reason||(o.filledAt?'at '+tBR(o.filledAt):''))}</td></tr>`).join('')}</tbody></table>`:'<div class="empty"><b>No orders</b>Your orders show up here after you buy or sell.</div>'}</div></div>`;
  v.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{oFilter=b.dataset.f;render()});
};

