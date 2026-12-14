'use strict';
/* ---------- cloud: login, sync, league (Supabase) ---------- */
const SB_URL='https://wctjdtimtgvazxwrmlzy.supabase.co',SB_KEY='sb_publishable_uTLKJVp721Qr-9T1O_AKwA_3Dcxe-gO';
const sb=(()=>{try{return window.supabase?window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null}catch(e){return null}})();
let ME=null,PROFILE=null,cloudAt=0,cloudT=null,cloudDirty=false,cloudReady=false;
const MODES=['sim','alpaca','league'];
const stripSecrets=d=>({...d,lastQuotes:{},settings:{...d.settings,apiKey:'',alpKey:'',alpSecret:'',alpTok:''}});
function cloudQueue(){if(!ME||!cloudReady)return;cloudDirty=true;if(cloudT)return;cloudT=setTimeout(()=>{cloudT=null;cloudPush()},8000)}
async function cloudPush(force){if(!ME||!cloudReady||(!cloudDirty&&!force))return;cloudDirty=false;
  S.updatedAt=Date.now();try{localStorage.setItem(keyFor(S.settings.broker),JSON.stringify(S))}catch(e){}
  const {error}=await sb.from('user_state').upsert({user_id:ME.id,mode:S.settings.broker,data:stripSecrets(S),updated_at:new Date().toISOString()});
  if(!error)cloudAt=Date.now()}
async function cloudPull(){if(!ME)return;const {data,error}=await sb.from('user_state').select('mode,data');if(error){cloudReady=true;return}
  let changed=false;
  for(const row of data||[]){if(!MODES.includes(row.mode)||!row.data||row.data.version!==2)continue;
    let loc=null;try{loc=JSON.parse(localStorage.getItem(keyFor(row.mode)))}catch(e){}
    if(loc&&(loc.updatedAt||0)>=(row.data.updatedAt||0))continue;
    const keep=loc?.settings||(row.mode===S.settings.broker?S.settings:{});
    const merged={...row.data,lastQuotes:loc?.lastQuotes||{},settings:{...row.data.settings,apiKey:keep.apiKey||S.settings.apiKey||'',alpKey:keep.alpKey||S.settings.alpKey||'',alpSecret:keep.alpSecret||S.settings.alpSecret||'',alpTok:keep.alpTok||S.settings.alpTok||'',provider:keep.provider||S.settings.provider||row.data.settings.provider,broker:row.mode}};
    localStorage.setItem(keyFor(row.mode),JSON.stringify(merged));
    if(row.mode===S.settings.broker){S=merged;S.settings={...fresh().settings,...S.settings};changed=true}}
  cloudReady=true;cloudAt=Date.now();
  if(changed){if(S.settings.broker==='league')leagueRules();render();connectWS();toast('Account synced','Loaded your latest data from the cloud.')}
  cloudQueue()}
async function loadProfile(){if(!ME)return;let {data}=await sb.from('profiles').select('*').eq('id',ME.id).maybeSingle();
  if(!data){const want=(ME.user_metadata&&ME.user_metadata.username)||'';if(want){const r=await sb.from('profiles').insert({id:ME.id,username:want}).select().maybeSingle();data=r.data}}
  PROFILE=data;if(!PROFILE)askUsername();await loadOwned();myRank();plusLoad().then(()=>{try{render()}catch(e){}})}
function nameHint(){const m=(ME&&ME.user_metadata)||{};const raw=(m.full_name||m.name||(ME&&ME.email||'').split('@')[0]||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'_').replace(/[^A-Za-z0-9_.]/g,'');return raw.slice(0,20)}
function askUsername(msg){modal(`<h2>Pick a username</h2><div class="subt">${msg?`<span class="down">${esc(msg)}</span>`:'This is the name your friends see on the leaderboard. 3 to 20 letters, numbers, _ or .'}</div>
  <label class="f">Username<input name="u" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(nameHint())}"></label><div class="acts"><button class="btn pri" id="ok">Save</button></div>`,m=>m.querySelector('#ok').onclick=async()=>{const u=val(m,'u').trim();
    if(!/^[A-Za-z0-9_.]{3,20}$/.test(u))return askUsername('Use 3 to 20 letters, numbers, _ or .');
    const {data,error}=await sb.from('profiles').upsert({id:ME.id,username:u}).select().maybeSingle();
    if(error)return askUsername(error.code==='23505'?'That username is taken.':error.message);PROFILE=data;closeModal();render();toast('Welcome, '+u)})}
