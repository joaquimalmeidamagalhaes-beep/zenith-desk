'use strict';
/* league */
function seasonOf(ts=Date.now()){const n=ny(ts);const[y,m,d]=n.date.split('-').map(Number);const back=n.dow===0?-1:n.dow===6?-2:n.dow-1;const t=new Date(Date.UTC(y,m-1,d-back));return t.toISOString().slice(0,10)}
const LEAGUE_CASH=10000;
function leagueRules(){if(S.settings.broker!=='league')return;
  Object.assign(S.settings,{capital:LEAGUE_CASH,conta:'margem',alavancagem:2,comissao:0,slippage:0.01,foraHorario:false,autoZerar:true,estiloPadrao:'day',pdtAntigo:false});
  const cur=seasonOf();if(S.season!==cur){const had=!!S.season;S.orders.forEach(o=>{if(o.status==='aberta'||o.status==='pendente'){o.status='cancelada';o.reason='New League week'}});
    S.positions={};S.cash=LEAGUE_CASH;S.season=cur;S.days={};if(had)toast('New League week','Your League account is back to $10,000. Good luck!')}}
let lgBusy=false;
async function leaguePost(){if(!ME||!sb||lgBusy||S.settings.broker!=='league')return;const todo=S.trades.filter(t=>t.closeTs&&!t.posted&&t.outQty>0);if(!todo.length)return;lgBusy=true;
  const rows=todo.map(t=>({client_id:t.id,season:seasonOf(t.openTs),sym:t.sym,dir:t.dir,qty:Math.round(t.outQty),entry:+(t.inVal/t.inQty).toFixed(4),exit:+(t.outVal/t.outQty).toFixed(4),pl:+(t.pl-t.fees).toFixed(2),open_ts:new Date(t.openTs).toISOString(),close_ts:new Date(t.closeTs).toISOString()}));
  const {error}=await sb.from('comp_trades').upsert(rows,{onConflict:'user_id,client_id',ignoreDuplicates:true});
  if(!error){todo.forEach(t=>t.posted=true);save();lgAt=0}
  else if(/leverage/i.test(error.message||'')){for(let i=0;i<rows.length;i++){const r=await sb.from('comp_trades').upsert([rows[i]],{onConflict:'user_id,client_id',ignoreDuplicates:true});
    if(!r.error)todo[i].posted=true;else if(/leverage/i.test(r.error.message||'')){todo[i].posted=true;todo[i].leagueRejected=r.error.message;toast('Trade not counted in the League',todo[i].sym+': '+r.error.message,'down')}}save();lgAt=0}
  lgBusy=false}
