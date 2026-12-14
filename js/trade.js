'use strict';
/* ---------- OPERAR ---------- */
const V={};
V.liga=v=>viewLiga(v);
V.perfil=v=>viewPerfil(v);V.replay=v=>viewReplay(v);V.loja=v=>viewShop(v);
V.biblioteca=v=>viewLib(v);V.scanner=v=>viewScan(v);
let tk={side:'buy',type:'lmt',qty:'',limit:'',stop:'',bracket:true,sl:'',tp:'',tif:'dia',estilo:null};
let btab='posicoes';
V.operar=v=>{if(stage()===0)return V_start(v);
  tk.estilo=tk.estilo||S.settings.estiloPadrao;
  v.innerHTML=`<div class="trade">
    <section class="pane wl"><h4>Watchlist <span class="muted" style="text-transform:none;letter-spacing:0">${S.watchlist.length}</span></h4><div id="wl"></div>
      <div style="padding:10px 12px;position:relative"><div style="display:flex;gap:6px"><input id="wladd" placeholder="+ add symbol or company" autocomplete="off" spellcheck="false"><button class="btn sm" id="wllib" title="Browse all stocks">${IC.lib.replace('<svg','<svg width="15" height="15"')}</button></div><div id="wlsug" class="wlsug"></div></div></section>
    <div class="qhead" id="qh"></div>
    <div class="wlchips" id="wlc"></div>
    <div class="chart" id="chart"></div>
    <section class="pane ticket" id="ticket"></section>
    <section class="bottom"><div class="tabs" id="btabs"></div><div class="tabbody" id="bbody"></div></section>
    <div class="tbar" id="tbar"></div>
  </div>`;
  document.querySelector('.wl h4').insertAdjacentHTML('beforeend','<button class="shx" onclick="sheet()" aria-label="Close">✕</button>');
  document.getElementById('wladd').addEventListener('keydown',e=>{if(e.key==='Enter'){const first=document.querySelector('#wlsug [data-add]');const x=first?first.dataset.add:sym(e.target.value);wlAdd(x);e.target.value='';wlSug('')}else if(e.key==='Escape'){e.target.value='';wlSug('')}});
  document.getElementById('wladd').addEventListener('input',e=>wlSug(e.target.value));document.getElementById('wladd').addEventListener('blur',()=>setTimeout(()=>wlSug(''),200));
  document.getElementById('wllib').onclick=()=>libPicker();
  renderWL();renderQHead();buildChart(S.sel);buildTicket();renderBottom();
};
function renderWLC(){const el=document.getElementById('wlc');if(!el)return;const sl=el.scrollLeft;
  el.innerHTML=S.watchlist.map(s=>{const q=Q[s]||{};return`<button class="wc ${s===S.sel?'on':''}" data-s="${s}"><b>${s}</b><span class="${cls(q.dp)}">${q.dp!=null?pct(q.dp):px(q.last)}</span></button>`}).join('')+`<button class="wc ed" id="wcEd">${IC.lib.replace('<svg','<svg width="14" height="14"')} Edit list</button>`;
  el.scrollLeft=sl;
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{if(b.dataset.s!==S.sel){selectSym(b.dataset.s);V.operar(document.getElementById('view'));const n=document.querySelector('#wlc .wc.on');n&&n.scrollIntoView({inline:'center',block:'nearest'})}});
  document.getElementById('wcEd').onclick=()=>sheet('wl');
  const tb=document.getElementById('tbar');if(tb){const s=S.sel,pos=S.positions[s],l=lastPx(s);
    tb.innerHTML=`<div class="tbi"><b>${s}</b><span>${pos?`<span class="${pos.qty>0?'up':'down'}">${pos.qty>0?'Long':'Short'} ${Math.abs(pos.qty)}</span> · <span class="${cls((l-pos.avg)*pos.qty)}">${s$((l-pos.avg)*pos.qty)}</span>`:l!=null?$(l):'—'}</span></div><button class="btn sell" data-tb="sell">Sell</button><button class="btn buy" data-tb="buy">Buy</button>`;
    tb.querySelectorAll('[data-tb]').forEach(b=>b.onclick=()=>openTicket(b.dataset.tb))}}
function renderWL(){renderWLC();const el=document.getElementById('wl');if(!el)return;
  el.innerHTML=S.watchlist.map(s=>{const q=Q[s]||{};const pos=S.positions[s];
    return`<div class="wl-row ${s===S.sel?'on':''} ${uiSyms.has(s)&&q.dir?(q.dir>0?'flash-up':'flash-down'):''}" data-s="${s}">
      <div style="display:flex;gap:0;align-items:flex-start">${logo(s,24)}<div><b>${s}</b>${pos?` <span class="pill ${pos.qty>0?'up':'down'}" style="padding:0 6px;font-size:10px">${pos.qty>0?'+':''}${pos.qty}</span>`:''}<div class="sub">${q.invalid?'symbol not found':q.ts?(q.src==='manual'?'manual':tNY(q.ts)+' ET'):'—'}</div></div></div>
      <div><div class="px">${px(q.last)}</div><div class="sub ${cls(q.dp)}" style="text-align:right">${pct(q.dp)}</div></div>
      <button class="x dots" data-m="${s}" title="Edit: replace, move, alert, remove">⋯</button></div>`}).join('')||'<div class="empty"><b>Your list is empty</b>Type a company name below to add it.</div>';
  el.querySelectorAll('.wl-row').forEach(r=>{r.draggable=true;
    r.onclick=e=>{const m=e.target.closest('[data-m]');if(m){e.stopPropagation();const b=m.getBoundingClientRect();wlMenu(m.dataset.m,b.right,b.bottom);return}if(r.dataset.s!==S.sel){selectSym(r.dataset.s);V.operar(document.getElementById('view'))}sheet()};
    r.oncontextmenu=e=>{e.preventDefault();wlMenu(r.dataset.s,e.clientX,e.clientY)};
    r.ondragstart=e=>{wlDrag=r.dataset.s;r.classList.add('drag');e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',wlDrag)}catch(x){}};
    r.ondragend=()=>{wlDrag=null;renderWL()};
    r.ondragover=e=>{if(!wlDrag)return;e.preventDefault();el.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));r.classList.add('over')};
    r.ondrop=e=>{e.preventDefault();if(!wlDrag||wlDrag===r.dataset.s)return;const w=S.watchlist.filter(x=>x!==wlDrag);w.splice(w.indexOf(r.dataset.s),0,wlDrag);S.watchlist=w;wlDrag=null;save();renderWL()}})}
