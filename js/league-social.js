'use strict';
/* ---------- season podium (full-body characters) ---------- */
function podiumHTML(SS,curS,fd,addDays,pub){const done=SS.filter(x=>x.finished),last=done[done.length-1];
  const recent=last&&Date.now()-Date.parse(addDays(last.end,5))<7*864e5;const P=recent?last:curS;if(!P)return'';
  const pod=(P.podium||[]).filter(x=>+x.trades>0).slice(0,3);if(!pod.length)return'';fetchLevels(pod.map(x=>x.id));
  const order=[1,0,2].filter(i=>pod[i]),H=[180,150,136],ped=[80,56,40];
  return`<div class="card podium ${recent?'fin':''}"><div class="pod-h"><div><b style="font-size:15px">${recent?`🏆 ${pub?'Group':'Season '+P.n} champions`:`${pub?'This week':'Season '+P.n} · live top 3`}</b><div class="muted" style="font-size:12px">${recent?`Final standings · ${fd(P.start)} – ${fd(addDays(P.end,4))}`:`Ends ${fd(addDays(P.end,4))}. Finish in the top 3 to stand here when ${pub?'the week':'the season'} closes.`}</div></div>${recent&&+pod[0].pl>0?`<span class="pill acc">👑 ${pub?'+300':'+1,000'} XP to the champion</span>`:''}</div>
   <div class="pod-stage">${recent?'<div class="confetti">'+Array.from({length:18},(_,i)=>`<i style="--x:${(i*53)%100}%;--d:${(i%6)*.35}s;--c:${['#f5c542','#2fd18f','#5aa6ff','#f472b6','#fb923c'][i%5]}"></i>`).join('')+'</div>':''}
   ${order.map(i=>{const x=pod[i];return`<a class="pod-col p${i+1}" href="#perfil/${x.id}" style="--dl:${[.35,.15,.5][i]}s">
     <div class="pod-fig">${i===0&&recent?'<span class="pod-crown">👑</span>':''}${avatarFull(x.avatar,x.id,H[i],'clear')}</div>
     <div class="pod-nm"><b>${esc(x.username)}</b>${x.is_bot?'<span class="bot">BOT</span>':''}</div><div class="pod-meta">${rkBadge(x.id,14)}${lvBadge(x.id)?`<span class="muted">Lv ${LV[x.id].lv}</span>`:''}<span class="${cls(+x.pl)}">${s$(+x.pl)}</span></div>
     <div class="pod-ped" style="height:${ped[i]}px"><span>${i+1}</span></div></a>`}).join('')}</div></div>`}
/* ---------- league chat + lounge ---------- */
let lgPane=localStorage.getItem('zenithdesk.lgPane')||'rank';const CH8={lid:null,msgs:[],last:0,feed:[],feedAt:0,err:null,busy:false,heads:{}};
const chatSeen=lid=>+localStorage.getItem('zenithdesk.chatSeen.'+lid)||0;
const chatUnread=lid=>{const h=CH8.heads[lid];return h&&h.last_id>chatSeen(lid)&&h.last_user!==ME?.id};
async function chatHeads(){if(!sb||!ME)return;const {data,error}=await sb.rpc('chat_heads');if(error)return;CH8.heads={};(data||[]).forEach(h=>CH8.heads[h.league_id]=h)}
async function chatLoad(lid,full){if(!sb||!ME||!lid||CH8.busy)return;if(CH8.lid!==lid){Object.assign(CH8,{lid,msgs:[],last:0,feed:[],feedAt:0,err:null})}CH8.busy=true;
  try{const r=await sb.rpc('league_chat',{p_league:lid,p_after:CH8.last});if(CH8.lid!==lid)return;
    if(r.error){CH8.err=/function|schema cache|relation/i.test(r.error.message)?'Run migration-8-chat-ranks.sql in Supabase to turn on the league chat.':r.error.message}
    else{CH8.err=null;const add=(r.data||[]).filter(m=>!CH8.msgs.some(x=>x.id===m.id));CH8.msgs=CH8.msgs.concat(add).slice(-150);if(CH8.msgs.length)CH8.last=CH8.msgs[CH8.msgs.length-1].id;fetchLevels(add.map(m=>m.user_id))}
    if(full||Date.now()-CH8.feedAt>20000){CH8.feedAt=Date.now();let f=await sb.rpc('league_feed2',{p_league:lid});if(f.error)f=await sb.rpc('league_feed',{p_league:lid});if(CH8.lid===lid&&!f.error)CH8.feed=f.data||[]}
    if(CH8.last){localStorage.setItem('zenithdesk.chatSeen.'+lid,CH8.last);if(CH8.heads[lid])CH8.heads[lid].last_id=Math.max(CH8.heads[lid].last_id,CH8.last)}}
  finally{CH8.busy=false}}
