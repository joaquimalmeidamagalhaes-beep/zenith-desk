'use strict';
/* ---------- pre-trade checklist ---------- */
const CHK_DEF={on:true,items:['The trend is on my side (daily and intraday)','I know my setup and why I am entering now']};
function chkCfg(){const c=S.settings.chk;return c&&Array.isArray(c.items)?c:CHK_DEF}
let tkChk=new Set(),tkChkSym=null;
function isOpening(){const p=S.positions[S.sel];if(!p)return true;const q=parseInt(tk.qty)||0;return tk.side==='buy'?(p.qty>0||q>-p.qty):(p.qty<0||q>p.qty)}
function chkState(){const c=chkCfg();if(!c.on||!isOpening())return null;if(tkChkSym!==S.sel){tkChk=new Set();tkChkSym=S.sel}
  const q=parseInt(tk.qty)||0,ref=refPrice(),sl=num(tk.sl),buy=tk.side==='buy';const slOk=!!(tk.bracket&&ref&&sl&&(buy?sl<ref:sl>ref));
  const riskU=S.settings.capital*S.settings.riscoPct/100,risk=slOk?Math.abs(ref-sl)*q:null;
  const items=[['stop','Stop loss is set',slOk,1],['risk',`Risk ≤ ${S.settings.riscoPct}% of capital (${$(riskU)})${risk!=null&&q?' · now '+$(risk):''}`,slOk&&q>0&&risk<=riskU*1.05,1],...c.items.map((t,i)=>['m'+i,t,tkChk.has('m'+i),0])];
  return{items,ok:items.every(i=>i[2])}}
/* ---------- news & earnings ---------- */
let NEWS={};const NEWSP={};
function loadNews(s){if(NEWS[s]&&Date.now()-NEWS[s].at<300000)return Promise.resolve(NEWS[s]);if(NEWSP[s])return NEWSP[s];
  return NEWSP[s]=(async()=>{const out={at:Date.now(),items:[],earn:null,err:'',src:''};const st=S.settings;const fh=st.apiKey;const d0=new Date(Date.now()-14*864e5).toISOString().slice(0,10),td=todayNY();
    try{if(alpOk()){const r=await fetch(`https://data.alpaca.markets/v1beta1/news?symbols=${encodeURIComponent(s)}&limit=20&sort=desc`,{headers:alpHeaders()});if(!r.ok)throw new Error('news '+r.status);const j=await r.json();out.src='Benzinga via Alpaca';
        out.items=(j.news||[]).map(n=>({h:n.headline,src:n.source==='benzinga'?(n.author||'Benzinga'):(n.source||''),t:Date.parse(n.created_at),u:n.url,sum:n.summary,syms:n.symbols||[]}))}
      else if(fh){const r=await fetch(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(s)}&from=${d0}&to=${td}&token=${encodeURIComponent(fh)}`);if(!r.ok)throw new Error('news '+r.status);const j=await r.json();out.src='Finnhub';
        out.items=(Array.isArray(j)?j:[]).slice(0,20).map(n=>({h:n.headline,src:n.source,t:n.datetime*1000,u:n.url,sum:n.summary,syms:[]}))}}catch(e){out.err=e.message||'offline'}
    if(fh){try{const r=await fetch(`https://finnhub.io/api/v1/calendar/earnings?from=${addDays(td,-120)}&to=${addDays(td,120)}&symbol=${encodeURIComponent(s)}&token=${encodeURIComponent(fh)}`);if(r.ok){const j=await r.json();const L=(j.earningsCalendar||[]).filter(e=>e.symbol===s).sort((a,b)=>a.date<b.date?-1:1);
        out.earn={next:L.find(e=>e.date>=td)||null,last:L.filter(e=>e.date<td).pop()||null}}else out.earn={err:'earnings '+r.status}}catch(e){out.earn={err:'offline'}}}
    NEWS[s]=out;delete NEWSP[s];return out})()}
function newsHTML(s,c){const e=c.earn,td=todayNY();const hr=h=>h==='bmo'?'before the open':h==='amc'?'after the close':h==='dmh'?'during market hours':'';
  const eps=v=>v==null?'—':'$'+n2(v,2);const rev=v=>v==null?'—':v>=1e9?'$'+n2(v/1e9,2)+'B':'$'+n2(v/1e6,0)+'M';
  let eh;if(!S.settings.apiKey)eh=`<div class="muted">Earnings dates need a free Finnhub key. Add it in <a href="#ajustes">Settings → Market data</a> (the optional field under Alpaca).</div>`;
  else if(!e||e.err)eh=`<div class="muted">Earnings dates unavailable${e?.err?' ('+esc(e.err)+')':''}.</div>`;
  else{const n=e.next,l=e.last;const dd=n?Math.round((Date.parse(n.date)-Date.parse(td))/864e5):null;
    eh=`<div class="ern">${n?`<div><span class="muted">Next report</span><b class="${dd<=7?'warnc':''}">${n.date}${dd===0?' · today':dd===1?' · tomorrow':' · in '+dd+' days'}</b><span>${hr(n.hour)}${n.epsEstimate!=null?' · EPS est. '+eps(n.epsEstimate):''}${n.revenueEstimate!=null?' · revenue est. '+rev(n.revenueEstimate):''}</span></div>`:'<div><span class="muted">Next report</span><b>not scheduled in the next 4 months</b></div>'}
      ${l?`<div><span class="muted">Last report</span><b>${l.date}</b><span>EPS ${eps(l.epsActual)} vs ${eps(l.epsEstimate)} est.${l.epsActual!=null&&l.epsEstimate!=null?(l.epsActual>=l.epsEstimate?' <span class="up">beat</span>':' <span class="down">miss</span>'):''}${l.revenueActual!=null?' · revenue '+rev(l.revenueActual):''}</span></div>`:''}</div>`}
  const items=c.items.length?c.items.map(n=>`<a class="nw" href="${esc(n.u||'#')}" target="_blank" rel="noopener noreferrer"><div class="nt"><b>${esc(n.h||'')}</b><span class="muted">${ago(new Date(n.t).toISOString())}${n.src?' · '+esc(n.src):''}${n.syms.length>1?' · '+n.syms.slice(0,4).map(esc).join(', '):''}</span></div>${n.sum?`<div class="ns">${esc(n.sum.slice(0,220))}${n.sum.length>220?'…':''}</div>`:''}</a>`).join('')
    :`<div class="empty"><b>${c.err?'News unavailable':'No recent news for '+s}</b>${c.err?esc(c.err)+'. '+(hasData()?'':'Connect Alpaca in Settings.'):'Quiet is normal for many stocks.'}</div>`;
  return`<div class="newsw"><div class="card ernc"><h3>📅 Earnings · ${s}</h3>${eh}</div><div class="nlist">${items}${c.src?`<div class="muted" style="font-size:11px;padding:8px 2px">News from ${c.src} · updated ${tNY(c.at)} ET · headlines only, not advice.</div>`:''}</div></div>`}
