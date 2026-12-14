'use strict';
/* ---------- daily shop, Zenith Coins, free boxes, trades (server: migration-9-daily-shop.sql) ---------- */
const COIN={common:200,rare:450,epic:1200,legendary:4000};/* migration-16 prices; a box duplicate gives back DUP coins */
const DUP={common:50,rare:110,epic:300,legendary:1000},BOX_ODDS=[['common',60],['rare',28],['epic',10],['legendary',2]],PITY=50;SHOP.forEach(x=>x.coins=COIN[x.rarity]);
const CAT_IC={All:'✨',Hair:'💇',Face:'🙂',Accessories:'👑',Outfits:'👕',Backgrounds:'🌄',Frames:'🖼️',Effects:'💫'};
const RAR_ORD={creator:0,rank:.5,plus:.7,legendary:1,epic:2,rare:3,common:4};
const SLOT_L={bg:'Background',skin:'Skin',hair:'Hair',hc:'Hair color',eyes:'Eyes',mouth:'Mouth',fh:'Facial hair',acc:'Accessory',outfit:'Outfit',oc:'Outfit color',frame:'Frame',fx:'Effect'};
const HEAD_SLOTS=['hair','hc','eyes','mouth','fh','acc'];
const coinIc=(sz=14)=>`<svg class="zc" width="${sz}" height="${sz}" viewBox="0 0 20 20"><defs><linearGradient id="zcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe58a"/><stop offset="1" stop-color="#d49a12"/></linearGradient></defs><circle cx="10" cy="10" r="9" fill="url(#zcg)" stroke="#8a5d00" stroke-width="1"/><circle cx="10" cy="10" r="6.4" fill="none" stroke="#fff3b8" stroke-width=".8" opacity=".8"/><path d="M6.8 6.6H13.2L6.8 13.4H13.2" stroke="#7a4f00" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const coins=n=>`<span class="coinv">${coinIc()}${(+n||0).toLocaleString('en-US')}</span>`;
let DSHOP=null,WAL=null,SHOP9=null,shopAt=0,TRADES=null,TFRIENDS=null,boxBusy=false,invCat='All';
const ITEM=id=>SHOP.concat(XITEMS,RITEMS).find(x=>x.id===id);
/* the blank mannequin wearing only this item */
function mannequin(x){const a={bg:4,skin:0,hair:7,hc:0,eyes:0,mouth:0,fh:0,acc:0,outfit:1,oc:5,frame:0,fx:0,mq:{[x.slot]:1}};a[x.slot]=x.idx;
  if(x.slot==='hc'){a.hair=0;a.mq.hair=1}if(x.slot==='oc'){a.outfit=0}if(x.slot==='fh')a.hc=1;if(HEAD_SLOTS.includes(x.slot))a.mq.nobg=1;return a}
function itemArt(x,h){if(HEAD_SLOTS.includes(x.slot))return`<span class="ia-bust" style="width:${Math.round(h*.82)}px;height:${Math.round(h*.82)}px">${avSVG(mannequin(x),'mq')}</span>`;
  return avatarFull(mannequin(x),'mq',h,['bg','frame'].includes(x.slot)?1:'clear')}
const isOwnItem=x=>OWNED.has(x.id)||(IS_ADMIN&&!!x.excl)||(!!x.plus&&hasPlus());
/* when the shop changes: every trading day at 9:30 AM New York time (the weekend keeps Friday's) */
function nextShopAt(now=Date.now()){const n=ny(now),[y,m,d]=n.date.split('-').map(Number);const off=Math.round((Date.UTC(y,m-1,d,Math.floor(n.min/60),n.min%60)-now)/9e5)*9e5;
  for(let i=0;i<8;i++){const t=Date.UTC(y,m-1,d+i,9,30)-off,dw=new Date(Date.UTC(y,m-1,d+i)).getUTCDay();if(dw>0&&dw<6&&t>now)return t}return now+864e5}
function shopDayLocal(now=Date.now()){const n=ny(now-570*6e4);let[y,m,d]=n.date.split('-').map(Number);const dw=new Date(Date.UTC(y,m-1,d)).getUTCDay();if(dw===6)d-=1;if(dw===0)d-=2;return new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)}
function hashS(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return h}
function localRotation(day){const pool=SHOP.slice();const f=pool.filter(x=>['epic','legendary'].includes(x.rarity)).sort((a,b)=>hashS('f'+day+a.id)-hashS('f'+day+b.id)).slice(0,2);
  const d=pool.filter(x=>!f.includes(x)).sort((a,b)=>hashS('d'+day+a.id)-hashS('d'+day+b.id)).slice(0,6);return f.map(x=>({id:x.id,section:'featured',price:x.coins})).concat(d.map(x=>({id:x.id,section:'daily',price:x.coins})))}
async function loadShop(force){if(!sb||!ME)return;if(!force&&DSHOP&&Date.now()-shopAt<6e4&&DSHOP.day===shopDayLocal())return;shopAt=Date.now();
  const {data,error}=await sb.rpc('daily_shop');if(error){SHOP9=false;const day=shopDayLocal();DSHOP={day,items:localRotation(day)};WAL=null;return}
  SHOP9=true;DSHOP=data;WAL=data.wallet||null;colSync().catch(()=>{});if(data.prices)SHOP.forEach(x=>{if(data.prices[x.id])x.coins=data.prices[x.id]});
  try{const k='zenithdesk.shopday.'+ME.id,seen=localStorage.getItem(k);if(seen&&seen!==data.day)notify('shop-'+data.day,'🛍️','New items in the shop','Today’s shop is open, refreshed at the market open.','#loja');localStorage.setItem(k,data.day)}catch(e){}}
async function loadTrades(){if(!sb||!ME||SHOP9===false)return;const {data,error}=await sb.rpc('my_trades');if(error)return;TRADES=data||[];
  TRADES.forEach(t=>{if(t.status==='pending'&&!t.mine)notify('trade-'+t.id,'🤝',`${t.username} sent you a trade offer`,'Open Trades in the Shop to answer.','#loja/trocas');
    if(t.status==='accepted'&&t.mine)notify('trade-ok-'+t.id,'✅',`${t.username} accepted your trade`,'The items are in your inventory.','#loja/inv')})}
function shopTick(){if(!ME||!sb)return;loadShop().then(loadTrades).then(()=>{if(route()==='loja')try{render()}catch(e){}}).catch(()=>{})}
const tradesIn=()=>(TRADES||[]).filter(t=>t.status==='pending'&&!t.mine).length;
function tile(x,o={}){const R=RAR[x.rarity],own=isOwnItem(x),wear=o.cur&&o.cur[x.slot]===x.idx;
  return`<button class="tile${o.big?' big':''}${own?' own':''}" data-item="${x.id}" style="--rc:${R[2]}"><span class="t-art">${itemArt(x,o.big?250:170)}</span>
    ${wear?'<span class="t-tag eq">✓ Equipped</span>':own?'<span class="t-tag">Owned</span>':''}
    <span class="t-foot"><span class="t-nm">${esc(x.name)}</span><span class="t-sub"><i style="color:${R[2]}">${R[0]}</i> · ${SLOT_L[x.slot]}</span>${o.price!=null&&!own?`<span class="t-pr">${coins(o.price)}</span>`:''}</span></button>`}
/* tap an item: the item alone on the mannequin, and how it looks on your own character */
function itemModal(id,ctx){const x=ITEM(id);if(!x)return;const cur=avNorm(PROFILE.avatar,ME.id),R=RAR[x.rarity];const onMe={...cur,[x.slot]:x.idx};if(x.slot==='hc'&&cur.hair===7)onMe.hair=0;
  const inShop=(DSHOP?.items||[]).find(i=>i.id===id),price=inShop?.price??x.coins,own=isOwnItem(x),wear=cur[x.slot]===x.idx,have=WAL?+WAL.coins:null;
  const card=['bg','frame'].includes(x.slot)?1:'clear';
  modal(`<div class="imw"></div><div class="im-h"><span class="im-r" style="--rc:${R[2]}">${R[0]}</span><h2>${esc(x.name)}</h2><span class="muted">${SLOT_L[x.slot]}</span></div>
    <div class="im-seg seg"><button data-v="item" class="on">The item</button><button data-v="me">On you</button></div>
    <div class="im-grid" data-show="item"><div class="im-pane im-item" style="--rc:${R[2]}"><div class="im-lbl">The item</div><div class="im-art">${itemArt(x,300)}</div></div>
      <div class="im-pane im-me"><div class="im-lbl">On you</div><div class="im-art">${avatarFull(onMe,ME.id,300,card)}</div><div class="im-floor"></div></div></div>
    <div class="im-foot">${own?`<span class="muted">${x.rank?'Rank reward':x.plus?'Zenith+ perk':x.excl?'Owner exclusive':x.ach?'Achievement reward':x.event?'Event item':'In your inventory'}</span>`:x.how?`<span class="muted">${x.ach?'🏆':'🎉'} ${esc(x.how)}. Never in the shop or a box. <a href="#loja/colecao" onclick="closeModal()">See progress</a></span>`:inShop?`<span>${coins(price)}${have!=null?`<span class="muted" style="font-size:12px;margin-left:8px">You have ${have.toLocaleString('en-US')}</span>`:''}</span>`:'<span class="muted">Not in today’s shop. It may come back on another day, or in a box.</span>'}
      <span class="acts" style="margin:0"><button class="btn" onclick="closeModal()">Close</button>
      ${own?`<button class="btn ${wear?'':'pri'}" id="imw">${wear?'Take it off':'Equip'}</button>`:inShop?`<button class="btn pri" id="imb" ${SHOP9&&have!=null&&have>=price?'':'disabled'}>${SHOP9===false?'Shop opens soon':have!=null&&have<price?`Need ${(price-have).toLocaleString('en-US')} more`:'Buy'}</button>`:''}</span></div>`,m=>{
    m.querySelectorAll('.im-seg button').forEach(b=>b.onclick=()=>{m.querySelectorAll('.im-seg button').forEach(z=>z.classList.toggle('on',z===b));m.querySelector('.im-grid').dataset.show=b.dataset.v});
    const w=m.querySelector('#imw');if(w)w.onclick=async()=>{const A={...cur};A[x.slot]=wear?avDefault(ME.id)[x.slot]:x.idx;if(x.slot==='hc'&&A.hair===7)A.hair=0;if(await saveLook(A)){closeModal();toast(wear?'Taken off':'Equipped',x.name);render()}};
    const b=m.querySelector('#imb');if(b)b.onclick=async()=>{b.disabled=true;b.textContent='Buying…';const {data,error}=await sb.rpc('buy_item',{p_item:x.id});
      if(error){b.disabled=false;b.textContent='Buy';toast('Could not buy',error.message,'down');return}
      OWNED.add(x.id);if(WAL)WAL.coins=data.coins;toast('🛍️ It’s yours',`${x.name} · ${(+data.price).toLocaleString('en-US')} coins`);itemModal(x.id);render()}})}
function boxArt(sz=150,open){return`<svg class="zbox${open?' op':''}" width="${sz}" height="${sz}" viewBox="0 0 120 120"><defs><linearGradient id="zbx1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2fd18f"/><stop offset="1" stop-color="#5aa6ff"/></linearGradient><linearGradient id="zbx2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16202b"/><stop offset="1" stop-color="#0b1118"/></linearGradient></defs>
  <ellipse cx="60" cy="108" rx="40" ry="6" fill="#000" opacity=".35"/><path d="M22 46L60 62L98 46V88L60 106L22 88Z" fill="url(#zbx2)" stroke="url(#zbx1)" stroke-width="2.5" stroke-linejoin="round"/><path d="M60 62V106" stroke="url(#zbx1)" stroke-width="2" opacity=".6"/>
  <path d="M34 86L44 78L50 82L58 72" stroke="#2fd18f" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="M68 92L76 84L82 86L90 76" stroke="#5aa6ff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>
  <g class="zlid"><path d="M18 40L60 24L102 40L60 56Z" fill="#1c2836" stroke="url(#zbx1)" stroke-width="2.5" stroke-linejoin="round"/><path d="M39 32L81 48" stroke="#f5c542" stroke-width="5" opacity=".9"/><path d="M81 32L39 48" stroke="#f5c542" stroke-width="5" opacity=".9"/><circle cx="60" cy="40" r="5" fill="#f5c542" stroke="#8a5d00" stroke-width="1"/></g></svg>`}
function invTiles(cur){const mine=XITEMS.concat(RITEMS,SHOP).filter(isOwnItem);const cats=['All',...new Set(mine.map(x=>x.cat))];const list=mine.filter(x=>invCat==='All'||x.cat===invCat).sort((a,b)=>RAR_ORD[a.rarity]-RAR_ORD[b.rarity]||a.name.localeCompare(b.name));
  return`<div class="cattabs">${cats.map(c=>`<button data-icat="${c}" class="${invCat===c?'on':''}"><span>${CAT_IC[c]||''}</span>${c}<em>${mine.filter(x=>c==='All'||x.cat===c).length}</em></button>`).join('')}</div>
    ${list.length?`<div class="tiles">${list.map(x=>tile(x,{cur})).join('')}</div>`:'<div class="card muted">Nothing here yet. Buy items in the daily shop, open boxes or trade with friends.</div>'}`}
function viewShop(v){if(!sb)return v.innerHTML='<div class="page"><h1>Shop</h1><div class="card">Sign-in is not configured.</div></div>';if(!ME||!PROFILE){v.innerHTML='<div class="page"><h1>Shop & inventory</h1><div class="card"><p class="ink2">Sign in to dress up your character.</p><button class="btn pri" onclick="showLogin()">Sign in</button></div></div>';return}
  const tab=({inv:'inv',caixas:'box',trocas:'trade',colecao:'col'})[location.hash.split('/')[1]]||'shop';
  if(!DSHOP||DSHOP.day!==shopDayLocal()){loadShop(true).then(loadTrades).then(()=>{if(route()==='loja')viewShop(v)});if(!DSHOP){v.innerHTML='<div class="page"><div class="muted">Opening the shop…</div></div>';return}}
  const cur=avNorm(PROFILE.avatar,ME.id),nIn=tradesIn(),nb=WAL?+WAL.boxes:0;
  const items=(DSHOP.items||[]).map(i=>({x:ITEM(i.id),i})).filter(o=>o.x),feat=items.filter(o=>o.i.section==='featured'),daily=items.filter(o=>o.i.section!=='featured');
  const left=nextShopAt()-Date.now(),lh=Math.floor(left/36e5),lm=Math.floor(left%36e5/6e4);
  const tabs=`<div class="seg shtabs"><a href="#loja" class="${tab==='shop'?'on':''}">🛍️ Daily shop</a><a href="#loja/caixas" class="${tab==='box'?'on':''}">🎁 Boxes${nb?` <b class="nb">${nb}</b>`:''}</a><a href="#loja/inv" class="${tab==='inv'?'on':''}">🎒 Inventory</a><a href="#loja/colecao" class="${tab==='col'?'on':''}">🏆 Collection</a><a href="#loja/trocas" class="${tab==='trade'?'on':''}">🤝 Trades${nIn?` <b class="nb">${nIn}</b>`:''}</a></div>`;
  const head=`<div class="row sh-head"><div><h1>${{shop:'Daily shop',box:'Boxes',inv:'Inventory',trade:'Trades',col:'Collection'}[tab]}</h1>
      <div class="muted">${tab==='shop'?`New items every trading day at the market open, 9:30 AM New York · next in <b class="ink2" id="shcd">${lh}h ${String(lm).padStart(2,'0')}m</b>`:tab==='box'?'Free boxes you earn by playing. Never sold.':tab==='inv'?'Tap an item to see it on you and equip it.':tab==='col'?'Every item in Zenith Desk, and how to get the ones only achievements and events give.':'Swap items with people in your leagues.'}</div></div>
      <div class="sh-wal">${WAL?`<span class="walc" title="Zenith Coins: 1 for every XP point you earn. They can't be bought.">${coins(WAL.coins)}</span>`:''}<button class="btn sm" onclick="avatarBuilder()">🎨 Character editor</button></div></div>${tabs}
    ${SHOP9===false?'<div class="card" style="margin-top:12px;border-color:#f59e0b55"><b>One step left:</b> run <code>migration-9-daily-shop.sql</code> in the Supabase SQL Editor to turn on coins, boxes and trades. Until then this is a preview.</div>':''}`;
  let body='';
  if(tab==='shop')body=`<div class="sh-sec"><div class="sh-st">⭐ Featured</div><div class="tiles feat">${feat.map(o=>tile(o.x,{big:1,price:o.i.price,cur})).join('')}</div></div>
    <div class="sh-sec"><div class="sh-st">☀️ Today</div><div class="tiles">${daily.map(o=>tile(o.x,{price:o.i.price,cur})).join('')}</div></div>
    <div class="muted sh-note">${coinIc(13)} You earn 1 Zenith Coin for every XP point: trades, green days, challenges, ranks. Basic looks stay free in the character editor.</div>`;
  if(tab==='box'){const L=WAL?levelOf(WAL.xp):null;
    body=`<div class="boxwrap card"><div class="box-stage" id="bxs">${boxArt(170)}<div class="box-n">${nb?`${nb} box${nb>1?'es':''} to open`:'No boxes right now'}</div></div>
      <div class="box-side"><button class="btn pri big" id="bxo" ${nb&&SHOP9?'':'disabled'}>${nb?'Open a box':'Earn a box first'}</button>
        <div class="box-how"><b>How you earn boxes</b><div>🆙 1 every time you reach a new level${L?` <span class="muted">· level ${L.lv}, ${(L.to-L.xp).toLocaleString('en-US')} XP to the next</span>`:''}</div><div>🟢 1 for every League week you finish in profit</div></div>
        <div class="box-how"><b>What’s inside</b><div>One item from the shop collection. ${BOX_ODDS.map(([r,p])=>`<span style="color:${RAR[r][2]}">${RAR[r][0]} ${p}%</span>`).join(' · ')}.</div>
          <div>A repeat gives coins back: ${BOX_ODDS.map(([r])=>`${RAR[r][0].toLowerCase()} ${DUP[r]}`).join(', ')}.</div>
          <div>🌟 A legendary at least once every ${PITY} boxes${COL&&COL.pity!=null?` <span class="muted" id="bxpity">· yours in ${COL.pity} at most</span>`:''}.</div>
          <div class="muted" style="font-size:11.5px;margin-top:4px">Boxes are free and can’t be bought. Achievement and event items never come from boxes.</div></div></div></div>`}
  if(tab==='inv')body=invTiles(cur);
  if(tab==='col'){if(COL===null&&SHOP9){colSync(true).then(()=>{if(route()==='loja')viewShop(v)})}body=colView(cur)}
  if(tab==='trade'){const T=TRADES||[],pin=T.filter(t=>t.status==='pending'&&!t.mine),pout=T.filter(t=>t.status==='pending'&&t.mine),done=T.filter(t=>t.status!=='pending').slice(0,10);
    const chips=ids=>ids.length?ids.map(id=>{const x=ITEM(id);return x?`<span class="tchip" data-item="${x.id}" style="--rc:${RAR[x.rarity][2]}">${itemArt(x,54)}<span>${esc(x.name)}</span></span>`:''}).join(''):'<span class="muted">nothing</span>';
    const row=t=>`<div class="card trow"><div class="trow-h"><a href="#perfil/${t.other}">${avatar(t.avatar,t.other,30)}</a><b>${esc(t.username)}</b><span class="muted">${t.mine?'your offer':'offers you a trade'} · ${dtBR(t.at)}</span>${t.status!=='pending'?`<span class="tst ${t.status}">${t.status}</span>`:''}</div>
      ${t.note?`<div class="ink2" style="font-size:12px;margin:4px 0">“${esc(t.note)}”</div>`:''}
      <div class="tsides"><div><div class="muted tl">${t.mine?'You give':'You get'}</div>${chips(t.give)}</div><div class="tarr">⇄</div><div><div class="muted tl">${t.mine?'You get':'You give'}</div>${chips(t.want)}</div></div>
      ${t.status==='pending'?`<div class="acts" style="margin-top:8px">${t.mine?`<button class="btn sm" data-tc="${t.id}">Cancel offer</button>`:`<button class="btn sm" data-tn="${t.id}">Decline</button><button class="btn sm pri" data-ty="${t.id}">Accept</button>`}</div>`:''}</div>`;
    body=`<div class="row" style="justify-content:space-between;margin:12px 0 6px"><div class="muted" style="font-size:12px">Bought, box and challenge items can be traded. Owner and rank items can’t. Coins never change hands.</div><button class="btn pri sm" id="tnew" ${SHOP9?'':'disabled'}>＋ New trade</button></div>
      ${pin.length?`<h3 class="sh-st">Waiting for you</h3>${pin.map(row).join('')}`:''}${pout.length?`<h3 class="sh-st">Your open offers</h3>${pout.map(row).join('')}`:''}
      ${!pin.length&&!pout.length?'<div class="card muted">No open offers. Start one with a friend from your leagues.</div>':''}${done.length?`<h3 class="sh-st">History</h3>${done.map(row).join('')}`:''}`}
  v.innerHTML=`<div class="page shp">${head}<div style="margin-top:14px">${body}</div></div>`;
  v.querySelectorAll('[data-item]').forEach(el=>el.onclick=()=>itemModal(el.dataset.item));
  v.querySelectorAll('[data-icat]').forEach(b=>b.onclick=()=>{invCat=b.dataset.icat;viewShop(v)});
  const bo=v.querySelector('#bxo');if(bo)bo.onclick=()=>openBox(v);
  const tn=v.querySelector('#tnew');if(tn)tn.onclick=()=>tradeNew();
  const act=async(fn,args,msg)=>{const {data,error}=await sb.rpc(fn,args);if(error){toast('Trade',error.message,'down');return}
    if(data&&data.status==='failed')toast('Trade could not finish','Someone no longer has one of the items, or already owns it.','down');else if(msg)toast(msg);await loadOwned();await loadTrades();viewShop(v)};
  v.querySelectorAll('[data-ty]').forEach(b=>b.onclick=()=>act('trade_respond',{p_id:+b.dataset.ty,p_accept:true},'🤝 Trade done'));
  v.querySelectorAll('[data-tn]').forEach(b=>b.onclick=()=>act('trade_respond',{p_id:+b.dataset.tn,p_accept:false},'Offer declined'));
  v.querySelectorAll('[data-tc]').forEach(b=>b.onclick=()=>act('trade_cancel',{p_id:+b.dataset.tc},'Offer cancelled'));
  clearInterval(viewShop.cd);if(tab==='shop')viewShop.cd=setInterval(()=>{const e=document.getElementById('shcd');if(!e)return clearInterval(viewShop.cd);const l=nextShopAt()-Date.now();if(l<=1000||shopDayLocal()!==DSHOP.day){clearInterval(viewShop.cd);DSHOP=null;viewShop(v);return}
    e.textContent=`${Math.floor(l/36e5)}h ${String(Math.floor(l%36e5/6e4)).padStart(2,'0')}m`},2e4)}
async function openBox(v){if(boxBusy)return;boxBusy=true;const st=v.querySelector('#bxs'),bo=v.querySelector('#bxo');bo.disabled=true;st.classList.add('shake');
  const [res]=await Promise.all([sb.rpc('open_box'),new Promise(r=>setTimeout(r,1100))]);boxBusy=false;st.classList.remove('shake');
  if(res.error){toast('Could not open',res.error.message,'down');bo.disabled=false;return}
  const d=res.data;if(WAL)WAL.boxes=d.boxes;if(d.coins&&WAL)WAL.coins=+WAL.coins+d.coins;const x=d.item&&ITEM(d.item);if(x)OWNED.add(x.id);if(COL&&d.pity!=null){COL.pity=d.pity;const pe=document.getElementById('bxpity');if(pe)pe.textContent=`· yours in ${d.pity} at most`}
  const R=x?RAR[x.rarity]:RAR.legendary;st.classList.add('reveal');st.style.setProperty('--rc',R[2]);
  st.innerHTML=`<div class="box-burst"></div>${x?`<div class="box-got">${tile(x)}</div><div class="box-n"><b style="color:${R[2]}">${R[0]}!</b> ${esc(x.name)}${d.dup?`<div class="box-dup">Duplicate: you already had it. ${coins(d.coins)} back</div>`:''}</div>`:`<div class="box-got">${coinIc(80)}</div><div class="box-n"><b>+300 coins</b>: you already own every item</div>`}`;
  st.querySelectorAll('[data-item]').forEach(el=>el.onclick=()=>itemModal(el.dataset.item));
  bo.disabled=!d.boxes;bo.textContent=d.boxes?`Open another (${d.boxes})`:'No more boxes';bo.onclick=()=>viewShop(v);if(d.boxes)bo.onclick=()=>{viewShop(v);setTimeout(()=>openBox(document.getElementById('view')),50)};
  document.querySelectorAll('.shtabs .nb').forEach(e=>{if(e.parentElement.getAttribute('href')==='#loja/caixas')e.textContent=d.boxes||''})}
async function tradeNew(to){if(!TFRIENDS){const {data,error}=await sb.rpc('trade_friends');if(error)return toast('Trades',error.message,'down');TFRIENDS=data||[];setTimeout(()=>TFRIENDS=null,6e4)}
  if(!to){if(!TFRIENDS.length)return modal(`<h2>New trade</h2><p class="ink2">You can trade with people in your leagues. Invite a friend to a league first.</p><div class="acts"><button class="btn" onclick="closeModal()">Close</button><a class="btn pri" href="#liga" onclick="closeModal()">Open League</a></div>`);
    return modal(`<h2>Trade with…</h2><div class="subt">People who share a league with you.</div><div class="tfr">${TFRIENDS.map(f=>`<button data-f="${f.id}">${avatarFull(f.avatar,f.id,90,'clear')}<b>${esc(f.username)}</b></button>`).join('')}</div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button></div>`,m=>m.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>tradeNew(b.dataset.f)))}
  const F=TFRIENDS.find(f=>f.id===to);const [a,b]=await Promise.all([sb.rpc('trade_items',{p_user:ME.id}),sb.rpc('trade_items',{p_user:to})]);if(a.error||b.error)return toast('Trades',(a.error||b.error).message,'down');
  const mine=(a.data||[]).map(r=>ITEM(r.item_id)).filter(Boolean),theirs=(b.data||[]).map(r=>ITEM(r.item_id)).filter(Boolean);const give=new Set(),want=new Set();
  const pick=(list,set,dis)=>list.length?`<div class="tpick">${list.map(x=>`<button data-p="${x.id}" class="${set.has(x.id)?'on':''}" ${dis(x)?'disabled title="Already owned on the other side"':''} style="--rc:${RAR[x.rarity][2]}">${itemArt(x,64)}<span>${esc(x.name)}</span></button>`).join('')}</div>`:'<div class="muted" style="font-size:12px;padding:8px 0">No tradable items.</div>';
  const theirIds=new Set(theirs.map(x=>x.id));
  const draw=m=>{m.querySelector('#tg').innerHTML=pick(mine,give,x=>theirIds.has(x.id));m.querySelector('#tw').innerHTML=pick(theirs,want,x=>OWNED.has(x.id));
    m.querySelector('#tok').disabled=!(give.size+want.size);m.querySelector('#tok').textContent=!give.size&&want.size?'Ask for it':give.size&&!want.size?'Send as a gift':'Send offer';
    [['#tg',give],['#tw',want]].forEach(([s,set])=>m.querySelectorAll(s+' [data-p]').forEach(b=>b.onclick=()=>{const id=b.dataset.p;if(set.has(id))set.delete(id);else if(set.size<4)set.add(id);else toast('Up to 4 items on each side');draw(m)}))};
  modal(`<h2>Trade with ${esc(F?.username||'friend')}</h2><div class="subt">Pick up to 4 items on each side. They choose to accept or decline.</div>
    <div class="tgrid"><div><div class="tl muted">You give</div><div id="tg"></div></div><div><div class="tl muted">You get</div><div id="tw"></div></div></div>
    <input id="tnote" maxlength="120" placeholder="Add a note (optional)" style="margin-top:10px"><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="tok" disabled>Send offer</button></div>`,m=>{draw(m);
    m.querySelector('#tok').onclick=async()=>{const {error}=await sb.rpc('trade_offer',{p_to:to,p_give:[...give],p_want:[...want],p_note:m.querySelector('#tnote').value});if(error)return toast('Could not send',error.message,'down');
      closeModal();toast('🤝 Offer sent',`${F?.username||'Your friend'} will see it in Trades.`);await loadTrades();location.hash='#loja/trocas';render()}})}

/* Collection: how much of each rarity you own, achievement and event items with progress, then every item */
function colView(cur){const all=SHOP.concat(SPECIAL),own=x=>isOwnItem(x),C=COL||{};
  const bar=(n,t,c)=>`<span class="cbar"><i style="width:${Math.min(100,Math.round(n/Math.max(1,t)*100))}%;background:${c}"></i></span>`;
  const sum=['common','rare','epic','legendary'].map(r=>{const L=SHOP.filter(x=>x.rarity===r),n=L.filter(own).length;return`<div class="csum" style="--rc:${RAR[r][2]}"><b>${n}<span class="muted">/${L.length}</span></b><span>${RAR[r][0]}</span>${bar(n,L.length,RAR[r][2])}</div>`}).join('');
  const achRow=a=>{const x=ITEM(a.item);if(!x)return'';return`<div class="card crow${a.owned?' done':''}"><span class="crow-art" data-item="${x.id}">${itemArt(x,64)}</span><div><b>${esc(x.name)}</b> <span class="muted" style="font-size:11.5px">${RAR[x.rarity][0]}</span>
    <div class="muted" style="font-size:12px">${esc(x.how)}</div>${a.owned?'<div class="cok">✓ Unlocked</div>':`<div class="row" style="gap:8px;align-items:center">${bar(a.progress,a.target,RAR[x.rarity][2])}<span class="muted" style="font-size:11.5px">${a.progress}/${a.target}</span></div>`}</div></div>`};
  const fmt=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric'});
  const evRow=e=>`<div class="card cev"><div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><b>🎉 ${esc(e.name)}</b><span class="muted" style="font-size:12px">${fmt(e.starts)} to ${fmt(e.ends)} · ${e.live?'on now':e.soon?'coming soon':'ended'}</span></div>
    <div class="muted" style="font-size:12px;margin:4px 0 8px">Take your daily box on different days during the event. You have <b class="ink2">${e.days}</b> day${e.days===1?'':'s'}.</div>
    <div class="cev-items">${(e.items||[]).map(i=>{const x=ITEM(i.item);return x?`<div class="cev-i${i.owned?' done':''}" data-item="${x.id}">${itemArt(x,70)}<b>${esc(x.name)}</b><span class="muted">${i.owned?'✓ Yours':`${i.days} day${i.days>1?'s':''}`}</span></div>`:''}).join('')}</div></div>`;
  const evs=(C.events||[]);
  return`${COL===false?'<div class="card" style="border-color:#f59e0b55;margin-bottom:12px"><b>One step left:</b> run <code>migration-16-more-cosmetics.sql</code> in the Supabase SQL Editor to turn on achievements, events and the new box rules.</div>':''}
    <div class="csums">${sum}</div>
    <h3 class="sh-st">🏆 Achievements</h3><div class="crows">${(C.achievements||SPECIAL.filter(x=>x.ach).map(x=>({item:x.id,progress:0,target:ACH[x.ach][1],owned:own(x)}))).map(achRow).join('')}</div>
    <h3 class="sh-st">🎉 Events</h3>${evs.length?evs.map(evRow).join(''):'<div class="card muted">No event right now. Event items only come back if the event comes back.</div>'}
    <h3 class="sh-st">All items <span class="muted" style="font-size:12px;font-weight:500">${all.filter(own).length} of ${all.length}</span></h3>
    <div class="tiles cgrid">${all.slice().sort((a,b)=>RAR_ORD[a.rarity]-RAR_ORD[b.rarity]||a.cat.localeCompare(b.cat)||a.name.localeCompare(b.name)).map(x=>`<span class="${own(x)?'':'cl'}">${tile(x,{cur})}</span>`).join('')}</div>`}
