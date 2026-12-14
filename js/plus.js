'use strict';
/* ---------- Zenith+ : free for everyone during the beta ----------
   One switch on the server decides who has it: plus_config.beta_free (migration-14, select plus_set_beta(true|false)).
   Beta on = every account has Zenith+. At launch it goes off and only plus_subs rows keep it.
   Free forever: trading, public league, rank, chat, beginner mode, missions. Plus = more training and comfort, never an edge in the League. */
const PLUS_FRAME=AV.frame.length;/* frame index 14, right after the rank frames (ranks.js) */
AV.frame.push('plus');AVL.frame.push('Zenith+');RAR.plus=['Zenith+',0,'#f5c542'];
RITEMS.push({id:'frame:'+PLUS_FRAME,slot:'frame',idx:PLUS_FRAME,name:'Zenith+ frame',rarity:'plus',price:0,cat:'Frames',plus:true});
const isPlusItem=(k,v)=>k==='frame'&&v===PLUS_FRAME;
const PLUS={me:null,of:{},at:{},ok:null,beta:localStorage.getItem('zenithdesk.plusBeta')!=='0'};
/* Plus for me: the server's answer; before it arrives (or signed out) the last known beta state */
const hasPlus=()=>PLUS.me?!!PLUS.me.plus:PLUS.beta;
const plusBeta=()=>PLUS.me?!!PLUS.me.beta:PLUS.beta;
async function plusLoad(){if(!sb||!ME){PLUS.me=null;return}const {data,error}=await sb.rpc('my_plus');
  if(error){PLUS.ok=false;PLUS.me=null;return}PLUS.ok=true;PLUS.me=data||null;if(data){PLUS.beta=!!data.beta;localStorage.setItem('zenithdesk.plusBeta',data.beta?'1':'0');PLUS.of[ME.id]={plus:!!data.plus,founder:!!data.founder}}}
let plusT=null;
function plusFetch(ids){if(!sb||!ME||PLUS.ok===false)return;const now=Date.now();ids=[...new Set(ids.filter(id=>id&&!isBotId(id)))].filter(id=>!PLUS.at[id]||now-PLUS.at[id]>3e5);if(!ids.length)return;ids.forEach(id=>PLUS.at[id]=now);
  sb.rpc('plus_of',{p_ids:ids}).then(({data,error})=>{if(error){if(/function|schema cache/i.test(error.message))PLUS.ok=false;return}(data||[]).forEach(r=>PLUS.of[r.user_id]={plus:!!r.plus,founder:!!r.founder});clearTimeout(plusT);plusT=setTimeout(()=>{try{render()}catch(e){}},60)})}
/* badges: small chip next to names (lists, chat, header); the profile shows the big ones and Beta Founder */
const plusTag=(id,big)=>{const p=PLUS.of[id];if(!p||!p.plus)return'';const b=plusBeta();
  return`<span class="plt${big?' big':''}" title="${b?'Zenith+ · free for everyone during the beta':'Zenith+ member'}">✦ ${big&&b?'Beta Plus':'PLUS'}${!big&&b?'<sup>β</sup>':''}</span>`};
const founderTag=id=>PLUS.of[id]&&PLUS.of[id].founder?`<span class="fdt" title="Joined Zenith Desk during the beta. This badge stays forever.">🚀 Beta Founder</span>`:'';

/* ---------- what Zenith+ has (now = already in the app; soon = coming during the beta) ---------- */
const PLUS_PERKS=[
  ['Training','🎯',[['now','Historical scenarios in Market replay','Trade famous days candle by candle: the 2020 crash, GameStop, big earnings gaps and more.'],['now','Trading patterns in Reports','Plain-English findings from your journal, like “you lose more after 2 PM” or “you hold losers longer than winners”.'],['soon','Unlimited replay','Free accounts will get a few replay days a week; Zenith+ has no limit.']]],
  ['Social','👥',[['now','Your own trade card','Put your name or brand on the trade card and hide the Zenith logo.'],['soon','Bigger private leagues','No member limit, plus a league color and banner.']]],
  ['Look','✨',[['now','✦ Plus badge','Next to your name in the profile, leaderboard and chat.'],['now','Zenith+ frame','An exclusive frame for your character.'],['now','1 extra box a week','Take it on this page every week.'],['now','1 rare item a month','A rare item you don’t own yet, every month.']]],
  ['Comfort','🔔',[['soon','Extra notifications','Price alerts on your phone and a weekly summary of your trading.'],['soon','More conditional orders','More open brackets and OCO orders at the same time.']]]];
