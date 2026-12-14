'use strict';
/* ---------- friends: watchlist + closed trades of people in your leagues ---------- */
const FRV={};
function friendHTML(id){const f=FRV[id];if(!f){sb.rpc('friend_view',{p_user:id}).then(({data,error})=>{FRV[id]=error?{err:/function|schema cache/i.test(error.message)?'Run migration-7-social.sql in Supabase to see friends’ watchlists and trades.':error.message}:data;if(route()==='perfil'&&profFor===id)viewPerfil(document.getElementById('view'))});FRV[id]={loading:1}}
  const F=FRV[id];if(F.loading)return'<div class="card"><div class="muted">Loading watchlist and trades…</div></div>';if(F.err)return`<div class="card"><div class="muted">${esc(F.err)}</div></div>`;
  const wl=F.watchlist,tr=F.trades;const mine=new Set(S.watchlist);const miss=(wl||[]).filter(x=>!mine.has(x));
  const md={league:'League',sim:'Simulator',alpaca:'Alpaca'};const wins=(tr||[]).filter(t=>+t.pl>0).length;
  return`<div class="grid g2 frg"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">👀 ${esc(F.username)}’s watchlist</h3>${wl&&wl.length?`<button class="btn sm pri" id="fcopy" ${miss.length?'':'disabled'}>${miss.length?`Copy ${miss.length} to mine`:'All in yours ✓'}</button>`:''}</div>
     ${wl==null?'<div class="muted" style="margin-top:10px">Not shared.</div>':wl.length?`<div class="fwl">${wl.map(x=>`<a href="#" class="fsym ${mine.has(x)?'have':''}" data-fs="${x}" title="${mine.has(x)?'Already in your watchlist':'Open chart'}">${logo(x,18)}<b>${x}</b>${mine.has(x)?'<span>✓</span>':''}</a>`).join('')}</div>`:'<div class="muted" style="margin-top:10px">Empty watchlist.</div>'}</div>
   <div class="card"><h3>📒 Closed trades${tr&&tr.length?` <span class="muted" style="font-size:12px;font-weight:400">· last ${tr.length} · ${Math.round(wins/tr.length*100)}% winners</span>`:''}</h3>
     ${tr==null?'<div class="muted">Not shared.</div>':tr.length?`<div style="max-height:340px;overflow:auto"><table><thead><tr><th>Closed</th><th>Symbol</th><th>Side</th><th class="n">Qty</th><th class="n">Entry</th><th class="n">Exit</th><th class="n">P&L</th><th>Where</th></tr></thead><tbody>${tr.map(t=>`<tr><td class="muted" style="white-space:nowrap">${new Date(t.close_ts).toLocaleDateString('en-US',{month:'short',day:'numeric'})} ${tNY(Date.parse(t.close_ts))}</td><td style="white-space:nowrap">${logo(t.sym,16)}<b>${esc(t.sym)}</b></td><td><span class="pill ${t.dir==='long'?'up':'down'}">${t.dir==='long'?'Long':'Short'}</span></td><td class="n">${t.qty??'—'}</td><td class="n">${px(+t.entry)}</td><td class="n">${px(+t.exit)}</td><td class="n ${cls(+t.pl)}"><b>${s$(+t.pl)}</b></td><td class="muted">${md[t.mode]||t.mode}${t.style==='swing'?' · swing':''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="muted">No closed trades yet.</div>'}</div></div>`}
function friendBind(v,id){const F=FRV[id];if(!F||!F.watchlist)return;
  v.querySelectorAll('[data-fs]').forEach(a=>a.onclick=e=>{e.preventDefault();const x=a.dataset.fs;if(!S.watchlist.includes(x))S.watchlist.push(x);selectSym(x);location.hash='operar'});
  const b=v.querySelector('#fcopy');if(b)b.onclick=()=>{const miss=F.watchlist.filter(x=>!S.watchlist.includes(x));
    modal(`<h2>Copy ${esc(F.username)}’s watchlist</h2><div class="subt">${miss.length} stock${miss.length>1?'s':''} you don’t follow yet: ${miss.slice(0,12).join(', ')}${miss.length>12?'…':''}</div><div class="acts"><button class="btn" id="frep">Replace my watchlist</button><button class="btn pri" id="fadd">Add the ${miss.length} missing</button></div>`,m=>{
      m.querySelector('#fadd').onclick=()=>{S.watchlist=S.watchlist.concat(miss);save();syncSubs();miss.forEach(fetchQuote);closeModal();toast(`${miss.length} added to your watchlist`,'From '+F.username);viewPerfil(v)};
      m.querySelector('#frep').onclick=()=>{S.watchlist=F.watchlist.slice();if(!S.watchlist.includes(S.sel))S.sel=S.watchlist[0];save();syncSubs();S.watchlist.forEach(fetchQuote);closeModal();toast('Watchlist replaced','Now the same as '+F.username+'’s');viewPerfil(v)}})}}
/* ---------- weekly challenges (server checks progress from League trades) ---------- */
let CHAL=null,chalBusy=false;
async function loadChal(){if(!sb||!ME||chalBusy)return;chalBusy=true;try{
  const {data,error}=await sb.rpc('my_challenges',{p_week:null});if(error){CHAL={err:/function|schema cache/i.test(error.message)?'Run migration-7-social.sql in Supabase to turn on weekly challenges.':error.message};return}
  CHAL=data;let got=false;
  const claimWeek=async(W)=>{for(const c of W.items||[])if(c.done&&!c.claimed){const r=await sb.rpc('claim_challenge',{p_week:W.week,p_id:c.id});if(!r.error){got=true;notify('chal-'+W.week+'-'+c.id,'🎯',`Challenge complete: ${c.title}`,`+${c.xp} XP · ${c.descr}`,'#liga');toast('🎯 Challenge complete',`${c.title} · +${c.xp} XP`)}}
    const all=(W.items||[]).length===3&&(W.items||[]).every(c=>c.done);if(all&&!W.bonus){const r=await sb.rpc('claim_challenge',{p_week:W.week,p_id:'bonus'});if(!r.error&&r.data&&!r.data.already){got=true;const it=SHOP.find(x=>x.id===r.data.item);notify('chal-'+W.week+'-bonus','🎁','All 3 challenges done!',`+150 XP${it?' and a free item: '+it.name:''}. Check your inventory.`,'#loja/inv');toast('🎁 Weekly bonus',`+150 XP${it?' · '+it.name:''}`);loadOwned()}}};
  await claimWeek(CHAL);
  const prev=addDays(CHAL.week,-7);const pr=await sb.rpc('my_challenges',{p_week:prev});if(!pr.error&&pr.data)await claimWeek(pr.data);
  if(got){const r=await sb.rpc('my_challenges',{p_week:null});if(!r.error)CHAL=r.data;delete LV_AT[ME.id];fetchLevels([ME.id])}}
  finally{chalBusy=false;if(['liga','perfil'].includes(route()))try{V[route()](document.getElementById('view'))}catch(e){}}}
function chalCard(big){if(!ME)return'';if(!CHAL){loadChal();return''}if(CHAL.err)return`<div class="card chal" style="margin-top:14px"><h3>🎯 Weekly challenges</h3><div class="muted">${esc(CHAL.err)}</div></div>`;
  const it=CHAL.items||[];const nd=it.filter(c=>c.claimed||c.done).length;const ends=new Date(Date.parse(CHAL.ends+'T21:00:00Z')).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const fmt=(c,v)=>['profit','bigwin'].includes(c.kind)?$(v):Math.round(v);
  const bi=CHAL.bonus?.item_id&&SHOP.find(x=>x.id===CHAL.bonus.item_id);
  return`<div class="card chal" style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h3 style="margin:0">🎯 Weekly challenges <span class="muted" style="font-size:12px;font-weight:400">· ${nd}/3 · ends ${ends}</span></h3><span class="muted" style="font-size:11.5px">Counted from your League trades · new challenges every Monday · ${(+CHAL.total_xp||0).toLocaleString('en-US')} XP earned so far</span></div>
    <div class="chg">${it.map(c=>{const v=Math.max(0,+c.value),p=Math.min(100,v/ +c.target*100);return`<div class="chi ${c.claimed?'got':c.done?'done':''}"><div class="ct"><b>${esc(c.title)}</b><span class="xp">+${c.xp} XP</span></div><div class="muted" style="font-size:12px">${esc(c.descr)}</div>
      <div class="cbar"><i style="width:${c.claimed||c.done?100:p}%"></i></div><div class="cv">${c.claimed?'✓ Collected':c.done?'✓ Done':`${fmt(c,v)} / ${fmt(c,+c.target)}`}${c.kind==='disciplined'&&!c.done&&+c.value===0&&nd<3?' <span class="muted">(a loss over $100 resets it)</span>':''}</div></div>`}).join('')}
      <div class="chi bonus ${CHAL.bonus?'got':''}"><div class="ct"><b>🎁 Weekly bonus</b><span class="xp">+150 XP</span></div><div class="muted" style="font-size:12px">${CHAL.bonus?(bi?'You got: <b>'+esc(bi.name)+'</b>':'Collected'):'Finish all three to get a free shop item you don’t own yet.'}</div>${CHAL.bonus&&bi?'<a href="#loja/inv" style="font-size:12px">Equip it →</a>':''}</div></div></div>`}
/* ---------- in-app notifications ---------- */
let NT=null,ntOpen=false;
const ntKey=()=>'zenithdesk.notif.'+(ME&&ME.id);
function ntLoad(){if(!ME)return null;if(!NT||NT.uid!==ME.id){try{NT=JSON.parse(localStorage.getItem(ntKey()))}catch(e){}if(!NT||!Array.isArray(NT.items))NT={items:[],snap:{}};NT.uid=ME.id}return NT}
function ntSave(){if(NT&&ME){NT.items=NT.items.slice(0,40);localStorage.setItem(ntKey(),JSON.stringify(NT))}}
function notify(id,ic,title,body,href){const n=ntLoad();if(!n||n.items.some(x=>x.id===id))return;n.items.unshift({id,ic,title,body,href,ts:Date.now(),read:false});ntSave();renderBell();if(S.settings.som)try{beep&&beep(880,.08)}catch(e){}}
function renderBell(){const b=document.getElementById('bell');if(!b)return;if(!ME||!sb){b.style.display='none';return}b.style.display='';const n=ntLoad();const u=n.items.filter(x=>!x.read).length;
  const c=document.getElementById('bellN');c.textContent=u>9?'9+':u||'';c.style.display=u?'':'none';b.onclick=e=>{e.stopPropagation();ntOpen?ntClose():ntShow()}}
function ntClose(){ntOpen=false;document.getElementById('ntp')?.remove();document.removeEventListener('mousedown',ntOut,true)}
function ntOut(e){const p=document.getElementById('ntp');if(p&&!p.contains(e.target)&&!e.target.closest('#bell'))ntClose()}
function ntShow(){ntClose();ntOpen=true;const n=ntLoad();const p=document.createElement('div');p.id='ntp';p.className='ntp';
  p.innerHTML=`<div class="nh"><b>Notifications</b>${n.items.length?'<a href="#" id="ntall">Mark all read</a>':''}</div><div class="nl">${n.items.length?n.items.map(x=>`<a href="${esc(x.href||'#')}" class="ni ${x.read?'':'un'}" data-n="${esc(x.id)}"><span class="ic">${x.ic}</span><span><b>${esc(x.title)}</b><span>${esc(x.body||'')}</span><em>${ago(new Date(x.ts).toISOString())}</em></span></a>`).join(''):'<div class="empty" style="padding:22px">Nothing yet. You’ll hear about rankings, season ends and challenges here.</div>'}</div>`;
  document.body.appendChild(p);const r=document.getElementById('bell').getBoundingClientRect();p.style.top=(r.bottom+8)+'px';p.style.right=Math.max(8,innerWidth-r.right-60)+'px';
  p.querySelectorAll('[data-n]').forEach(a=>a.onclick=()=>{const x=n.items.find(i=>i.id===a.dataset.n);if(x)x.read=true;ntSave();renderBell();ntClose()});
  const all=p.querySelector('#ntall');if(all)all.onclick=e=>{e.preventDefault();n.items.forEach(x=>x.read=true);ntSave();renderBell();ntShow()};
  setTimeout(()=>document.addEventListener('mousedown',ntOut,true),0)}
async function notifCheck(){if(!sb||!ME)return;const {data,error}=await sb.rpc('my_leagues_status');if(error||!Array.isArray(data))return;const n=ntLoad();const td=todayNY();
  data.forEach(L=>{const old=n.snap[L.id];const ppl=L.week_rank.filter(r=>!r.bot||true);const ids=ppl.map(r=>r.id);const me=ids.indexOf(ME.id);const name=L.name;
    if(old){
      (L.members||[]).filter(m=>m.id!==ME.id&&!(old.members||[]).includes(m.id)).forEach(m=>notify(`join-${L.id}-${m.id}`,'👋',`${m.u} joined ${name}`,'A new rival. Check their profile.','#perfil/'+m.id));
      if(old.week===L.week&&me>=0&&Array.isArray(old.rank)){const oldMe=old.rank.indexOf(ME.id);const moved=+(ppl[me]?.pl||0)!==0||ppl.some(r=>+r.pl!==0);
        if(moved&&oldMe>=0){ids.slice(0,me).filter(x=>old.rank.indexOf(x)>oldMe).forEach(x=>{const r=ppl.find(z=>z.id===x);notify(`pass-${L.id}-${L.week}-${x}-${me}`,'⚠️',`${r.u} passed you in ${name}`,`You’re now #${me+1} this week. ${r.bot?'Beat the bot!':'Time to answer back.'}`,'#liga')});
          if(me<oldMe)notify(`up-${L.id}-${L.week}-${me}`,'🚀',`You’re #${me+1} in ${name}`,`Up from #${oldMe+1} this week.`,'#liga')}}}
    const dd=Math.round((Date.parse(L.season_end)-Date.parse(td))/864e5);
    if(dd===1||dd===0){const sr=(L.season_rank||[]).indexOf(ME.id);notify(`send-${L.id}-${L.season_end}-${dd}`,'⏳',`Season ends ${dd?'tomorrow':'today'} in ${name}`,sr>=0?`You’re #${sr+1} in the season standings.${sr>0?' Still time to climb.':' Hold the lead!'}`:'Last chance to trade this season.','#liga')}
    n.snap[L.id]={week:L.week,rank:ids,members:(L.members||[]).map(m=>m.id)}});
  ntSave();renderBell()}
let socialT=null;function socialTick(){clearTimeout(socialT);if(!ME||!sb)return;notifCheck().catch(()=>{});loadChal().catch(()=>{});shopTick();socialT=setTimeout(socialTick,180000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ME&&sb&&NT&&Date.now()-(NT.lastTick||0)>60000){NT.lastTick=Date.now();socialTick()}});
