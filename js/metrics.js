'use strict';
/* ---------- usage metrics: a daily "I was here" for signed-in accounts + the owner's Admin > Metrics page (#metricas) ----------
   Server side: supabase/migration-15-usage-metrics.sql (usage_ping, admin_metrics, schema "metrics"). No third-party analytics. */
function usagePing(mark){if(typeof sb==='undefined'||!sb||!ME)return;
  const k='zenithdesk.ping.'+ME.id,d=ny().date;
  if(!mark){if(localStorage.getItem(k)===d)return;localStorage.setItem(k,d)}
  sb.rpc('usage_ping',{p_mark:mark||null}).then(({error})=>{if(error&&!mark)localStorage.removeItem(k)},()=>{if(!mark)localStorage.removeItem(k)})}
/* a browser that finished the tour before metrics existed reports it once */
function usageTourSeen(){if(!ME||!tourDone())return;const k='zenithdesk.ping.tour.'+ME.id;if(localStorage.getItem(k))return;localStorage.setItem(k,'1');usagePing('tour_seen')}

let MET=null,metBusy=false;
async function metLoad(){if(metBusy||!sb||!ME)return;metBusy=true;
  const {data,error}=await sb.rpc('admin_metrics');metBusy=false;
  MET=error?{at:Date.now(),err:/admin_metrics|function/i.test(error.message)&&!/Owner only/.test(error.message)?'missing':error.message}:{...data,at:Date.now()};
  if(route()==='metricas')render()}

const metPct=(a,n)=>n?Math.round(100*a/n)+'%':'–';
/* single-series bar chart over days, with a hover tooltip; one chart per measure (no shared axis) */
function metBars(rows,key,label){const W=640,H=150,P=24,n=rows.length,max=Math.max(1,...rows.map(r=>+r[key]||0)),bw=(W-P)/n;
  const y=v=>H-18-(H-30)*v/max,ticks=[0,Math.ceil(max/2),max].filter((v,i,a)=>a.indexOf(v)===i);
  const bars=rows.map((r,i)=>{const v=+r[key]||0,x=P+i*bw,h=H-18-y(v);
    return`<g class="mt-b" data-t="${esc(r.day)}" data-v="${v}">${v?`<rect x="${(x+1).toFixed(1)}" y="${y(v).toFixed(1)}" width="${Math.max(1,bw-2).toFixed(1)}" height="${Math.max(1,h).toFixed(1)}" rx="${Math.min(3,bw/3).toFixed(1)}" fill="var(--acc)"/>`:''}<rect x="${x.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/></g>`}).join('');
  const grid=ticks.map(t=>`<line x1="${P}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${P-5}" y="${y(t)+3.5}" text-anchor="end" fill="var(--ink3)" font-size="10">${t}</text>`).join('');
  const lab=[0,Math.floor(n/2),n-1].map((i,k)=>rows[i]?`<text x="${k===2?W:k?P+i*bw+bw/2:P}" y="${H-4}" text-anchor="${['start','middle','end'][k]}" fill="var(--ink3)" font-size="10">${esc(rows[i].day.slice(5))}</text>`:'').join('');
  return`<svg class="svgc mt-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}, last ${n} days">${grid}${bars}${lab}</svg>`}
function metHover(v){let tip=v.querySelector('.mt-tip');if(!tip){tip=document.createElement('div');tip.className='mt-tip';v.appendChild(tip)}
  v.querySelectorAll('.mt-ch').forEach(svg=>{const lbl=svg.closest('.card').dataset.l;
    svg.querySelectorAll('.mt-b').forEach(g=>{g.onmouseenter=g.ontouchstart=()=>{svg.querySelectorAll('.mt-b.on').forEach(x=>x.classList.remove('on'));g.classList.add('on');
      const r=g.getBoundingClientRect(),pr=v.getBoundingClientRect();tip.innerHTML=`<b>${g.dataset.v}</b> ${esc(lbl)}<div class="muted">${esc(g.dataset.t)}</div>`;
      tip.style.display='block';tip.style.left=Math.min(pr.width-140,Math.max(0,r.left-pr.left+r.width/2-60))+'px';tip.style.top=(r.top-pr.top-46)+'px'}});
    svg.onmouseleave=()=>{tip.style.display='none';svg.querySelectorAll('.mt-b.on').forEach(x=>x.classList.remove('on'))}})}
const metRow=(l,n,of,note)=>`<div class="mt-row"><div class="mt-l">${esc(l)}${note?`<span class="muted"> · ${note}</span>`:''}</div><div class="mt-bar"><i style="width:${of?Math.max(n?2:0,100*n/of):0}%"></i></div><div class="mt-n"><b>${n}</b><span class="muted">${of?metPct(n,of):''}</span></div></div>`;