const PLUS_FREE=['Trading (simulator and Alpaca paper)','Public and private leagues','Ranked tiers','League chat','Beginner mode','First-week missions and the daily box','Trade journal, reports and CSV export'];

V.plus=v=>{const me=PLUS.me,b=plusBeta(),on=hasPlus();if(ME&&!me&&PLUS.ok==null)plusLoad().then(()=>{if(route()==='plus')render()});
  const status=!ME?`<div class="muted">Sign in and you get Zenith+ for free while Zenith Desk is in beta.</div>`
    :PLUS.ok===false?`<div class="muted">Zenith+ is not switched on in the database yet (migration-14-zenith-plus.sql). Everything below still shows what it includes.</div>`
    :on?`<div class="pl-st"><span class="plt big">✦ ${b?'Beta Plus':'Zenith+'}</span>${me&&me.founder?'<span class="fdt">🚀 Beta Founder</span>':''}</div><div class="ink2" style="margin-top:8px">${b?'You have every Zenith+ perk, <b>free</b>, while Zenith Desk is in beta. Nothing is charged and no card is needed.':'Your Zenith+ is active.'}</div>`
    :`<div class="ink2">You are on the free plan.${me&&me.founder?' You keep your <span class="fdt">🚀 Beta Founder</span> badge forever.':''}</div>`;
  const claims=ME&&on&&me?`<div class="card pl-claim"><h3>Your Zenith+ perks</h3><div class="pl-cl">
      <div><b>🎁 Weekly box</b><div class="muted">${me.box_ready?'Ready to take. It goes to your boxes in the Shop.':'Taken this week. The next one comes on Monday.'}</div><button class="btn sm pri" id="plbox" ${me.box_ready?'':'disabled'}>${me.box_ready?'Take this week’s box':'Taken ✓'}</button></div>
      <div><b>💎 Monthly rare item</b><div class="muted">${me.item_ready?'Ready: a rare item you don’t own yet.':'Taken this month. The next one comes on the 1st.'}${me.last_item&&ITEM(me.last_item)?` Last one: <b>${esc(ITEM(me.last_item).name)}</b>.`:''}</div><button class="btn sm pri" id="plitem" ${me.item_ready?'':'disabled'}>${me.item_ready?'Take this month’s item':'Taken ✓'}</button></div>
      <div><b>🖼️ Zenith+ frame</b><div class="muted">Wear it in the character editor.</div><button class="btn sm" onclick="avatarBuilder()">Open the editor</button></div></div></div>`:'';
  v.innerHTML=`<div class="page pl-page"><div class="pl-hero"><div class="pl-logo">✦</div><div><h1>Zenith+ ${b?'<span class="pl-free">Free during the beta</span>':''}</h1>
      <div class="ink2">More training and more comfort, never an edge in the League. ${b?'Everyone who uses Zenith Desk during the beta gets it for free.':''}</div></div></div>
    <div class="card">${status}</div>${claims}
    <div class="grid g2 pl-grid">${PLUS_PERKS.map(([t,ic,list])=>`<div class="card"><h3>${ic} ${t}</h3>${list.map(([w,n,d])=>`<div class="pl-pk"><b>${n}</b>${w==='soon'?'<span class="pl-soon">Coming soon</span>':''}<div class="muted">${d}</div></div>`).join('')}</div>`).join('')}</div>
    <div class="card"><h3>✅ Always free</h3><div class="pl-fr">${PLUS_FREE.map(x=>`<span>${x}</span>`).join('')}</div></div>
    <div class="card pl-faq"><h3>Questions</h3>
      <p><b>Do I pay anything now?</b><br>No. Zenith+ is free for everyone during the beta. There is no payment in the app and no card on file.</p>
      <p><b>What happens when the beta ends?</b><br>We will tell you in the app first. Zenith+ becomes a paid plan; if you don’t subscribe, your account simply goes back to the free plan. Your trades, items, rank and league history stay.</p>
      <p><b>What is the Beta Founder badge?</b><br>Everyone who joins during the beta gets it, and it stays on your profile forever, even on the free plan.</p></div></div>`;
  const bx=v.querySelector('#plbox');if(bx)bx.onclick=async()=>{bx.disabled=true;const {data,error}=await sb.rpc('plus_claim_box');if(error){toast('Could not take the box',error.message,'down');bx.disabled=false;return}
    if(data)WAL=data;toast('🎁 Box added','Open it in Shop › Boxes.');await plusLoad();render()};
  const it=v.querySelector('#plitem');if(it)it.onclick=async()=>{it.disabled=true;const {data,error}=await sb.rpc('plus_claim_item');if(error){toast('Could not take the item',error.message,'down');it.disabled=false;return}
    const x=data&&data.item&&ITEM(data.item);if(x){OWNED.add(x.id);toast('💎 New item',x.name+' is in your inventory.')}else toast('You own every item','You got 300 Zenith Coins instead.');await plusLoad();render();if(x)itemModal(x.id)}};