let lgSel=localStorage.getItem('zenithdesk.leagueSel')||'',lgSeason=null,lgRows=null,lgList=null,lgAt=0,lgScope=localStorage.getItem('zenithdesk.lgScope')||'league',lgNoRank=false;
let lgBots=null,lgInfo=null,lgFeed=null,lgAwards=null,lgAwWeek=null;
const ago=ts=>{const m=Math.round((Date.now()-Date.parse(ts))/6e4);return m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const addDays=(d,n)=>{const[y,m,dd]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1,dd+n)).toISOString().slice(0,10)};
let PUB=null,PUB_OK=null,lgPub=null;
async function leagueLoad(){if(!ME)return;chatHeads();
  let lr=await sb.from('leagues').select('id,name,code,owner,week,division').order('created_at');
  if(lr.error){lr=await sb.from('leagues').select('id,name,code,owner').order('created_at');PUB_OK=false;PUB=null}
  else{const ps=await sb.rpc('public_status');PUB_OK=!ps.error;PUB=ps.error?null:ps.data}
  const all=lr.data||[],gid=PUB&&PUB.group&&PUB.group.id;lgList=all.filter(l=>!l.week);lgPub=all.find(l=>l.id===gid)||null;
  if(lgScope==='public'&&PUB_OK===false)lgScope='league';
  if(lgScope==='league'&&!lgList.length&&PUB_OK)lgScope='public';
  const pub=lgScope==='public';
  if(!lgList.find(l=>l.id===lgSel))lgSel=lgList[0]?.id||'';
  const sel=pub?(lgPub?lgPub.id:''):lgSel;
  if(sel){const [bs,lb]=await Promise.all([sb.from('bots').select('id,username,avatar,strategy,about'),sb.from('league_bots').select('bot_id').eq('league_id',sel)]);
    lgBots=bs.error?null:(bs.data||[]).map(b=>({...b,on:!!(lb.data||[]).find(x=>x.bot_id===b.id)}))}
  if(sel){const prevW=pub?lgPub.week:addDays(seasonOf(),-7);const [si,fd,aw]=await Promise.all([sb.rpc('league_seasons',{p_league:sel}),sb.rpc('league_feed',{p_league:sel}),sb.rpc('league_awards',{p_league:sel,p_week:prevW})]);
    lgInfo=si.error?null:si.data;lgFeed=fd.error?null:fd.data||[];lgAwards=aw.error?null:aw.data;lgAwWeek=prevW}else{lgInfo=lgFeed=lgAwards=null}
  if(pub){if(sel){const r=await sb.rpc('rankings',{p_league:sel,p_season:lgPub.week});lgRows=r.data||[]}else lgRows=[];lgAt=Date.now();fetchLevels(lgRows.map(x=>x.user_id));return}
  if(lgScope==='friends'&&(lgSeason==='season'||/^s\d/.test(lgSeason||'')))lgSeason=seasonOf();
  if(lgScope==='league'&&lgSel&&lgInfo&&(lgSeason==='season'||/^s\d/.test(lgSeason||''))){const ss=lgInfo.seasons||[];const S0=lgSeason==='season'?ss[ss.length-1]:ss.find(x=>'s'+x.n===lgSeason);
    if(S0){const r=await sb.rpc('rankings_range',{p_league:lgSel,p_from:S0.start,p_to:S0.end});lgRows=r.data||[];lgAt=Date.now();fetchLevels(lgRows.map(x=>x.user_id));return}}
  const season=lgSeason==='all'||lgSeason==='season'||/^s\d/.test(lgSeason||'')?(lgSeason==='all'?null:seasonOf()):(lgSeason||seasonOf());
  if(lgSel||lgScope==='friends'){let r=lgNoRank?{error:1}:await sb.rpc('rankings',{p_league:lgScope==='friends'?null:lgSel,p_season:season});
    if(r.error){lgNoRank=true;r=lgSel&&season?await sb.rpc('leaderboard',{p_league:lgSel,p_season:season}):{data:[]}}lgRows=r.data||[]}else lgRows=[];lgAt=Date.now();fetchLevels(lgRows.map(x=>x.user_id))}
const PUB_RULES=`<li>Join once and you are placed <b>every Monday at 9:30 AM ET</b> in a group of up to 30 traders of your division (Bronze to Zenith). Groups with fewer than 10 people get the 4 bots.</li>
     <li>Each group lasts one week (Mon–Fri) and has its own standings, chat and trade posts. Same account and rules as every league: <b>$10,000</b>, day trades only, live quotes, 2x margin, $500 equity floor.</li>
     <li>When the week ends, the <b>top 20%</b> (3+ trades and a profit) move up a division (+100 XP) and the <b>bottom 20%</b> move down (groups of 5+). Next Monday you get a new group.</li>
     <li>A week with no trades pauses you; one click brings you back. Joining mid-week starts next Monday. Leaving costs nothing.</li>
     <li>Your rank (RP) belongs to you and counts every league and group you play.</li>
     <li>Watchlists, trade history and item trades stay between friends from private leagues.</li>`;
const pubWhen=ts=>new Date(ts).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const pubDiv=x=>RANKS[Math.max(0,Math.min(6,x|0))];
function pubLastLine(){const x=PUB&&PUB.last;if(!x)return'';const D=pubDiv(x.to);
  return`Last group: <b>#${x.rnk} of ${x.cnt}</b> · ${esc(x.name)} · <span class="${cls(+x.pl)}">${s$(+x.pl)}</span> · ${x.to>x.from?`<b class="up">▲ promoted to ${D[0]}</b>`:x.to<x.from?`<b class="down">▼ moved down to ${D[0]}</b>`:`stayed in ${D[0]}`}`}