let wlDrag=null;
function wlMenu(s,x,y){document.getElementById('ctxm')?.remove();const i=S.watchlist.indexOf(s),n=S.watchlist.length;const m=document.createElement('div');m.className='ctxm';m.id='ctxm';
  const items=[['open','Open chart'],['rep','Replace with another stock…'],['hr'],['top','Move to top',i>0],['up','Move up',i>0],['down','Move down',i<n-1],['bot','Move to bottom',i<n-1],['hr'],['alert','Create price alert…'],['logo',LOGO_OFF.has(s)?'Show the logo again':'Wrong logo? Use initials'],['hr'],['del','Remove from watchlist']];
  m.innerHTML=`<div class="h">${s}</div>`+items.map(([k,l,on])=>k==='hr'?'<hr>':on===false?'':`<button data-k="${k}" class="${k==='del'?'dn':''}">${l}</button>`).join('');
  document.body.appendChild(m);const r=m.getBoundingClientRect();m.style.left=Math.max(6,Math.min(x,innerWidth-r.width-6))+'px';m.style.top=Math.max(6,Math.min(y,innerHeight-r.height-6))+'px';
  const close=()=>{m.remove();document.removeEventListener('mousedown',out,true)};const out=e=>{if(!m.contains(e.target))close()};setTimeout(()=>document.addEventListener('mousedown',out,true),0);
  m.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{close();const w=S.watchlist.filter(z=>z!==s);
    switch(b.dataset.k){case'open':selectSym(s);if(route()==='operar')V.operar(document.getElementById('view'));else location.hash='operar';return;
      case'rep':return libPicker('',x2=>{if(x2===s)return;const w2=S.watchlist.slice();const j=w2.indexOf(s);if(w2.includes(x2))w2.splice(j,1);else w2[j]=x2;S.watchlist=w2;if(S.sel===s)selectSym(x2);save();syncSubs();fetchQuote(x2);renderWL();if(route()==='operar')V.operar(document.getElementById('view'));toast(`${s} replaced by ${x2}`)},'Replace '+s);
      case'top':w.unshift(s);break;case'bot':w.push(s);break;case'up':w.splice(Math.max(0,i-1),0,s);break;case'down':w.splice(Math.min(n-1,i+1),0,s);break;
      case'alert':return addAlert(s);
      case'logo':return logoToggle(s);
      case'del':S.watchlist=w;save();syncSubs();renderWL();toast(s+' removed','',null);return}
    S.watchlist=w;save();renderWL()})}
function renderQHead(){const el=document.getElementById('qh');if(!el)return;const s=S.sel,q=Q[s]||{};const pos=S.positions[s];const l=q.last??pos?.avg;
  el.innerHTML=`<div><div class="sym">${logo(s,30)}${s}</div><div class="muted" style="font-size:11px">${srcLabel(s)}</div></div>
   <div><div class="last ${cls(q.d)}">${q.last!=null?$(q.last):'—'}</div><div class="${cls(q.d)}" style="font-weight:600;font-size:12px">${q.d!=null?s$(q.d)+' ('+pct(q.dp)+')':'change —'}</div></div>
   <div class="stat">Open<b>${px(q.o)}</b></div><div class="stat">High<b>${px(q.h)}</b></div><div class="stat">Low<b>${px(q.l)}</b></div><div class="stat">Prev. close<b>${px(q.pc)}</b></div>
   ${pos?`<div class="stat">Position<b class="${pos.qty>0?'up':'down'}">${pos.qty>0?'Long':'Short'} ${Math.abs(pos.qty)} @ ${px(pos.avg)}</b></div><div class="stat">Open P&L<b class="${cls((l-pos.avg)*pos.qty)}">${s$((l-pos.avg)*pos.qty)}</b></div>`:''}
   ${(()=>{const e=NEWS[s]?.earn?.next;if(!e)return'';const dd=Math.round((Date.parse(e.date)-Date.parse(todayNY()))/864e5);return dd>=0?`<div class="stat">Earnings<b class="${dd<=7?'warnc':''}">${dd===0?'Today':dd===1?'Tomorrow':'in '+dd+' d'}</b></div>`:''})()}
   <div style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" id="manualBtn">Manual price</button><button class="btn sm" id="alertBtn">+ Alert</button></div>`;
  document.getElementById('manualBtn').onclick=()=>manualPrice(s);document.getElementById('alertBtn').onclick=()=>addAlert(s)}
