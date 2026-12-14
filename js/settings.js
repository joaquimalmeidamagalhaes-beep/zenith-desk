'use strict';
/* ---------- AJUSTES ---------- */
V.ajustes=v=>{const st=S.settings;
  v.innerHTML=`<div class="page"><h1>Settings</h1><div class="subt">Everything is saved in this browser, on this device.</div>
  <div class="grid g2">
   <div class="card"><h3>Market data</h3>
     <p class="ink2" style="margin-top:0">Real-time prices come from your free Alpaca paper account. The easy way: one click, no keys to copy.</p>
     ${alpConnUI()}
     <details style="margin-top:12px" ${st.alpKey||st.provider==='finnhub'||(ALP_PENDING&&!st.alpTok)?'open':''}><summary class="muted" style="cursor:pointer;font-size:12.5px">Advanced: paste API keys instead</summary><div style="margin-top:10px">
     <label class="f">Provider<select id="prov"><option value="finnhub" ${prov()==='finnhub'?'selected':''}>Finnhub (one key, email sign-up)</option><option value="alpaca" ${prov()==='alpaca'?'selected':''}>Alpaca paper (IEX real-time, key + secret)</option></select></label>
     <div id="pf" style="display:${prov()==='finnhub'?'block':'none'};margin-top:10px">
       <div class="hint" style="margin-bottom:6px">Create a free key at <a href="https://finnhub.io/register" target="_blank" rel="noopener">finnhub.io/register</a>, then copy it from the dashboard.</div>
       <label class="f">Finnhub API key<input id="k" value="${esc(st.apiKey)}" placeholder="paste your key here" autocomplete="off" spellcheck="false"></label></div>
     <div id="pa" style="display:${prov()==='alpaca'?'block':'none'};margin-top:10px">
       <div class="hint" style="margin-bottom:6px">Sign up free at <a href="https://app.alpaca.markets/signup" target="_blank" rel="noopener">alpaca.markets</a>, switch to <b>Paper</b>, and generate API keys. Use paper keys only, never live ones. The secret is shown once.</div>
       <label class="f">Alpaca API Key ID<input id="ak" value="${esc(st.alpKey)}" placeholder="PK…" autocomplete="off" spellcheck="false"></label>
       <label class="f" style="margin-top:8px">Alpaca Secret Key<input id="as" type="password" value="${esc(st.alpSecret)}" placeholder="paste the secret" autocomplete="off" spellcheck="false"></label>
       <label class="f" style="margin-top:8px">Finnhub key (optional)<input id="k2" value="${esc(st.apiKey)}" placeholder="for earnings dates" autocomplete="off" spellcheck="false"><span class="hint">Free at finnhub.io. Only used for earnings dates on the News tab.</span></label>
       <div class="hint" style="margin-top:6px">Free plan: one live stream at a time (a second device falls back to quotes every 5 s), up to 30 symbols. Prices come from the IEX exchange.</div></div>
     <div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" id="ksave">Save &amp; connect</button><button class="btn" id="ktest">Test with AAPL</button></div></div></details><div id="kres" class="muted" style="margin-top:8px;font-size:12px">${hasData()?`Now using ${PROV_NAME[prov()]}${dataErr?` · <span class="down">${esc(dataErr)}</span>`:restOk?' · <span class="up">working</span>':''}`:''}</div>
     <div class="muted" style="font-size:12px;margin-top:6px">Keys stay in this browser only. To set up your phone, download a backup here and restore it there.</div></div>
   <div class="card"><h3>Your account</h3>${!sb?'<p class="ink2" style="margin-top:0">Online features could not load (offline?). Everything still works on this device.</p>':ME?`<p class="ink2" style="margin-top:0;display:flex;align-items:center;gap:10px">${avatar(PROFILE?.avatar,ME.id,36)}<span>Signed in as <a href="#perfil"><b>${esc(PROFILE?.username||'…')}</b></a> · ${esc(ME.email||'')}</span></p><div class="muted" style="font-size:12px">Your simulator and League accounts sync to the cloud. API keys stay on each device.${cloudAt?' Last sync '+tBR(cloudAt)+'.':''}</div><div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="sync">Sync now</button><button class="btn dangero" id="out">Sign out</button></div>`:`<p class="ink2" style="margin-top:0">Sign in to sync between your Mac and phone and to compete with friends.</p><button class="btn pri" id="in">Sign in or create account</button>`}</div>
   <div class="card" id="uimode"><h3>Order ticket</h3><p class="ink2" style="margin-top:0"><b>Simple</b>: pick an amount in dollars (“Buy $100 of Apple”) with an optional safety net. <b>Advanced</b>: order types, limit and stop prices, ${term('short','short selling')}, sizing by risk and the pre-trade checklist.</p>${modeSw()}</div>
   ${pushCard()}
   ${IS_ADMIN&&ME?`<div class="card"><h3>Admin</h3><p class="ink2" style="margin-top:0">Owner only. See how many real people sign up, come back and trade (no third-party analytics).</p><a class="btn sm pri" href="#metricas">📊 Open Metrics</a></div>`:''}
   <div class="card"><h3>Broker</h3>
     <p class="ink2" style="margin-top:0">Where your orders go. Your journal, reports and discipline locks work the same in both.</p>
     <label class="f">Orders go to<select id="brk"><option value="sim" ${!isAlp()?'selected':''}>Built-in simulator (this device only)</option><option value="alpaca" ${isAlp()?'selected':''}>Alpaca paper account (synced on all devices)</option><option value="league" ${st.broker==='league'?'selected':''}>League competition (weekly, $10,000, day trade)</option></select></label>
     <div id="brkst" class="muted" style="font-size:12px;margin-top:8px">${isAlp()?(S.alp?.err?`<span class="down">${esc(S.alp.err)}</span>`:S.alp?.acct?`Connected · account ${esc(S.alp.acct.num||'')} · equity ${$(S.alp.acct.equity)} · synced ${tBR(S.alp.syncedAt)}${S.alp.acct.pdt?' · flagged as pattern day trader':''}`:'Connecting…'):'Each mode keeps its own journal. Switching back and forth loses nothing.'}</div>
     <div class="hint" style="margin-top:6px">Alpaca uses your Alpaca connection from Market data. With Alpaca, balance, buying power and fills come from Alpaca; starting capital, leverage, commission and slippage below only apply to the simulator. To reset the Alpaca balance, use Reset in the Alpaca dashboard (it may give you new keys).</div></div>
   <div class="card"><h3>Account</h3><div class="fgrid">
     ${IS_ADMIN?'':`<div class="hint" style="grid-column:1/-1;margin:0 0 4px">🔒 Same rules for everyone: $10,000 starting capital, margin account, 2x leverage, no commission, $0.01 slippage.${st.capital!==10000&&!isAlp()?` This account started with ${$(st.capital)}. Reset it below to start over with $10,000.`:''}</div>`}
     <label class="f">Starting capital ($)<input id="cap" inputmode="decimal" value="${IS_ADMIN?st.capital:10000}" ${IS_ADMIN?'':'disabled'}><span class="hint">${IS_ADMIN?'Changing this resets the account':'Fixed at $10,000'}</span></label>
     <label class="f">Account type<select id="conta" ${IS_ADMIN?'':'disabled'}><option value="margem" ${st.conta==='margem'?'selected':''}>Margin (allows shorting)</option><option value="caixa" ${st.conta==='caixa'?'selected':''}>Cash (no leverage)</option></select></label>
     <label class="f">Leverage (margin)<select id="alav" ${IS_ADMIN?'':'disabled'}>${[1,2,4].map(x=>`<option ${st.alavancagem==x?'selected':''} value="${x}">${x}x</option>`).join('')}</select><span class="hint">2x is the Reg T standard</span></label>
     <label class="f">Default order style<select id="estp"><option value="day" ${st.estiloPadrao==='day'?'selected':''}>Day trade</option><option value="swing" ${st.estiloPadrao==='swing'?'selected':''}>Swing</option></select></label></div></div>
   <div class="card"><h3>Risk management</h3><div class="fgrid">
     <label class="f">Risk per trade (% of capital)<input id="rp" inputmode="decimal" value="${st.riscoPct}"><span class="hint">Used by “Size by risk”</span></label>
     <label class="f">Max daily loss ($)<input id="pmd" inputmode="decimal" value="${st.perdaMaxDia}"><span class="hint">When hit, new entries are blocked until the next day</span></label>
     <label class="f">Max trades per day<input id="mtd" inputmode="numeric" value="${st.maxTradesDia}"></label>
     <label class="f">Max open positions<input id="mp" inputmode="numeric" value="${st.maxPos}"></label></div>
     <label class="chkl" style="margin-top:12px"><input type="checkbox" id="az" ${st.autoZerar?'checked':''}> Auto-flatten day-trade positions at 3:55 PM ET</label>
     <label class="chkl" style="margin-top:8px"><input type="checkbox" id="pdt" ${st.pdtAntigo?'checked':''}> Simulate the old PDT rule (3 day trades in 5 sessions under $25k)</label>
     <div class="hint" style="margin-top:4px">FINRA replaced the PDT rule in 2026; some brokers may keep it until Oct 2027.</div></div>
   <div class="card"><h3>Pre-trade checklist</h3><p class="ink2" style="margin-top:0">Before a new entry, the ticket asks you to tick each item. The order button stays off until everything is checked. Closing a position never asks.</p>
     <label class="chkl"><input type="checkbox" id="chkon" ${chkCfg().on?'checked':''}> Use the checklist</label>
     <div class="hint" style="margin:10px 0 6px">Always checked by the app: <b>stop loss is set</b> and <b>risk ≤ ${st.riscoPct}% of capital</b>.</div>
     <label class="f">Your own items (one per line, up to 8)<textarea id="chkit" rows="4" style="resize:vertical">${esc(chkCfg().items.join('\n'))}</textarea></label></div>
   <div class="card"><h3>Simulated execution</h3><div class="fgrid">
     <label class="f">Commission per order ($)<input id="com" inputmode="decimal" value="${st.comissao}" ${IS_ADMIN?'':'disabled'}></label>
     <label class="f">Slippage on market &amp; stop orders ($ per share)<input id="slp" inputmode="decimal" value="${st.slippage}" ${IS_ADMIN?'':'disabled'}></label></div>
     <label class="chkl" style="margin-top:12px"><input type="checkbox" id="fh" ${st.foraHorario?'checked':''}> Fill orders outside regular market hours (practice mode)</label>
     <label class="chkl" style="margin-top:8px"><input type="checkbox" id="som" ${st.som?'checked':''}> Sounds for fills and alerts</label></div>
   <div class="card"><h3>Backup</h3><p class="ink2" style="margin-top:0">Clearing browser data erases the account. Download a backup now and then; it also lets you move the account to another device.</p>
     <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" id="bexp">Download backup</button><label class="btn">Restore backup<input type="file" id="bimp" accept=".json" style="display:none"></label></div>
     <div class="muted" style="font-size:12px;margin-top:8px">${S.trades.length} trades · ${S.orders.length} orders · ${S.fills.length} fills</div></div>
   <div class="card"><h3 class="down">Reset account</h3><p class="ink2" style="margin-top:0">${isAlp()?'Clears the journal in this mode. Your Alpaca positions and orders stay; reset those in the Alpaca dashboard.':'Deletes positions, orders, trades and journal. Keeps settings, API key and watchlist.'}</p><button class="btn dangero" id="rst">Reset account</button></div>
  </div>
  <div class="muted" style="font-size:12px;margin-top:18px">Shortcuts on the Trade screen: <span class="kbd">B</span> buy · <span class="kbd">S</span> sell · <span class="kbd">Z</span> close symbol · <span class="kbd">/</span> search. Paper trading for practice, no real money. Not investment advice. · <a href="terms.html" target="_blank" rel="noopener">Terms</a> · <a href="privacy.html" target="_blank" rel="noopener">Privacy</a> · <a href="#" id="tourAgain">Show the welcome tour</a> · Version ${APP_VER}</div></div>`;
  const g=id=>document.getElementById(id);
  const upd=()=>{const cap=num(g('cap').value);
    Object.assign(st,{conta:g('conta').value,alavancagem:+g('alav').value,estiloPadrao:g('estp').value,riscoPct:num(g('rp').value)||1,perdaMaxDia:num(g('pmd').value)??0,maxTradesDia:parseInt(g('mtd').value)||10,maxPos:parseInt(g('mp').value)||5,autoZerar:g('az').checked,pdtAntigo:g('pdt').checked,comissao:num(g('com').value)||0,slippage:num(g('slp').value)??0,foraHorario:g('fh').checked,som:g('som').checked,chk:{on:g('chkon').checked,items:g('chkit').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,8)}});
    if(st.broker==='league'){leagueRules();saveNow();render();toast('League rules are fixed','Starting cash, leverage, costs and day-trade rules are the same for everyone. Your risk limits still apply.');return}
    tk.estilo=st.estiloPadrao;simRules();
    if(IS_ADMIN&&cap&&cap!==st.capital){modal(`<h2>Change capital to ${$(cap)}?</h2><div class="subt">This resets the account (positions, orders and trades).</div><div class="acts"><button class="btn" id="no">Cancel</button><button class="btn pri" id="ok">Change &amp; reset</button></div>`,m=>{m.querySelector('#no').onclick=()=>{closeModal();render()};m.querySelector('#ok').onclick=()=>{st.capital=cap;resetAcct();closeModal();render()}});return}
    saveNow();renderKPIs();toast('Settings saved')};
  ['conta','alav','estp','rp','pmd','mtd','mp','az','pdt','com','slp','fh','som','cap','chkon','chkit'].forEach(id=>g(id).addEventListener('change',upd));
  if(g('out'))g('out').onclick=async()=>{await cloudPush(true);await sb.auth.signOut();ME=null;PROFILE=null;if(S.settings.broker==='league')await switchBroker('sim');localStorage.removeItem('zenithdesk.skipLogin');showLogin()};
  bindModeSw(v.querySelector('#uimode'));pushCardBind(v);alpConnBind(v);if(g('in'))g('in').onclick=()=>showLogin();if(g('tourAgain'))g('tourAgain').onclick=e=>{e.preventDefault();showTour(true)};
  if(g('sync'))g('sync').onclick=async()=>{await cloudPush(true);await cloudPull();toast('Synced')};
  g('brk').onchange=async()=>{const to=g('brk').value;const st2=g('brkst');
    if(to==='sim'){await switchBroker('sim');toast('Using the built-in simulator');return}
    if(to==='league'){if(!ME){g('brk').value=st.broker;showLogin('Sign in to join the League.');return}await switchBroker('league');location.hash='liga';return}
    const k=g('ak').value.trim()||st.alpKey,sec=g('as').value.trim()||st.alpSecret;
    if(!k||!sec){g('brk').value='sim';st2.innerHTML='<span class="down">First choose Alpaca under Market data and paste your paper Key ID and Secret.</span>';return}
    st2.textContent='Checking your Alpaca paper account…';
    try{const ac=await alpReq('/account',{}, {k,s:sec});st.alpKey=k;st.alpSecret=sec;if(!st.apiKey||st.provider!=='finnhub')st.provider='alpaca';
      await switchBroker('alpaca');connectWS();toast('Connected to Alpaca paper',`Equity ${$(+ac.equity)}`)}
    catch(e){g('brk').value='sim';st2.innerHTML=`<span class="down">Alpaca said: ${esc(e.message)}. Use paper keys and check both are complete.</span>`}};
  g('prov').onchange=()=>{const a=g('prov').value==='alpaca';g('pa').style.display=a?'block':'none';g('pf').style.display=a?'none':'block';g('kres').textContent=''};
  g('ksave').onclick=()=>{st.provider=g('prov').value;st.apiKey=(g('prov').value==='alpaca'?g('k2'):g('k')).value.trim();NEWS={};st.alpKey=g('ak').value.trim();st.alpSecret=g('as').value.trim();saveNow();restOk=null;connectWS();
    if(prov()==='alpaca')fetchSnaps(neededSyms());else neededSyms().slice(0,5).forEach((s,i)=>setTimeout(()=>fetchQuote(s),i*300));
    toast(hasData()?'Connecting to '+PROV_NAME[prov()]:'Market data off','',hasData()?'':'warn')};
  g('ktest').onclick=async()=>{const r=g('kres');r.textContent='Testing…';
    if(g('prov').value==='alpaca'){const k=g('ak').value.trim(),sec=g('as').value.trim();if(!k||!sec){r.textContent='Paste the Key ID and the Secret first.';return}
      try{const x=await fetch('https://data.alpaca.markets/v2/stocks/snapshots?feed=iex&symbols=AAPL',{headers:alpHeaders(k,sec)});if(!x.ok){r.innerHTML=`<span class="down">Failed (HTTP ${x.status}). ${x.status===401||x.status===403?'Alpaca doesn’t accept these keys: generate new keys on the Paper dashboard and paste both again (the Secret is long, about 40 characters).':'Alpaca returned an error; try again in a minute.'}</span>`;return}
        const j=await x.json();const a=(j.snapshots||j).AAPL||{};const p=a.latestTrade?.p,pc=a.prevDailyBar?.c;r.innerHTML=`<span class="up">It works.</span> AAPL ${$(p)}${pc?` (${pct((a.dailyBar?.c/pc-1)*100)})`:''} · last IEX trade ${a.latestTrade?dtBR(isoTs(a.latestTrade.t)):'—'}`}catch(e){r.innerHTML='<span class="down">Can’t reach Alpaca.</span>'}
      return}
    const k=g('k').value.trim();if(!k){r.textContent='Paste the key first.';return}
    try{const x=await fetch('https://finnhub.io/api/v1/quote?symbol=AAPL&token='+encodeURIComponent(k));if(!x.ok){r.innerHTML=`<span class="down">Failed (HTTP ${x.status}). Check the key.</span>`;return}const j=await x.json();r.innerHTML=`<span class="up">It works.</span> AAPL ${$(j.c)} (${pct(j.dp)}) · quote time ${dtBR(j.t*1000)}`}catch(e){r.innerHTML='<span class="down">Can’t reach Finnhub.</span>'}};
  g('bexp').onclick=()=>download(fileSlug()+'-backup-'+todayNY()+'.json',JSON.stringify(S),'application/json');
  g('bimp').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(d.version!==2||!d.settings)throw 0;S=d;S.settings={...fresh().settings,...S.settings};if(!IS_ADMIN&&S.settings.broker!=='league')S.settings.capital=10000;simRules();saveNow();connectWS();render();toast('Backup restored')}catch(x){toast('Invalid file',`This isn’t a ${APP_NAME} backup.`,'down')}};r.readAsText(f)};
  g('rst').onclick=()=>modal(`<h2>Reset the account?</h2><div class="subt">This can’t be undone without a backup.</div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn sell" id="ok">Reset</button></div>`,m=>m.querySelector('#ok').onclick=()=>{resetAcct();closeModal();render();toast('Account reset')});
};
const SIM_FIXED={conta:'margem',alavancagem:2,comissao:0,slippage:0.01};
function simRules(){if(IS_ADMIN||!S.settings||S.settings.broker==='league')return;Object.assign(S.settings,SIM_FIXED)}
function resetAcct(){if(!IS_ADMIN&&!isAlp())S.settings.capital=10000;floorBusy=0;const keep={settings:S.settings,watchlist:S.watchlist,sel:S.sel,lastQuotes:S.lastQuotes};S={...fresh(),...keep};S.cash=S.settings.capital;saveNow();if(isAlp())alpSync()}
function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}