function pubLastCard(){const x=PUB&&PUB.last;return`<div class="card"><h3>📈 Last week</h3>${x?`<div class="ink2" style="font-size:13px;line-height:1.7">${pubLastLine()}<div class="muted" style="font-size:11.5px">${x.trades} trade${x.trades==1?'':'s'} · week of ${x.week}</div></div>`:'<div class="muted" style="font-size:12.5px">Your result shows here after your first week. Top 20% move up a division, bottom 20% move down.</div>'}</div>`}
function pubHTML(L,rows){const P=PUB||{},D=pubDiv(L?L.division:P.division);
  if(L){const g=P.group||{},me=rows.filter(r=>!r.is_bot).sort((a,b)=>((+b.trades>0)-(+a.trades>0))||(b.pl-a.pl)||(b.trades-a.trades)),i=me.findIndex(r=>r.user_id===ME.id);
    const nU=Math.ceil(me.length*.2),nD=me.length>=5?Math.floor(me.length*.2):0,r=me[i];
    const upOk=r&&+r.trades>=3&&+r.pl>0,fin=!g.current;
    const zone=i<0?'':i<nU&&upOk?`<b class="up">▲ ${fin?'moving up':'promotion zone'}</b>`:i>=me.length-nD?`<b class="down">▼ ${fin?'moving down':'demotion zone'}</b>`:fin?'staying in this division':i<nU?`top 20%: ${+r.trades<3?`${3-r.trades} more trade${3-r.trades==1?'':'s'}`:'a profit'} to move up`:'safe zone';
    return`<div class="card pubban" style="--rc:${D[2]}">${rankIcon(L.division|0,52)}<div class="pb-t"><div class="muted" style="font-size:11.5px">Public league · ${g.current?'this week':'final standings'}</div><b style="font-size:17px">${esc(L.name)}</b>
      <div class="muted" style="font-size:12px">${g.size||me.length} trader${(g.size||me.length)==1?'':'s'}${g.bots?` + ${g.bots} bots`:''}${i>=0?` · you are <b style="color:var(--ink)">#${i+1}</b> · ${zone}`:''}</div>${g.current&&P.last?`<div class="pb-last">${pubLastLine()}</div>`:''}</div>
      <div class="pb-r">${g.current?'':`<div class="muted" style="font-size:12px">${P.queued?'Your next group forms':'Groups form'} ${pubWhen(P.next_open)}</div>`}${P.queued?`<button class="btn sm dangero" id="pleave">Leave public league</button>`:`<button class="btn sm pri" id="pjoin">${P.paused?'Rejoin':'Join'} for next week</button>`}</div></div>`}
  if(P.queued)return`<div class="card pubjoin" style="--rc:${D[2]}">${rankIcon(P.division|0,64)}<div class="pb-t"><b style="font-size:17px">You’re in ✅</b><div class="ink2" style="margin:4px 0">Your first group forms <b>${pubWhen(P.next_open)}</b> (Monday 9:30 AM ET) in the <b style="color:${D[2]}">${D[0]}</b> division.</div><div class="muted" style="font-size:12px">League trades you close before then still count for your rank.</div></div><div class="pb-r"><button class="btn sm dangero" id="pleave">Leave</button></div></div>`;
  return`<div class="card pubjoin" style="--rc:${D[2]}">${rankIcon(P.division|0,64)}<div class="pb-t"><b style="font-size:18px">🌐 Public league</b>
    <div class="ink2" style="margin:6px 0;line-height:1.6">${P.paused?`You are paused${P.paused_reason&&P.paused_reason!=='left'?' ('+esc(P.paused_reason)+')':''}. Rejoin to get a group next Monday.`:'Compete every week against about 30 traders of your division, no invite needed. Join once and you get a new group every Monday at 9:30 AM ET.'}</div>
    <div class="muted" style="font-size:12px">Top 20% move up a division, bottom 20% move down · starting division: <b style="color:${D[2]}">${D[0]}</b> · your rank comes with you</div>${P.last?`<div class="pb-last">${pubLastLine()}</div>`:''}</div>
    <div class="pb-r"><button class="btn pri" id="pjoin">${P.paused?'Rejoin':'Join the public league'}</button><div class="muted" style="font-size:11.5px;margin-top:6px">Next group: ${pubWhen(P.next_open)}</div></div></div>`}
function pubBind(v){const j=v.querySelector('#pjoin'),l=v.querySelector('#pleave');const go=async()=>{lgRows=null;await leagueLoad();if(route()==='liga')V.liga(v)};
  if(j)j.onclick=async()=>{j.disabled=true;const {data,error}=await sb.rpc('public_join');if(error){j.disabled=false;return toast('Could not join',/function|schema cache/i.test(error.message)?'Run migration-10-public-leagues.sql in Supabase first.':error.message,'down')}PUB=data;toast('You’re in the public league','First group: '+pubWhen(data.next_open));go()};
  if(l)l.onclick=()=>modal(`<h2>Leave the public league?</h2><div class="subt">You leave this week’s group and won’t be placed next Monday. Your trades, rank and items stay yours, and you can come back any time.</div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn sell" id="ok">Leave</button></div>`,m=>m.querySelector('#ok').onclick=async()=>{const {error}=await sb.rpc('public_leave');closeModal();if(error)return toast('Could not leave',error.message,'down');toast('You left the public league');go()})}
const viewLiga=v=>{const inL=S.settings.broker==='league';const cur=seasonOf();lgSeason=lgSeason||cur;
  const wk=d=>{const[y,m,dd]=d.split('-').map(Number);const a=new Date(Date.UTC(y,m-1,dd)),b=new Date(Date.UTC(y,m-1,dd+4));const f=x=>x.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});return f(a)+' – '+f(b)};
  const prev=(()=>{const[y,m,d]=cur.split('-').map(Number);return new Date(Date.UTC(y,m-1,d-7)).toISOString().slice(0,10)})();
  if(!sb||!ME){v.innerHTML=`<div class="page"><h1>League</h1><div class="subt">Weekly day-trading competition with friends.</div><div class="card" style="max-width:520px"><p class="ink2" style="margin-top:0">${sb?'Sign in to create or join a league.':'Online features could not load. Check your connection and reload.'}</p>${sb?'<button class="btn pri" id="lin">Sign in or create account</button>':''}</div></div>`;const b=v.querySelector('#lin');if(b)b.onclick=()=>showLogin();return}
  const PUBV=lgScope==='public',L=PUBV?lgPub:(lgList||[]).find(l=>l.id===lgSel),LGS=lgScope==='league'||(PUBV&&!!L);const rows=lgRows||[];const owner=L&&L.owner===ME.id;const CHAT=lgPane==='chat'&&L&&LGS;
  const mx=Math.max(.01,...rows.map(r=>Math.abs(+r.ret_pct)));const hum=rows.filter(r=>!r.is_bot).sort((a,b)=>((+b.trades>0)-(+a.trades>0))||(b.pl-a.pl)||(b.trades-a.trades)),nUp=Math.ceil(hum.length*.2),nDn=hum.length>=5?Math.floor(hum.length*.2):0;
  const zone=r=>{if(!PUBV||r.is_bot)return'';const i=hum.indexOf(r);return i<nUp&&+r.trades>=3&&+r.pl>0?' pz-up':i>=hum.length-nDn?' pz-dn':''};
  const seg=(id,opts,val)=>`<div class="seg" id="${id}">${opts.map(([k,l])=>`<button data-v="${k}" class="${val===k?'on':''}">${l}</button>`).join('')}</div>`;
  const SS=(LGS&&lgInfo&&lgInfo.seasons)||[],curS=SS[SS.length-1],pickS=lgSeason==='season'?curS:SS.find(x=>'s'+x.n===lgSeason);
  const fd=d=>{const[y,m,dd]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1,dd)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})};
  const sRange=x=>fd(x.start)+' – '+fd(addDays(x.end,4));
  const wkIn=curS?Math.min(lgInfo.weeks,Math.max(1,Math.round((Date.parse(cur)-Date.parse(curS.start))/6048e5)+1)):0;
  const periodLbl=PUBV&&L?`${RANKS[L.division|0][0]} division · ${wk(L.week)}${L.week===cur?' · live':' · final'}`:pickS?`Season ${pickS.n} · ${sRange(pickS)}${pickS===curS?` · week ${wkIn} of ${lgInfo.weeks}`:' · finished'}`:lgSeason==='all'?'All time · average weekly return':lgSeason===cur?'This week · '+wk(cur):'Last week · '+wk(prev);
  v.innerHTML=`<div class="page lg-page${PUBV&&!L?' pub-wait':''}"><div class="ph"><div><h1>League</h1><div class="subt" style="margin-bottom:0">Same $10,000 every week · day trades only · ranked by % return</div></div>
   ${inL?'<span class="pill acc">● Trading in League mode</span>':'<button class="btn pri" id="goL">Trade in League mode</button>'}</div>
   ${(lgList||[]).length||PUB_OK?`<div class="lg-tabs">${PUB_OK?`<button data-l="public" class="pubtab ${PUBV?'on':''}">🌐 Public league</button>`:''}${lgList.map(l=>`<button data-l="${l.id}" class="${lgScope==='league'&&l.id===lgSel?'on':''}">${esc(l.name)}</button>`).join('')}${lgNoRank?'':`<button data-l="friends" class="${lgScope==='friends'?'on':''}">All friends</button>`}</div>`:''}
   ${L&&LGS?`<div class="seg lg-pane" id="lpane"><button data-v="rank" class="${CHAT?'':'on'}">🏆 Standings</button><button data-v="chat" class="${CHAT?'on':''}">💬 Chat & lounge${!CHAT&&chatUnread(L.id)?'<i class="udot"></i>':''}</button></div>`:''}
   ${PUBV?pubHTML(L,rows):''}
   ${CHAT?chatPaneHTML(L,rows):`${LGS&&lgInfo?podiumHTML(SS,curS,fd,addDays,PUBV):''}
   <div class="card lb-card">
    <div class="lb-head"><div><b style="font-size:15px">${lgScope==='friends'?'All friends':L?esc(L.name):'Leaderboard'}</b><div class="muted" style="font-size:12px">${periodLbl}</div></div>
     ${PUBV?'':seg('lwk',[[cur,'This week']].concat(curS?[['season','Season '+curS.n]]:[],[[prev,'Last week']],lgNoRank?[]:[['all','All time']]),pickS&&pickS!==curS?'':lgSeason)}</div>
    ${!PUBV&&curS&&(lgSeason==='season'||lgSeason===cur)?`<div class="sbar"><div class="sdots">${Array.from({length:lgInfo.weeks},(_,i)=>`<i class="${i<wkIn-1?'done':i===wkIn-1?'now':''}"></i>`).join('')}</div><span class="muted">Season ${curS.n} · week ${wkIn} of ${lgInfo.weeks} · standings reset after ${fd(addDays(curS.end,4))} · winner gets 👑 and +1,000 XP</span></div>`:''}
    ${pickS&&pickS!==curS?`<div class="sbar"><span class="muted">Past season standings.</span> <a href="#liga" id="sback">Back to this week</a></div>`:''}
    ${!L&&lgScope==='league'?'<div class="empty"><b>No league yet</b>Create one below or join with a friend’s code.</div>':rows.length?`<table class="lb"><thead><tr><th></th><th>Trader</th><th>${lgSeason==='all'?'Avg week':pickS?'Season return':'Return'}</th><th class="n">P&L</th><th class="n">Trades</th><th class="n">Win rate</th></tr></thead><tbody>${rows.map((r,i)=>{const rp=+r.ret_pct;return`<tr class="${r.user_id===ME.id?'me':''}${zone(r)}">
      <td class="rk">${i<3&&+r.trades?['🥇','🥈','🥉'][i]:i+1}</td>
      <td><a href="#perfil/${r.user_id}" class="who">${avatarLv(r.avatar,r.user_id,30)}<span><b>${esc(r.username)}</b>${rkBadge(r.user_id,15)}${r.is_bot?'<span class="bot">BOT</span>':creatorTag(r.user_id)}${r.user_id===ME.id?' <span class="muted" style="font-size:11px">you</span>':''}</span></a></td>
      <td style="min-width:150px"><div class="rbar"><span class="${cls(rp)}"><b>${pct(rp)}</b></span><i><em style="width:${Math.abs(rp)/mx*100}%;background:${rp>=0?'var(--up)':'var(--down)'}"></em></i></div></td>
      <td class="n ${cls(+r.pl)}">${s$(+r.pl)}</td><td class="n">${r.trades}</td><td class="n">${+r.trades?Math.round(r.wins/r.trades*100)+'%':'—'}</td></tr>`}).join('')}</tbody></table>${PUBV?`<div class="pz-key"><span><i class="u"></i>Moves up: top 20% with 3+ trades and a profit</span>${nDn?'<span><i class="d"></i>Moves down: bottom 20%</span>':''}</div>`:''}`:'<div class="muted" style="padding:20px 0">Loading…</div>'}
   </div>
   ${chalCard()}
   ${L&&LGS&&lgInfo?`<div class="grid g3" style="margin-top:14px">
    ${PUBV?pubLastCard():`<div class="card"><h3>👑 Hall of champions</h3>${(()=>{const done=SS.filter(x=>x.finished).reverse();return done.length?done.map(x=>{const c=(x.podium||[])[0];return`<div class="hof" data-s="${x.n}"><span class="sn">S${x.n}</span>${c&&+c.pl>0?`${avatarLv(c.avatar,c.id,28)}<span class="nm"><b>${esc(c.username)}</b>${c.is_bot?'<span class="bot">BOT</span>':creatorTag(c.id)}<div class="muted" style="font-size:11px">${sRange(x)}</div></span><span class="${cls(+c.pl)}" style="font-weight:700">${s$(+c.pl)}</span>`:`<span class="nm muted">No champion · ${sRange(x)}</span>`}</div>`}).join(''):`<div class="muted" style="font-size:12.5px">The first champion is crowned when Season ${curS?curS.n:1} ends${curS?' on '+fd(addDays(curS.end,4)):''}. Win the season to get your name here.</div>`})()}</div>`}
    <div class="card"><h3>🏆 ${PUBV?'This week’s awards':'Last week\'s awards'}</h3><div class="muted" style="font-size:11.5px;margin:-4px 0 8px">${wk(PUBV?L.week:prev)}</div>${(()=>{const A=lgAwards||{};const it=[['champion','🥇','Week champion',x=>s$(+x.pl)],['best_trade','🎯','Best trade',x=>`${esc(x.sym)} ${s$(+x.pl)}`],['most_active','⚡','Most active',x=>`${x.n} trades`],['sharpshooter','🔫','Sharpshooter',x=>`${x.wr}% wins`]].filter(([k])=>A[k]);
      return it.length?it.map(([k,ic,l,f])=>{const x=A[k];return`<a class="award" href="#perfil/${x.id}"><span class="aic">${ic}</span><span class="nm"><span class="muted" style="font-size:11px">${l}</span><div>${avatar(x.avatar,x.id,18)} <b>${esc(x.username)}</b>${x.is_bot?'<span class="bot">BOT</span>':''}</div></span><span style="font-weight:700">${f(x)}</span></a>`}).join(''):'<div class="muted" style="font-size:12.5px">No trades last week. Awards show up every Monday.</div>'})()}</div>
    <div class="card"><h3>📣 ${PUBV?'Group':'League'} activity</h3><div class="feed">${(lgFeed||[]).length?(lgFeed||[]).slice(0,12).map(f=>`<div class="fi"><a href="#perfil/${f.user_id}">${avatar(f.avatar,f.user_id,22)}</a><span class="nm"><b>${esc(f.username)}</b>${f.is_bot?'<span class="bot">BOT</span>':''} <span class="muted">${f.dir==='short'?'shorted':'bought'}</span> ${logo(f.sym,14)}<b>${esc(f.sym)}</b><div class="muted" style="font-size:11px">${ago(f.close_ts)}</div></span><span class="${cls(+f.pl)}" style="font-weight:700">${s$(+f.pl)}</span></div>`).join(''):'<div class="muted" style="font-size:12.5px">Closed League trades from everyone in the league show up here.</div>'}</div></div>
   </div>`:''}
   <div class="grid g3" style="margin-top:14px">
    ${L&&lgScope==='league'?`<div class="card inv-card">${inviteCard(L)}
      ${lgInfo?`<div style="margin-top:14px"><div class="muted" style="font-size:12px;margin-bottom:6px">Season length${owner?'':' · set by the league creator'}</div>${owner?`<select id="lsw">${[1,2,4,8].map(n=>`<option value="${n}" ${lgInfo.weeks===n?'selected':''}>${n} week${n>1?'s':''}</option>`).join('')}</select>`:`<b>${lgInfo.weeks} week${lgInfo.weeks>1?'s':''}</b>`}</div>`:''}
      <button class="btn sm dangero" id="llv" style="margin-top:14px">Leave league</button></div>`:''}
    ${L&&lgScope==='league'?`<div class="card"><h3>Bots</h3><div class="muted" style="font-size:12px;margin-bottom:8px">${lgBots?owner?'Add bots to compete against. They trade the same live prices with simple, public rules.':'Only the league creator can add bots.':'Run the profiles SQL update in Supabase to turn on bots.'}</div>
      ${(lgBots||[]).map(b=>`<div class="botrow"><a href="#perfil/${b.id}" class="who">${avatar(b.avatar,b.id,26)}<span><b>${esc(b.username)}</b><span class="bot">BOT</span><div class="muted" style="font-size:11px">${esc(b.strategy)}</div></span></a>${owner?`<label class="tgl"><input type="checkbox" data-bot="${b.id}" ${b.on?'checked':''}><i></i></label>`:b.on?'<span class="pill acc" style="font-size:10px">In league</span>':''}</div>`).join('')}</div>`:''}
    <div class="card"><h3>Join or create</h3><button class="btn pri inv-quick" id="lqk">⚡ Create a league and invite friends</button><div class="muted" style="font-size:11.5px;margin:10px 0 6px">Got a code from a friend?</div><div style="display:flex;gap:8px"><input id="lcode" maxlength="6" placeholder="Invite code" style="text-transform:uppercase"><button class="btn pri" id="ljn">Join</button></div>
      <div style="display:flex;gap:8px;margin-top:8px"><input id="lname" maxlength="40" placeholder="New league name"><button class="btn" id="lmk">Create</button></div></div>
   </div>
   <details class="card" style="margin-top:14px"><summary><b>Rules</b> <span class="muted">· same for everyone, bots included</span></summary><ul class="ink2" style="margin:10px 0 0;padding-left:18px;line-height:1.8">${PUBV?PUB_RULES:`
     <li>Each week (Mon–Fri) starts fresh with <b>$10,000</b>.</li><li>A <b>season</b> is ${lgInfo?lgInfo.weeks:4} weeks: the season ranking adds up your weekly P&L, then resets. 1st, 2nd and 3rd get +1,000, +500 and +250 XP, and the winner joins the hall of champions.</li><li>Day trades only: positions close automatically at 3:55 PM ET.</li>
     <li>Orders fill only on live quotes during market hours. Manual prices are off.</li><li>2x margin, no commission, $0.01 slippage on market and stop orders.</li><li>Equity floor: at $500 every position is closed automatically, and a week can never end below $500.</li>
     <li>Your own risk limits still apply. Ranking: % return from closed trades.</li><li>Bots post their trades after the close (4:05 PM ET), computed from the same IEX prices.</li>`}</ul></details>`}</div>`;
  const q=id=>v.querySelector('#'+id);const reload=async()=>{lgRows=null;await leagueLoad();if(route()==='liga')V.liga(v)};
  if(q('goL'))q('goL').onclick=async()=>{await switchBroker('league');location.hash='operar'};
  v.querySelectorAll('.lg-tabs [data-l]').forEach(b=>b.onclick=()=>{const l=b.dataset.l;if(l==='friends'||l==='public'){lgScope=l}else{lgScope='league';lgSel=l;localStorage.setItem('zenithdesk.leagueSel',lgSel)}localStorage.setItem('zenithdesk.lgScope',lgScope);reload()});
  v.querySelectorAll('#lpane button').forEach(b=>b.onclick=()=>{lgPane=b.dataset.v;localStorage.setItem('zenithdesk.lgPane',lgPane);V.liga(v)});
  if(CHAT)chatBind(v,L);pubBind(v);
  if(q('lwk'))q('lwk').querySelectorAll('button').forEach(b=>b.onclick=()=>{lgSeason=b.dataset.v;reload()});
  v.querySelectorAll('.hof[data-s]').forEach(el=>el.onclick=()=>{lgSeason='s'+el.dataset.s;reload()});
  if(q('sback'))q('sback').onclick=e=>{e.preventDefault();lgSeason=cur;reload()};
  if(q('lsw'))q('lsw').onchange=()=>{const n=+q('lsw').value;modal(`<h2>Change season length to ${n} week${n>1?'s':''}?</h2><div class="subt">A new season starts this week. Past weeks still count for All time.</div><div class="acts"><button class="btn" id="no">Cancel</button><button class="btn pri" id="ok">Start new season</button></div>`,m=>{m.querySelector('#no').onclick=()=>{closeModal();V.liga(v)};m.querySelector('#ok').onclick=async()=>{const {error}=await sb.rpc('set_league_season',{p_league:L.id,p_weeks:n});closeModal();if(error)return toast('Could not change',error.message,'down');toast('New season started',`${n} week${n>1?'s':''} per season`);lgSeason='season';reload()}})};
  if(q('lqk'))q('lqk').onclick=()=>quickLeague(v);if(q('invSh'))q('invSh').onclick=()=>inviteShare(L);if(INVN===null&&L)invCount();
  if(q('lcp'))q('lcp').onclick=()=>{navigator.clipboard?.writeText(L.code);toast('Code copied',L.code)};
  v.querySelectorAll('[data-bot]').forEach(x=>x.onchange=async()=>{const {error}=await sb.rpc('set_league_bot',{p_league:L.id,p_bot:x.dataset.bot,p_on:x.checked});if(error){toast('Could not change bots',error.message,'down');x.checked=!x.checked;return}toast(x.checked?'Bot added':'Bot removed');if(x.checked)botsRun();reload()});
  if(q('lmk'))q('lmk').onclick=async()=>{const n=q('lname').value.trim();if(n.length<2)return toast('Give the league a name');const {data,error}=await sb.rpc('create_league',{p_name:n});if(error)return toast('Could not create',error.message,'down');lgSel=data.id;lgScope='league';localStorage.setItem('zenithdesk.leagueSel',lgSel);await leagueLoad();V.liga(v);toast('League created','Invite code '+data.code)};
  if(q('ljn'))q('ljn').onclick=async()=>{const c=q('lcode').value.trim().toUpperCase();if(c.length!==6)return toast('Codes have 6 characters');const {data,error}=await sb.rpc('join_league',{p_code:c});if(error)return toast('Could not join',error.message,'down');lgSel=data.id;lgScope='league';localStorage.setItem('zenithdesk.leagueSel',lgSel);await leagueLoad();V.liga(v);toast('Joined '+data.name)};
  if(q('llv'))q('llv').onclick=()=>modal(`<h2>Leave ${esc(L.name)}?</h2><div class="subt">You can join again later with the code.</div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn sell" id="ok">Leave</button></div>`,m=>m.querySelector('#ok').onclick=async()=>{await sb.from('league_members').delete().eq('league_id',L.id).eq('user_id',ME.id);closeModal();lgSel='';await leagueLoad();V.liga(v)});
  if(lgRows===null||Date.now()-lgAt>5000){lgAt=Date.now();leagueLoad().then(()=>{if(route()==='liga')V.liga(v)})}
  botsRun();
};
setInterval(()=>{if(route()==='liga'&&ME&&!document.hidden)leagueLoad().then(()=>{if(route()==='liga'&&!document.querySelector('#view input:focus')&&!(lgPane==='chat'&&document.getElementById('chl')))V.liga(document.getElementById('view'))});if(S.settings.broker==='league'){const s0=S.season;leagueRules();if(S.season!==s0)render();leaguePost()}},30000);
if(S.settings.broker==='league')leagueRules();