let GOOGLE_ON=null;function googleOn(){if(GOOGLE_ON!==null)return Promise.resolve(GOOGLE_ON);return fetch(SB_URL+'/auth/v1/settings',{headers:{apikey:SB_KEY}}).then(r=>r.json()).then(j=>GOOGLE_ON=!!(j.external&&j.external.google)).catch(()=>null)}
const G_IC='<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
async function googleSignIn(onMsg){const ok=await googleOn();if(ok===false)return onMsg('Google sign-in isn’t switched on yet. Use email for now.','down');
  const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});if(error)onMsg(error.message,'down')}
function showLogin(note){if(!sb)return toast('Online features unavailable','Check your connection and reload.','warn');
  document.getElementById('login')?.remove();let tab='in',pending='';const el=document.createElement('div');el.className='login';el.id='login';
  const draw=()=>{el.innerHTML=`<div class="box">${langPick()}${logoSVG(48,'lg')}<h1>${esc(APP_NAME)}</h1><div class="ink2">Paper trading practice. Compete with friends in weekly day-trading leagues.</div>
   <button class="btn gbtn" id="lgg">${G_IC}<span>Continue with Google</span></button><div class="lor"><span>or</span></div>
   <div class="tabs"><button data-t="in" class="${tab==='in'?'on':''}">Sign in</button><button data-t="up" class="${tab==='up'?'on':''}">Create account</button></div>
   ${tab==='up'?'<label>Username<input id="lu" maxlength="20" autocomplete="username" spellcheck="false" placeholder="shown on the leaderboard"></label>':''}
   <label>Email<input id="le" type="email" autocomplete="email" spellcheck="false"></label>
   <label>Password<input id="lp" type="password" autocomplete="${tab==='up'?'new-password':'current-password'}" placeholder="${tab==='up'?'at least 8 characters':''}"></label>
   <button class="btn pri go" id="lgo">${tab==='up'?'Create account':'Sign in'}</button>
   <div class="msg ${note?'up':''}" id="lmsg">${note?esc(note):''}</div><div id="lrs" style="display:${pending?'block':'none'};text-align:center;margin-top:6px"><button class="btn sm" id="lrsb">Resend confirmation email</button></div>
   ${tab==='in'?'<a class="skip" id="lfg">Forgot password?</a>':''}<a class="skip" id="lsk">Continue without an account (this device only)</a><div class="muted" style="font-size:11px;text-align:center;margin-top:10px">By creating an account you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</div></div>`;
   el.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;note='';pending='';draw()});
   el.querySelector('#lrsb').onclick=async()=>{const em=pending||el.querySelector('#le').value.trim();if(!em)return;const b=el.querySelector('#lrsb');b.disabled=true;
     const {error}=await sb.auth.resend({type:'signup',email:em,options:{emailRedirectTo:location.origin+location.pathname}});
     const e=el.querySelector('#lmsg');e.className='msg '+(error?'down':'up');e.textContent=error?(/rate|seconds|limit/i.test(error.message)?'Too many emails for now. Wait a few minutes and try again.':error.message):'Sent again to '+em+'. Check spam too.';setTimeout(()=>{b.disabled=false},30000)};
   const msg=(t,c)=>{const e=el.querySelector('#lmsg');e.className='msg '+(c||'');e.textContent=c==='down'?humanErr(t):t};
   el.querySelector('#lgg').onclick=async()=>{const b=el.querySelector('#lgg');b.disabled=true;msg('…');await googleSignIn(msg);setTimeout(()=>{b.disabled=false},4000)};
   el.querySelector('#lsk').onclick=()=>{localStorage.setItem('zenithdesk.skipLogin','1');el.remove()};
   const fg=el.querySelector('#lfg');if(fg)fg.onclick=async()=>{const em=el.querySelector('#le').value.trim();if(!em)return msg('Type your email first.','down');
     const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});msg(error?error.message:'Check your email for a reset link.',error?'down':'up')};
   const go=async()=>{const em=el.querySelector('#le').value.trim(),pw=el.querySelector('#lp').value;if(!em||!pw)return msg('Enter email and password.','down');
     el.querySelector('#lgo').disabled=true;msg('…');
     try{if(tab==='up'){const u=el.querySelector('#lu').value.trim();if(!/^[A-Za-z0-9_.]{3,20}$/.test(u)){msg('Username: 3 to 20 letters, numbers, _ or .','down');return}
         if(pw.length<8){msg('Password needs at least 8 characters.','down');return}
         const {data:tk}=await sb.from('profiles').select('id').eq('username',u).maybeSingle().then(r=>r,()=>({data:null}));if(tk){msg('That username is taken.','down');return}
         const {data,error}=await sb.auth.signUp({email:em,password:pw,options:{data:{username:u},emailRedirectTo:location.origin+location.pathname}});
         if(error){msg(/not authorized/i.test(error.message)?'The app can’t send confirmation emails to this address yet. The app owner needs to finish the email setup (custom SMTP) in Supabase.':/rate limit/i.test(error.message)?'Too many sign-ups right now. Try again in a few minutes.':error.message,'down');return}
         if(!data.session){tab='in';pending=em;note='Almost there! We sent a confirmation link to '+em+'. Open it on this device (check spam), and you’ll be signed in.';draw();el.querySelector('#le').value=em;return}}
       else{const {error}=await sb.auth.signInWithPassword({email:em,password:pw});if(error){if(/not confirmed/i.test(error.message)){pending=em;msg('Confirm your email first: open the link we sent to '+em+'.','down');el.querySelector('#lrs').style.display='block';return}msg(error.message==='Invalid login credentials'?'Wrong email or password.':error.message,'down');return}}
     }finally{const b=el.querySelector('#lgo');if(b)b.disabled=false}};
   el.querySelector('#lgo').onclick=go;el.querySelectorAll('input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter')go()});
   setTimeout(()=>el.querySelector(tab==='up'?'#lu':'#le')?.focus(),50)};
  draw();document.body.appendChild(el)}