const tFmt=ts=>{const d=new Date(ts),n=new Date();const t=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});return d.toDateString()===n.toDateString()?t:d.toLocaleDateString('en-US',{month:'short',day:'numeric'})+' · '+t};
function chatItems(){const old=CH8.msgs.length?Date.parse(CH8.msgs[0].created_at):0,since=Math.min(old||Infinity,Date.now()-7*864e5);
  return CH8.msgs.map(m=>({k:'m',ts:Date.parse(m.created_at),m})).concat(CH8.feed.filter(f=>Date.parse(f.close_ts)>=since).map((f,i)=>({k:'t',ts:Date.parse(f.close_ts),f,i}))).sort((a,b)=>a.ts-b.ts).slice(-160)}
function chatListHTML(L){if(CH8.err)return`<div class="empty"><b>Chat is off</b>${esc(CH8.err)}</div>`;const it=chatItems();if(!it.length)return`<div class="empty"><b>Say hi 👋</b>Messages and everyone’s closed League trades show up here.</div>`;
  const owner=L&&L.owner===ME.id;let prev=null;
  return it.map(x=>{if(x.k==='t'){const f=x.f,ret=f.entry&&f.qty?+f.pl/(+f.entry*f.qty)*100:null;prev=null;
      return`<div class="ct ${+f.pl>=0?'w':'l'}"><a href="#perfil/${f.user_id}">${avatar(f.avatar,f.user_id,24)}</a><span class="ct-t"><b>${esc(f.username)}</b>${f.is_bot?'<span class="bot">BOT</span>':''} closed a ${f.dir==='short'?'short':'long'} in ${logo(f.sym,14)}<b>${esc(f.sym)}</b> <b class="${cls(+f.pl)}">${s$(+f.pl)}</b>${ret!=null?` <span class="${cls(ret)}">(${pct(ret)})</span>`:''}<span class="muted"> · ${tFmt(f.close_ts)}</span></span>${f.entry?`<button class="btn xs" data-card="${x.i}" title="Trade card to share">🖼️ Card</button>`:''}</div>`}
    const m=x.m,me=m.user_id===ME.id,grp=prev&&prev.user_id===m.user_id&&x.ts-Date.parse(prev.created_at)<5*6e4;prev=m;
    return`<div class="cm${me?' me':''}${grp?' grp':''}" data-id="${m.id}">${grp?'<span class="cm-av"></span>':`<a class="cm-av" href="#perfil/${m.user_id}">${avatarFull(m.avatar,m.user_id,70)}</a>`}<div class="cm-b">${grp?'':`<div class="cm-n"><b>${esc(m.username)}</b>${creatorTag(m.user_id)}${rkBadge(m.user_id,13)}${LV[m.user_id]?`<span class="muted">Lv ${LV[m.user_id].lv}</span>`:''}<span class="muted">${tFmt(m.created_at)}</span></div>`}<div class="cm-t notr">${esc(m.body)}${me||owner?`<button class="cm-x" data-del="${m.id}" title="Delete message">×</button>`:''}</div></div></div>`}).join('')}
function chatPaneHTML(L,rows){const ppl=(rows||[]).slice().sort((a,b)=>((RK[b.user_id]||{}).rp||0)-((RK[a.user_id]||{}).rp||0));
  return`<div class="chatwrap"><div class="card chat"><div class="chat-h"><div><b>💬 ${esc(L.name)}</b><div class="muted" style="font-size:11.5px">Closed League trades post here on their own</div></div></div>
    <div class="chat-list" id="chl">${chatListHTML(L)}</div>
    <form class="chat-f" id="chf"><input id="chi" maxlength="500" placeholder="Message ${esc(L.name)}" autocomplete="off"><button class="btn pri" type="submit">Send</button></form></div>
   <div class="card lounge"><h3>🛋️ Lounge</h3><div class="muted" style="font-size:11.5px;margin:-4px 0 10px">Everyone in the league, best rank first</div>
    <div class="lounge-grid">${ppl.length?ppl.map(r=>`<a href="#perfil/${r.user_id}" class="lg-mem">${avatarFull(r.avatar,r.user_id,128)}<b>${esc(r.username)}</b><span class="lg-rk">${rkBadge(r.user_id,14,1)||'<span class="muted">—</span>'}</span>${r.is_bot?'<span class="bot">BOT</span>':LV[r.user_id]?`<span class="muted">Level ${LV[r.user_id].lv}</span>`:''}</a>`).join(''):'<div class="muted">Loading…</div>'}</div></div></div>`}
