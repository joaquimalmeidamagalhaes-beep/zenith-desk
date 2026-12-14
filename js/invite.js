'use strict';
/* ---------- invite links and 2-tap private leagues ----------
   Link: <site>/?join=CODE&by=<inviter id>. On arrival the invite is kept in localStorage
   (zenithdesk.invite) until the person is signed in with a username, then join_by_invite
   (migration 17) joins the league and gives both +150 XP the first time. Falls back to join_league. */
const INV_KEY='zenithdesk.invite';
const inviteLink=L=>location.origin+location.pathname+'?join='+encodeURIComponent(L.code)+(ME?'&by='+ME.id:'');
(()=>{const u=new URLSearchParams(location.search),c=(u.get('join')||'').trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(c))return;
  localStorage.setItem(INV_KEY,JSON.stringify({code:c,by:/^[0-9a-f-]{36}$/i.test(u.get('by')||'')?u.get('by'):null,at:Date.now()}));
  u.delete('join');u.delete('by');history.replaceState(null,'',location.pathname+(u.toString()?'?'+u:'')+location.hash)})();
function invitePending(){try{const x=JSON.parse(localStorage.getItem(INV_KEY)||'null');return x&&Date.now()-x.at<14*864e5?x:null}catch(e){return null}}
let invBusy=false;
async function inviteTry(n){const x=invitePending();if(!x||invBusy||!sb)return;
  if(!ME){if(!document.getElementById('login')&&!(n>0))inviteWelcome();return}
  if(!PROFILE){if((n||0)<20)setTimeout(()=>inviteTry((n||0)+1),3000);return}
  invBusy=true;try{let r=await sb.rpc('join_by_invite',{p_code:x.code,p_by:x.by});
    if(r.error&&/join_by_invite|function/i.test(r.error.message)){const j=await sb.rpc('join_league',{p_code:x.code});r={data:j.data?{league:j.data,reward:false}:null,error:j.error}}
    localStorage.removeItem(INV_KEY);
    if(r.error)return toast('Could not join',/No league/i.test(r.error.message)?'This invite link is no longer valid. Ask your friend for a new one.':r.error.message,'down');
    const L=r.data.league;lgSel=L.id;lgScope='league';localStorage.setItem('zenithdesk.leagueSel',L.id);
    modal(`<div class="inv-ok"><div class="inv-ic">🏆</div><h2>You’re in!</h2><p>You joined <b class="notr">${esc(L.name)}</b>.</p>${r.data.reward?'<p class="up"><b>+150 XP for you and your friend.</b></p>':''}<p class="muted">Every week everyone starts with the same $10,000 of practice money. Best % return wins.</p><div class="acts"><button class="btn pri" id="ok">See the league</button></div></div>`,m=>m.querySelector('#ok').onclick=()=>{closeModal();location.hash='liga';leagueLoad().then(()=>render()).catch(()=>{})})}
  finally{invBusy=false}}
function inviteWelcome(){modal(`<div class="inv-ok"><div class="inv-ic">👋</div><h2>A friend invited you</h2><p>Join their league on ${esc(APP_NAME)}: weekly trading contests with practice money, nothing real at stake.</p><p class="up"><b>You both get +150 XP when you join.</b></p><div class="acts"><button class="btn" id="no">Later</button><button class="btn pri" id="ok">Create my account</button></div></div>`,
  m=>{m.querySelector('#ok').onclick=()=>{closeModal();showLogin()};m.querySelector('#no').onclick=closeModal})}
/* share: the phone's share sheet when there is one, otherwise copy */
async function inviteShare(L){const url=inviteLink(L),txt=LANG==='pt'?`Entra na minha liga "${L.name}" no Zenith Desk! Toda semana a gente começa com US$ 10.000 de mentira e vê quem lucra mais. Entrando pelo link, nós dois ganhamos +150 XP:`:`Join my league "${L.name}" on Zenith Desk! Every week we all start with $10,000 of practice money and see who makes the most. Join with this link and we both get +150 XP:`;
  if(navigator.share){try{await navigator.share({title:APP_NAME,text:txt,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(txt+' '+url);toast('Invite link copied','Paste it in WhatsApp or anywhere.')}catch(e){toast('Copy this link',url)}}
const waLink=L=>'https://wa.me/?text='+encodeURIComponent((LANG==='pt'?`Entra na minha liga "${L.name}" no Zenith Desk (nós dois ganhamos +150 XP): `:`Join my league "${L.name}" on Zenith Desk (we both get +150 XP): `)+inviteLink(L));
function inviteCard(L){return`<h3>Invite friends</h3><div class="muted" style="font-size:12px;margin-bottom:10px">Send the link. They tap it, sign in and they’re in your league. You both get +150 XP.</div>
  <div class="inv-btns"><button class="btn pri" id="invSh">📤 Share invite link</button><a class="btn" href="${waLink(L)}" target="_blank" rel="noopener">WhatsApp</a></div>
  <div class="muted" style="font-size:11.5px;margin-top:10px">Or the code: <span class="code">${esc(L.code)}</span> <button class="btn sm ghost" id="lcp">Copy</button></div>${INVN&&INVN.count?`<div class="hint" style="margin-top:8px">🤝 ${INVN.count} friend${INVN.count>1?'s':''} joined with your link · +${INVN.xp} XP</div>`:''}`}
let INVN=null;function invCount(){if(!sb||!ME)return;sb.rpc('my_invites').then(r=>{if(!r.error&&r.data&&(!INVN||INVN.count!==r.data.count)){INVN=r.data;if(route()==='liga')render()}}).catch(()=>{})}
/* 2 taps: create a league with a ready name, then share */
async function quickLeague(v){if(!ME)return showLogin();const nm=(LANG==='pt'?'Liga de ':'')+(PROFILE&&PROFILE.username||'Zenith')+(LANG==='pt'?'':'’s league');
  const {data,error}=await sb.rpc('create_league',{p_name:nm.slice(0,40)});if(error)return toast('Could not create',error.message,'down');
  lgSel=data.id;lgScope='league';localStorage.setItem('zenithdesk.leagueSel',lgSel);await leagueLoad();V.liga(v||document.getElementById('view'));
  modal(`<div class="inv-ok"><div class="inv-ic">🎉</div><h2>League created</h2><p><b class="notr">${esc(data.name)}</b> is ready. Now send the link to your friends.</p><div class="acts"><button class="btn" id="no">Later</button><button class="btn pri" id="ok">📤 Share invite link</button></div><div class="muted" style="font-size:11.5px;margin-top:8px">Code: <span class="code">${esc(data.code)}</span></div></div>`,
    m=>{m.querySelector('#ok').onclick=()=>{inviteShare(data)};m.querySelector('#no').onclick=closeModal})}
