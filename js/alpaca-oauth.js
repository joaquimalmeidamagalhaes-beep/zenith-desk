'use strict';
/* ---------- Connect with Alpaca (OAuth): no keys to copy. The secret lives in a Supabase Edge Function. ---------- */
const ALP_PENDING=true; // set to false once Alpaca approves the Zenith Desk OAuth app
const ALP_REDIRECT=location.origin+location.pathname.replace(/[^/]*$/,'')+'alpaca.html';
let alpConnBusy=false;
function alpConnUI(){const st=S.settings;
  if(st.alpTok)return`<div class="aconn ok"><span class="ai">✓</span><div style="flex:1"><b>Alpaca connected</b><div class="muted" style="font-size:12px">Paper account, real-time IEX prices. Connected on this device.</div></div><button class="btn sm dangero" id="adisc">Disconnect</button></div>`;
  return`<div class="aconn"><button class="btn pri big" id="aconn" style="flex:1">${alpConnBusy?'Connecting…':'🔗 Connect with Alpaca'}</button></div>
    <div class="hint" style="margin-top:6px">${ME?'No Alpaca account yet? You can create one (free, paper trading) on the next screen.':'Sign in to Zenith Desk first, then connect.'}</div>
    ${ALP_PENDING?`<div class="banner" style="margin-top:8px;font-size:12px">⏳ <b>Alpaca is still approving this button</b> (about 30 business days). Until then it only works for the app owner. Everyone else: open <b>Advanced</b> below and paste your free Alpaca paper keys.</div>`:''}`}
function alpConnBind(v){const c=v.querySelector('#aconn');if(c)c.onclick=alpConnect;const d=v.querySelector('#adisc');if(d)d.onclick=()=>{S.settings.alpTok='';if(!S.settings.alpKey&&S.settings.apiKey)S.settings.provider='finnhub';saveNow();try{connectWS()}catch(e){}render();toast('Alpaca disconnected on this device')}}
function alpConnect(){if(!sb||!ME)return showLogin();if(alpConnBusy)return;
  modal(`<div class="adis"><div class="adis-h">${IC.logo}<span class="adis-x">⇄</span><svg width="34" height="34" viewBox="0 0 34 34"><rect width="34" height="34" rx="9" fill="#fcd72b"/><text x="17" y="23" text-anchor="middle" font-size="17" font-weight="800" fill="#111">A</text></svg></div>
    <h2>Authorize Zenith Desk</h2>
    <p class="adis-t">By allowing Zenith Desk to access your Alpaca account, you are granting Zenith Desk access to your account information and authorization to place transactions in your account at your direction. Alpaca does not warrant or guarantee that Zenith Desk will work as advertised or expected. Before authorizing, <a href="terms.html" target="_blank" rel="noopener">learn more about Zenith Desk</a>.</p>
    <div class="hint">Zenith Desk only asks for your <b>paper</b> account. You can disconnect any time in Settings. <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a></div>
    <div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ago">Continue to Alpaca</button></div></div>`,m=>m.querySelector('#ago').onclick=()=>{closeModal();alpGo()})}
async function alpGo(){if(alpConnBusy)return;alpConnBusy=true;try{render()}catch(e){}
  try{const {data,error}=await sb.functions.invoke('alpaca-oauth',{method:'GET'});if(error||!data?.client_id)throw new Error(data?.error||'not set up');
    const state=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem('zenithdesk.oauthState',state);
    location.href='https://app.alpaca.markets/oauth/authorize?'+new URLSearchParams({response_type:'code',client_id:data.client_id,redirect_uri:ALP_REDIRECT,state,scope:'account:write trading data',env:'paper'})}
  catch(e){alpConnBusy=false;try{render()}catch(x){}toast('Alpaca login isn’t ready yet','The app owner still needs to finish the setup. Meanwhile, open “Advanced” and paste your keys.','warn')}}
async function alpFinish(){let o;try{o=JSON.parse(localStorage.getItem('zenithdesk.oauth')||'null')}catch(e){}if(!o)return;
  if(!sb||!ME)return;localStorage.removeItem('zenithdesk.oauth');const want=localStorage.getItem('zenithdesk.oauthState');localStorage.removeItem('zenithdesk.oauthState');
  if(o.error)return toast('Alpaca not connected',o.error==='access_denied'?'You cancelled on the Alpaca page.':o.error,'warn');
  if(!o.code||!want||o.state!==want||Date.now()-o.at>10*6e4)return toast('Alpaca not connected','The login link expired. Try again.','warn');
  alpConnBusy=true;try{render()}catch(e){}
  const {data,error}=await sb.functions.invoke('alpaca-oauth',{body:{code:o.code,redirect_uri:ALP_REDIRECT}});alpConnBusy=false;
  if(error||!data?.access_token){try{render()}catch(e){}return toast('Alpaca not connected',data?.error||error?.message||'Try again.','down')}
  const st=S.settings;st.alpTok=data.access_token;st.provider='alpaca';NEWS={};SCAN=null;saveNow();restOk=null;try{connectWS()}catch(e){}
  try{const ac=await alpReq('/account');toast('✓ Alpaca connected',ac&&ac.account_number?'Paper account '+ac.account_number+' · live prices on':'Live prices on')}catch(e){toast('✓ Alpaca connected','Live prices on')}
  if(localStorage.getItem('zenithdesk.tourResume')){localStorage.removeItem('zenithdesk.tourResume')}render()}