function rankCardHTML(id,own){if(RK_OK===false)return own?`<div class="card"><h3>Rank</h3><div class="muted" style="font-size:12.5px">One step left: run <code>migration-8-chat-ranks.sql</code> in Supabase to turn on ranks and the league chat.</div></div>`:'';
  const r=RK[id];if(!r)return'';const W=(own&&MYRANK&&MYRANK.weeks)||[];
  return`<div class="card rkcard" style="--rc:${r.color}"><div class="rk-top">${rankIcon(r.t,64)}<div><div class="muted" style="font-size:11.5px">Competitive rank</div><h3 style="margin:2px 0 0;color:${r.color}">${r.full}</h3>
   <div class="muted" style="font-size:12px">${r.rp} RP${r.t<0?` · ${Math.min(r.q,2)}/2 ranked weeks to get placed`:r.next!=null?` · ${r.next-r.rp} RP to ${r.nextName}`:' · top tier'}${r.peak!=null&&r.peak>r.t?` · best ever: ${RANKS[r.peak][0]}`:''}</div></div></div>
   ${r.t>=0&&r.next!=null?`<div class="lvbar"><i style="width:${r.pct}%;background:${r.color}"></i></div>`:''}
   <div class="rk-ladder">${RANKS.map((R,i)=>`<span class="${i===r.t?'on':''}${r.peak!=null&&i<=r.peak?' got':''}" title="${R[0]} · from ${R[1]} RP">${rankIcon(i,i===r.t?30:22)}<em>${R[0]}</em></span>`).join('')}</div>
   ${W.length?`<div class="rk-weeks">${W.slice().reverse().map(w=>`<div title="Week of ${w.week}: ${w.n} trade${w.n==1?'':'s'} · ${s$(+w.pl)}${w.place?` · #${w.place}${w.of?' of '+w.of:''} in a league or group`:''}"><b><i style="height:${Math.max(3,Math.min(100,Math.abs(w.pts)/150*100))}%;background:${w.pts>0?'var(--up)':w.pts<0?'var(--down)':'var(--line2)'}"></i></b><span>${w.pts>0?'+':''}${w.pts}</span></div>`).join('')}</div><div class="muted" style="font-size:11px">RP from each of your last 8 finished weeks, oldest on the left.</div>`:''}
   <details class="rk-how"><summary>How ranks work</summary><ul>
    <li>Your rank counts your <b>last 8 finished League weeks</b>, so it shows how you trade now. Old weeks drop off and the rank can go down.</li>
    <li>Each week: <b>20 RP per +1%</b> return on the $10,000 (from −60 to +100), <b>+10</b> if half or more of your trades win, and <b>+40 / +25 / +15</b> for finishing in the <b>top 10% / 25% / half</b> of a league or public group (your best one counts). Your rank is yours: it counts every league you play.</li>
    <li>A week with 3+ trades is a ranked week. You get placed after <b>2 ranked weeks</b>.</li>
    <li>${RANKS.map(R=>R[0]+' '+R[1]).join(' · ')} RP. Bronze to Diamond have divisions III, II and I.</li>
    <li>Each tier you reach unlocks its <b>rank frame</b> for good, plus <b>150 XP</b>.</li></ul></details></div>`}