/* small "✦ Plus" lock used inside other screens; free users see what it is and where to read more */
const plusLock=what=>`<div class="pl-lock"><b>✦ ${esc(what)}</b> is part of Zenith+. <a href="#plus">See Zenith+</a></div>`;
const plusMark=()=>`<span class="pl-mk" title="Zenith+ · ${plusBeta()?'free during the beta':'subscribers'}">✦ Plus</span>`;

/* ---------- Trading patterns (Reports): plain-English findings from the journal ---------- */
function plusInsights(tr){const H=`<h3>${plusMark()} Your trading patterns</h3>`;if(!hasPlus())return`<div class="card">${H}${plusLock('Trading patterns')}</div>`;
  if(tr.length<5)return`<div class="card">${H}<div class="muted">Close at least 5 trades and the patterns show up here.</div></div>`;
  const avg=a=>a.length?a.reduce((x,t)=>x+t.net,0)/a.length:0,all=avg(tr),out=[];
  const add=(score,ic,txt,sub)=>out.push({score,ic,txt,sub});
  /* time of day */
  const win=[['the first hour (9:30–10:30)',570,630],['late morning (10:30–12:00)',630,720],['midday (12:00–2:00 PM)',720,840],['after 2 PM',840,960]];
  const tw=win.map(([l,a,b])=>({l,a:tr.filter(t=>{const m=ny(t.openTs).min;return m>=a&&m<b})})).filter(x=>x.a.length>=3);
  if(tw.length>=2){const s=tw.slice().sort((x,y)=>avg(x.a)-avg(y.a)),w=s[0],bst=s[s.length-1];
    if(avg(w.a)<0)add(Math.abs(avg(w.a)),'⏰',`You lose the most on trades opened ${w.l}.`,`${w.a.length} trades, ${s$(avg(w.a))} on average. Your best window is ${bst.l} (${s$(avg(bst.a))} a trade).`)}
  /* after a loss (same day) */
  const byOpen=tr.slice().sort((a,b)=>a.openTs-b.openTs),afterL=byOpen.filter(t=>byOpen.some(p=>p!==t&&p.net<0&&p.closeTs<=t.openTs&&t.openTs-p.closeTs<36e5&&ny(p.closeTs).date===ny(t.openTs).date));
  if(afterL.length>=3&&avg(afterL)<all)add(all-avg(afterL),'😤',`Trades you open within an hour of a loss do worse.`,`${afterL.length} trades, ${s$(avg(afterL))} on average vs. ${s$(all)} overall. Take a break after a loss.`);
  /* hold time */
  const W=tr.filter(t=>t.net>0),L=tr.filter(t=>t.net<0),hw=W.length?W.reduce((x,t)=>x+t.hold,0)/W.length:0,hl=L.length?L.reduce((x,t)=>x+t.hold,0)/L.length:0;
  if(W.length>=2&&L.length>=2&&hl>hw*1.3)add((hl/hw)*20,'⌛',`You hold losers ${n2(hl/hw,1)}x longer than winners.`,`Losers ${dur(hl)} on average, winners ${dur(hw)}. Cut losers at your stop.`);
  if(W.length>=2&&L.length>=2&&hw>hl*1.3)add(5,'✅',`You let winners run: ${n2(hw/hl,1)}x longer than losers.`,`Winners ${dur(hw)}, losers ${dur(hl)}. Keep doing that.`);
  /* weekday */
  const dn=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],wd={};tr.forEach(t=>{const d=ny(t.openTs).dow;(wd[d]=wd[d]||[]).push(t)});
  const wds=Object.entries(wd).filter(([,a])=>a.length>=3).sort((a,b)=>avg(a[1])-avg(b[1]));
  if(wds.length>=2&&avg(wds[0][1])<0)add(Math.abs(avg(wds[0][1]))*.8,'📅',`${dn[wds[0][0]]} is your worst day.`,`${wds[0][1].length} trades, ${s$(avg(wds[0][1]))} on average. Best: ${dn[wds[wds.length-1][0]]}.`);
  /* stop */
  const ns=tr.filter(t=>!t.stopPlan),ws=tr.filter(t=>t.stopPlan);
  if(ns.length>=3&&ws.length>=3&&avg(ns)<avg(ws))add(avg(ws)-avg(ns),'🛑',`Trades without a stop cost you.`,`Without a stop: ${s$(avg(ns))} a trade. With a stop: ${s$(avg(ws))}.`);
  /* size */
  const sz=t=>t.inAvg*t.maxQty,med=tr.map(sz).sort((a,b)=>a-b)[Math.floor(tr.length/2)],big=tr.filter(t=>sz(t)>med*1.5);
  if(big.length>=3&&avg(big)<0)add(Math.abs(avg(big)),'⚖️',`Your biggest positions lose money.`,`${big.length} trades at 1.5x your usual size: ${s$(avg(big))} on average.`);
  /* after a winning streak */
  let st=0;const hot=[];byOpen.forEach(t=>{if(st>=2)hot.push(t);st=t.net>0?st+1:0});
  if(hot.length>=3&&avg(hot)<all)add((all-avg(hot))*.7,'🔥',`After 2 wins in a row you get worse.`,`${hot.length} trades after a winning streak: ${s$(avg(hot))} on average. Watch out for overconfidence.`);
  out.sort((a,b)=>b.score-a.score);
  return`<div class="card">${H}${out.length?`<div class="pl-ins">${out.slice(0,5).map(x=>`<div><span>${x.ic}</span><div><b>${esc(x.txt)}</b><div class="muted">${esc(x.sub)}</div></div></div>`).join('')}</div>`:'<div class="muted">No clear pattern yet. Keep logging trades.</div>'}</div>`}