V.metricas=v=>{
  if(!ME||!IS_ADMIN){v.innerHTML=`<div class="page"><h1>Metrics</h1><div class="subt">Only the owner of Zenith Desk can see this page.</div></div>`;return}
  if(!MET||Date.now()-(MET.at||0)>120000&&!metBusy){if(!MET)v.innerHTML=`<div class="page"><h1>Metrics</h1><div class="subt">Loading…</div></div>`;metLoad();if(!MET)return}
  if(MET.err){v.innerHTML=`<div class="page"><h1>Metrics</h1><div class="card">${MET.err==='missing'?'The metrics are not switched on in the database yet. Run <b>supabase/migration-15-usage-metrics.sql</b> in the Supabase SQL Editor.':'Could not load the metrics: '+esc(MET.err)}</div></div>`;return}
  const s=MET.summary||{},d=MET.daily||[],f=MET.funnel||[],t=MET.trades||{},rt=MET.retention||[],signed=(f[0]||{}).users||0;
  const tile=(l,val,h)=>`<div class="card stat"><div class="l">${l}</div><div class="v">${val??'–'}</div>${h?`<div class="muted mt-h">${h}</div>`:''}</div>`;
  const pc=x=>x==null?'–':Math.round(x)+'%';
  const cell=(a,n)=>{if(!n)return'<td class="muted">–</td>';const p=a/n;return`<td style="background:color-mix(in srgb,var(--acc) ${Math.round(8+p*55)}%,transparent)"><b>${metPct(a,n)}</b> <span class="mt-sm">${a}/${n}</span></td>`};
  const qn=id=>{const q=typeof QUESTS!=='undefined'&&QUESTS.find(x=>x.id===id);return q?q.t:id==='all'?'Finished every mission':id};
  v.innerHTML=`<div class="page mt-page"><div class="ph"><div><h1>Metrics <span class="pill">Owner only</span></h1>
      <div class="subt" style="margin-bottom:0">Real accounts only: simulated traders and your own account are left out. Days are New York days. Updated ${new Date(MET.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}.</div></div>
      <button class="btn sm" id="mtr">Refresh</button></div>
    <div class="mt-tiles">${tile('Signed up',s.signups,`${s.confirmed??0} confirmed e-mail`)}${tile('Active today',s.active_today)}${tile('Active, last 7 days',s.active_7d)}${tile('Active, last 30 days',s.active_30d)}
      ${tile('Came back next day',pc(s.d1_pct),'Day-1 retention')}${tile('Came back in week 2',pc(s.d7_pct),'Day 7–13')}${tile('Came back after a month',pc(s.d30_pct),'Day 30–59')}${tile('Trades per account',s.trades_per_user??'–',`median ${t.median??'–'}`)}</div>
    <div class="grid g2" style="margin-top:12px">
      <div class="card" data-l="active accounts"><h3>Active accounts per day <span class="muted">· last 60 days</span></h3>${metBars(d,'dau','Active accounts per day')}</div>
      <div class="card" data-l="new sign-ups"><h3>New sign-ups per day <span class="muted">· last 60 days</span></h3>${metBars(d,'signups','New sign-ups per day')}</div></div>
    <div class="card" style="margin-top:12px"><h3>Do people come back? <span class="muted">· by sign-up week, confirmed accounts</span></h3>
      <div class="hint" style="margin:-4px 0 10px">Each cell: share of that week's new accounts that opened the app again. “4/9” = 4 of the 9 accounts old enough to count.</div>
      <div style="overflow:auto"><table class="mt-tbl"><thead><tr><th>Week of</th><th>New</th><th>Next day</th><th>Week 2</th><th>After a month</th></tr></thead><tbody>
      ${rt.length?rt.map(r=>`<tr><td>${esc(r.cohort_week)}</td><td>${r.users}</td>${cell(r.d1,r.d1_n)}${cell(r.d7,r.d7_n)}${cell(r.d30,r.d30_n)}</tr>`).join(''):'<tr><td colspan="5" class="muted">No sign-ups yet.</td></tr>'}</tbody></table></div></div>
    <div class="grid g2" style="margin-top:12px">
      <div class="card"><h3>How far people get <span class="muted">· % of everyone who signed up</span></h3>${f.map(x=>metRow(x.label,x.users,signed)).join('')}</div>
      <div><div class="card"><h3>Closed trades per account <span class="muted">· confirmed accounts</span></h3>
          ${[['No trades yet',t.zero],['1 to 4',t.few],['5 to 19',t.some],['20 or more',t.many]].map(([l,n])=>metRow(l,n||0,(t.zero||0)+(t.few||0)+(t.some||0)+(t.many||0))).join('')}
          <div class="muted mt-h" style="margin-top:8px">Average ${t.avg??0} · median ${t.median??0} · ${t.traders_7d??0} accounts closed a trade in the last 7 days</div></div>
        <div class="card" style="margin-top:12px"><h3>First-week missions</h3>${(MET.missions||[]).length?(MET.missions||[]).map(m=>metRow(qn(m.quest),m.users,signed)).join(''):'<div class="muted">Nobody has finished a mission yet.</div>'}</div></div></div>
    <div class="hint" style="margin-top:14px">Activity before migration 15 is rebuilt from daily boxes, missions, League trades, chat, cloud saves and sign-ins, so older days are an estimate. The same numbers are in Supabase: <code>select * from metrics.summary</code>, <code>metrics.daily</code>, <code>metrics.retention</code>, <code>metrics.funnel</code>.</div></div>`;
  v.querySelector('#mtr').onclick=()=>{MET={...MET,at:0};metLoad()};metHover(v.querySelector('.mt-page'))};