function chatBind(v,L){const list=v.querySelector('#chl');if(!list)return;const atEnd=()=>list.scrollHeight-list.scrollTop-list.clientHeight<60;
  const paint=(force)=>{if(!list.isConnected)return chatBind.paint&&chatBind.paint!==paint&&chatBind.paint(force);const end=force||atEnd();CH8.sig=CH8.msgs.length+':'+CH8.feed.length+':'+CH8.last;list.innerHTML=chatListHTML(L);if(end)list.scrollTop=list.scrollHeight;
    list.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{const f=CH8.feed[+b.dataset.card];tradeCard({uid:f.user_id,username:f.username,avatar:f.avatar,is_bot:f.is_bot,sym:f.sym,dir:f.dir,qty:f.qty,entry:+f.entry,exit:+f.exit,pl:+f.pl,ts:Date.parse(f.close_ts),acct:LEAGUE_CASH})});
    list.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const id=+b.dataset.del;const {error}=await sb.from('league_messages').delete().eq('id',id);if(error)return toast('Could not delete',error.message,'down');CH8.msgs=CH8.msgs.filter(m=>m.id!==id);paint()})};
  chatBind.paint=paint;const keep=CH8.lid===L.id&&CH8.scroll!=null&&!CH8.scrollEnd;paint(!keep);if(keep)list.scrollTop=CH8.scroll;
  list.onscroll=()=>{CH8.scroll=list.scrollTop;CH8.scrollEnd=atEnd()};
  const f=v.querySelector('#chf'),inp=v.querySelector('#chi');inp.value=CH8.draft||'';inp.oninput=()=>CH8.draft=inp.value;
  inp.onfocus=()=>CH8.typing=true;inp.onblur=()=>setTimeout(()=>{if(inp.isConnected)CH8.typing=false},0);if(CH8.typing){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length)}f.onsubmit=async e=>{e.preventDefault();const body=inp.value.trim();if(!body)return;inp.disabled=true;
    const {error}=await sb.from('league_messages').insert({league_id:L.id,body});inp.disabled=false;if(error)return toast('Message not sent',/relation|schema cache/i.test(error.message)?'Run migration-8-chat-ranks.sql in Supabase first.':error.message,'down');
    inp.value='';CH8.draft='';inp.focus();await chatLoad(L.id);paint(true)};
  if(CH8.lid!==L.id||!CH8.feedAt)chatLoad(L.id,1).then(()=>{if(route()==='liga'&&lgPane==='chat'&&chatBind.paint)chatBind.paint(true)})}