/* ---------- Historical scenarios (Market replay) ---------- */
const PLUS_SCEN=[['SPY','2020-03-16','COVID crash','The S&P 500 falls about 12% in one day.'],['SPY','2020-03-24','The rebound','One of the biggest up days since 1933.'],
  ['GME','2021-01-28','GameStop squeeze','Buying gets restricted at some brokers; the stock swings by hundreds of dollars.'],['AMC','2021-06-02','AMC meme day','The stock nearly doubles in a day.'],
  ['META','2022-02-03','Meta earnings drop','About −26% after earnings.'],['SPY','2022-11-10','CPI day','A softer inflation report sends the market up about 5%.'],
  ['NVDA','2023-05-25','Nvidia AI gap','A huge gap up after earnings.'],['SPY','2024-08-05','Volatility spike','The VIX jumps at the open as global markets sell off.'],
  ['NVDA','2025-01-27','DeepSeek day','Nvidia drops about 17% on AI news.'],['SPY','2025-04-09','Tariff pause rally','The S&P 500 jumps about 9.5%.']];
function plusScenarios(){if(!hasPlus())return modal(`<h2>${plusMark()} Historical scenarios</h2>${plusLock('Historical scenarios')}<div class="acts"><button class="btn" onclick="closeModal()">Close</button></div>`);
  modal(`<h2>${plusMark()} Historical scenarios</h2><div class="subt">Famous trading days to practice on. Data: Alpaca IEX candles, so volume is lower than the whole market.</div>
    <div class="pl-scen">${PLUS_SCEN.map(([s,d,n,x],i)=>`<button data-i="${i}">${logo(s,18)}<span><b>${esc(n)}</b><span class="muted">${s} · ${new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span><span class="ink2">${esc(x)}</span></span></button>`).join('')}</div>
    <div class="acts"><button class="btn" onclick="closeModal()">Close</button></div>`,m=>m.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const[s,d]=PLUS_SCEN[+b.dataset.i];closeModal();
      const a=document.getElementById('rps'),c=document.getElementById('rpd');if(a)a.value=s;if(c)c.value=d;RP.sym=s;RP.date=d;rpLoad()}))}

/* ---------- trade card branding ---------- */
const cardBrand=()=>{try{return JSON.parse(localStorage.getItem('zenithdesk.cardBrand')||'{}')}catch(e){return{}}};