async function onSession(session){const was=ME&&ME.id;ME=session?session.user:null;
  if(ME&&(/type=signup|access_token/.test(location.hash)||/[?&]code=/.test(location.search))){history.replaceState(null,'',location.pathname);(ME.app_metadata&&ME.app_metadata.provider&&ME.app_metadata.provider!=='email')?toast('Welcome to '+APP_NAME+'!'):toast('Email confirmed','Welcome to '+APP_NAME+'!')}
  if(!ME){PROFILE=null;cloudReady=false;/* may run before the later scripts have declared these */try{OWNED=new Set();IS_ADMIN=false;NT=null;CHAL=null;STREAK=null;renderMe();renderBell();renderQBtn()}catch(e){}return}
  document.getElementById('login')?.remove();
  if(was===ME.id)return;
  await loadProfile();await cloudPull();inviteTry();if(S.settings.broker==='league')leaguePost();render();setTimeout(()=>{if(PROFILE&&!document.getElementById('scrim')?.classList.contains('on'))showTour()},600);setTimeout(socialTick,2500);setTimeout(()=>{questsPull().catch(()=>{});dailyCheck()},1800);alpFinish()}
/* run after every script has loaded: auth can answer while later files are still downloading */
let DOM_OK=false;document.addEventListener('DOMContentLoaded',()=>{DOM_OK=true},{once:true});
const afterLoad=f=>DOM_OK?f():document.addEventListener('DOMContentLoaded',f,{once:true});
if(sb){
  sb.auth.onAuthStateChange((ev,session)=>{
    if(ev==='PASSWORD_RECOVERY')setTimeout(()=>modal(`<h2>Set a new password</h2><label class="f">New password<input name="p" type="password" autocomplete="new-password"></label><div class="acts"><button class="btn pri" id="ok">Save</button></div>`,m=>m.querySelector('#ok').onclick=async()=>{const p=val(m,'p');if(p.length<8)return toast('At least 8 characters','','down');const {error}=await sb.auth.updateUser({password:p});if(error)return toast('Could not save',error.message,'down');closeModal();toast('Password updated')}),300);
    afterLoad(()=>setTimeout(()=>onSession(session),0))});
  sb.auth.getSession().then(({data})=>afterLoad(()=>{if(data.session)return;if(invitePending())inviteWelcome();else if(localStorage.getItem('zenithdesk.skipLogin')!=='1')showLogin()}));
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cloudPush();else if(ME){cloudPull();dailyCheck()}});