setInterval(()=>{if(route()!=='liga'||lgPane!=='chat'||document.hidden||!CH8.lid||!document.getElementById('chl'))return;chatLoad(CH8.lid).then(()=>{if(CH8.sig!==CH8.msgs.length+':'+CH8.feed.length+':'+CH8.last&&chatBind.paint&&document.getElementById('chl'))chatBind.paint()})},4000);
/* ---------- trade card: an image to share (WhatsApp, Instagram...) ---------- */
const svgImg=svg=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)});
async function tradeCardCanvas(t){const B=hasPlus()?cardBrand():{},own=!!B.hide;const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');const up=t.pl>=0,col=up?'#2fd18f':'#ff5d6c';
  let g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0c1219');g.addColorStop(1,'#070a0e');x.fillStyle=g;x.fillRect(0,0,W,H);
  g=x.createRadialGradient(W*.78,H*.36,20,W*.78,H*.36,620);g.addColorStop(0,up?'rgba(47,209,143,.28)':'rgba(255,93,108,.26)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.strokeStyle='rgba(255,255,255,.05)';x.lineWidth=2;for(let i=1;i<9;i++){x.beginPath();x.moveTo(0,i*150);x.lineTo(W,i*150);x.stroke()}
  /* chart line motif */x.strokeStyle=up?'rgba(47,209,143,.35)':'rgba(255,93,108,.35)';x.lineWidth=6;x.lineJoin='round';x.beginPath();const P=up?[[0,1180],[160,1120],[300,1150],[470,1010],[620,1050],[820,880],[1080,760]]:[[0,820],[180,900],[330,860],[500,1010],[650,980],[840,1110],[1080,1200]];P.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.stroke();
  if(!own){const lsv=IC.logo.replace(/<metadata[\s\S]*?<\/metadata>/g,'');const logoI=await svgImg((/xmlns=/.test(lsv)?lsv:lsv.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')).replace(/width="\d+" height="\d+"/,'width="96" height="96"')).catch(()=>null);if(logoI)x.drawImage(logoI,64,58,88,88);
  x.fillStyle='#e8edf3';x.font='800 44px system-ui,-apple-system,Segoe UI,Arial';x.textBaseline='middle';x.fillText('ZENITH DESK',172,90);x.fillStyle='#8b97a7';x.font='600 25px system-ui,-apple-system,Arial';x.fillText(tr('PAPER TRADING LEAGUE'),172,128)}
  else{x.fillStyle='#e8edf3';x.font='800 44px system-ui,-apple-system,Segoe UI,Arial';x.textBaseline='middle';x.fillText((B.name||t.username||tr('My trades')).toUpperCase().slice(0,28),64,90);x.fillStyle='#8b97a7';x.font='600 25px system-ui,-apple-system,Arial';x.fillText('PAPER TRADING',64,128)}
  const av=await svgImg(avSVG(t.avatar,t.uid,1)).catch(()=>null);const ax=64,ay=200,aw=340,ah=Math.round(340*230/120);
  if(av){x.save();x.shadowColor=up?'rgba(47,209,143,.45)':'rgba(255,93,108,.4)';x.shadowBlur=60;x.fillStyle='#000';x.beginPath();x.roundRect?x.roundRect(ax+4,ay+4,aw-8,ah-8,48):x.rect(ax+4,ay+4,aw-8,ah-8);x.fill();x.restore();
    x.save();x.beginPath();x.roundRect?x.roundRect(ax,ay,aw,ah,52):x.rect(ax,ay,aw,ah);x.clip();x.drawImage(av,ax,ay,aw,ah);x.restore()}
  const R=t.uid&&RK[t.uid],Lv=t.uid&&LV[t.uid];let X=500,Y=250;
  x.fillStyle='#fff';x.font='800 58px system-ui,-apple-system,Arial';let nm=t.username||'Trader';while(x.measureText(nm).width>W-X-60&&nm.length>3)nm=nm.slice(0,-2)+'…';x.fillText(nm,X,Y);Y+=64;
  if(R&&R.t>=0){const ri=await svgImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24" width="96" height="96">${rankGem(R.t,10.5)}</svg>`).catch(()=>null);if(ri)x.drawImage(ri,X,Y-26,52,52);x.fillStyle=R.color;x.font='700 32px system-ui,Arial';x.fillText(R.full,X+62,Y);if(Lv){const w=x.measureText(R.full).width;x.fillStyle='#8b97a7';x.fillText(tr(' · Level ')+Lv.lv,X+62+w,Y)}}
  else if(Lv){x.fillStyle='#8b97a7';x.font='700 32px system-ui,Arial';x.fillText(tr('Level ')+Lv.lv+' · '+Lv.title,X,Y)}
  Y+=120;x.fillStyle='#8b97a7';x.font='700 30px system-ui,Arial';x.fillText(tr(t.dir==='short'?'SHORT':'LONG')+(t.qty?` · ${t.qty} ${tr('SHARES')}`:''),X,Y);Y+=100;
  let fs=150;x.font=`900 ${fs}px system-ui,-apple-system,Arial`;while(x.measureText(t.sym).width>W-X-60&&fs>70){fs-=8;x.font=`900 ${fs}px system-ui,Arial`}x.fillStyle='#fff';x.fillText(t.sym,X,Y);Y+=fs*.55+50;
  if(t.entry&&t.exit){x.fillStyle='#c9d2dd';x.font='600 34px system-ui,Arial';x.fillText(`$${t.entry.toFixed(2)}  →  $${t.exit.toFixed(2)}`,X,Y)}
  Y=1010;const plS=(t.pl>=0?'+':'−')+'$'+Math.abs(t.pl).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});fs=150;x.font=`900 ${fs}px system-ui,Arial`;while(x.measureText(plS).width>W-128&&fs>70){fs-=8;x.font=`900 ${fs}px system-ui,Arial`}
  x.fillStyle=col;x.shadowColor=col;x.shadowBlur=30;x.fillText(plS,64,Y);x.shadowBlur=0;Y+=fs*.5+44;
  const rT=t.entry&&t.qty?t.pl/(t.entry*t.qty)*100:null,rA=t.acct?t.pl/t.acct*100:null;x.font='700 36px system-ui,Arial';x.fillStyle='#e8edf3';x.fillText([rT!=null?pct(rT)+' '+tr('on the trade'):'',rA!=null?pct(rA)+' '+tr('of the account'):''].filter(Boolean).join('   ·   '),64,Y);
  x.fillStyle='rgba(255,255,255,.08)';x.fillRect(64,H-150,W-128,2);x.fillStyle='#8b97a7';x.font='600 26px system-ui,Arial';
  x.fillText(new Date(t.ts||Date.now()).toLocaleDateString(LANG==='pt'?'pt-BR':'en-US',{month:'short',day:'numeric',year:'numeric'})+' '+tr('· simulated trade · not financial advice'),64,H-108);
  x.fillStyle=col;x.font='700 28px system-ui,Arial';x.fillText(own?(B.handle||'').slice(0,40):(location.host+location.pathname).replace(/\/(index\.html)?$/,''),64,H-64);
  return c}
/* Zenith+: your own name and handle on the card, without the Zenith logo */
function tcBrandRow(){const B=cardBrand();if(!hasPlus())return`<div class="tc-br muted">${plusMark()} Put your own name on the card and hide the Zenith logo. <a href="#plus" onclick="closeModal()">See Zenith+</a></div>`;
  return`<div class="tc-br"><label class="chkl"><input type="checkbox" id="tcbh" ${B.hide?'checked':''}> ${plusMark()} My own brand, no Zenith logo</label><div class="tc-bri" ${B.hide?'':'hidden'}><input id="tcbn" maxlength="28" placeholder="Name on the card" value="${esc(B.name||'')}"><input id="tcbl" maxlength="40" placeholder="@handle or link (optional)" value="${esc(B.handle||'')}"></div></div>`}
function tcBrandBind(t){const m=document.getElementById('modal'),h=m&&m.querySelector('#tcbh');if(!h)return;let tm=null;
  const go=()=>{localStorage.setItem('zenithdesk.cardBrand',JSON.stringify({hide:h.checked,name:m.querySelector('#tcbn').value.trim(),handle:m.querySelector('#tcbl').value.trim()}));clearTimeout(tm);tm=setTimeout(()=>tcDraw(t),350)};
  h.onchange=()=>{m.querySelector('.tc-bri').hidden=!h.checked;go()};m.querySelector('#tcbn').oninput=go;m.querySelector('#tcbl').oninput=go}
async function tradeCard(t){modal(`<h2>Trade card</h2><div class="subt">Share it on WhatsApp, Instagram or anywhere. It shows your character, the stock and the result.</div>${tcBrandRow()}<div class="tc-prev" id="tcp"><div class="muted">Drawing…</div></div><div class="acts"><button class="btn" onclick="closeModal()">Close</button><button class="btn" id="tcd" disabled>⬇ Download</button><button class="btn pri" id="tcs" disabled>📤 Share</button></div>`);
  tcBrandBind(t);tcDraw(t)}
async function tcDraw(t){let c;try{c=await tradeCardCanvas(t)}catch(e){const p=document.getElementById('tcp');if(p)p.innerHTML='<div class="muted">Could not draw the card on this browser.</div>';return}
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));const url=URL.createObjectURL(blob),name=`zenith-${t.sym}-${new Date(t.ts||Date.now()).toISOString().slice(0,10)}.png`;
  const m=document.getElementById('modal'),p=m.querySelector('#tcp');if(!p)return;p.innerHTML=`<img src="${url}" alt="Trade card">`;
  const dl=()=>{const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()};
  const file=new File([blob],name,{type:'image/png'}),canShare=navigator.canShare&&navigator.canShare({files:[file]});
  m.querySelector('#tcd').disabled=false;m.querySelector('#tcd').onclick=dl;const sh=m.querySelector('#tcs');sh.disabled=false;if(!canShare)sh.textContent='📋 Copy image';
  sh.onclick=async()=>{try{if(canShare)await navigator.share({files:[file],title:'My trade on Zenith Desk',text:`${t.sym} ${t.pl>=0?'+':'−'}$${Math.abs(t.pl).toFixed(2)} on Zenith Desk`});
    else{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);toast('Image copied','Paste it in WhatsApp or Instagram.')}}catch(e){if(e&&e.name!=='AbortError'){dl();toast('Saved the image instead','Attach it from your downloads.')}}}}
function myTradeCard(t){const qty=Math.round(t.outQty||t.maxQty||t.inQty||0);tradeCard({uid:ME?.id,username:PROFILE?.username||'Me',avatar:PROFILE?.avatar,sym:t.sym,dir:t.dir,qty,entry:t.inAvg||t.inVal/t.inQty,exit:t.outAvg||(t.outQty?t.outVal/t.outQty:null),pl:t.net??(t.pl-t.fees),ts:t.closeTs,acct:+S.settings.capital||10000})}
