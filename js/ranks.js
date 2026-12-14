'use strict';
/* ---------- ranked tiers (Rank Points from the last 8 finished League weeks; see migration-8) ---------- */
const RANKS=[['Bronze',0,'#d08a4e',['#f0b27a','#8a4b1f']],['Silver',100,'#c3cad6',['#f8fafc','#7c8798']],['Gold',250,'#f5c542',['#fff1a8','#c58b0c']],['Platinum',450,'#3fd0c9',['#b9fff6','#1aa39a']],['Diamond',650,'#7aa7ff',['#dbeafe','#4f7cff']],['Master',850,'#c26bff',['#f0c4ff','#7c2fd0']],['Zenith',1050,'#2fd18f',['#2fd18f','#5aa6ff']]];
const RANK_FR=Object.fromEntries(RANKS.map((r,i)=>['rk'+i,r[3]]));
AV.frame.push(...RANKS.map((r,i)=>'rk'+i));AVL.frame.push(...RANKS.map(r=>r[0]+' rank'));
RAR.rank=['Rank reward',0,'#f59e0b'];
const RITEMS=RANKS.map((r,i)=>({id:'frame:'+(7+i),slot:'frame',idx:7+i,name:r[0]+' rank frame',rarity:'rank',price:0,cat:'Frames',rank:i}));
const isRankItem=(k,v)=>k==='frame'&&v>=7&&v<=13;
function rankGem(t,r=9){const R=RANKS[t],id='zrk'+t,k=r/10;
  let g=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${R[3][0]}"/><stop offset="1" stop-color="${R[3][1]}"/></linearGradient></defs><path d="M0 ${-r}L${r*.87} ${-r*.5}L${r*.87} ${r*.5}L0 ${r}L${-r*.87} ${r*.5}L${-r*.87} ${-r*.5}Z" fill="url(#${id})" stroke="#0b0f14" stroke-width="${r*.13}" stroke-linejoin="round"/>`;
  const W='#fff',sw=1.7*k;
  if(t<=2)g+=Array.from({length:t+1},(_,i)=>{const y=(t===0?2:t===1?(i?4.5:-.5):(i-1)*4.5+2)*k;return`<path d="M${-4.5*k} ${y}L0 ${y-3.6*k}L${4.5*k} ${y}" stroke="${W}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>`}).join('');
  if(t===3)g+=`<path d="M0 ${-5*k}L${4*k} 0L0 ${5*k}L${-4*k} 0Z" fill="${W}" opacity=".95"/><path d="M0 ${-5*k}L${4*k} 0H${-4*k}Z" fill="#fff" opacity=".6"/>`;
  if(t===4)g+=`<path d="M${-5*k} ${-2*k}L${-2.5*k} ${-5*k}H${2.5*k}L${5*k} ${-2*k}L0 ${5.5*k}Z" fill="${W}"/><path d="M${-5*k} ${-2*k}H${5*k}M${-1.5*k} ${-2*k}L0 ${5.5*k}L${1.5*k} ${-2*k}" stroke="${R[3][1]}" stroke-width="${.8*k}" fill="none"/>`;
  if(t===5)g+=`<path d="M${-5.5*k} ${3.5*k}L${-6*k} ${-3.5*k}L${-2.5*k} ${-.5*k}L0 ${-5*k}L${2.5*k} ${-.5*k}L${6*k} ${-3.5*k}L${5.5*k} ${3.5*k}Z" fill="${W}"/>`;
  if(t===6)g+=`<path d="M0 ${-6*k}L${1.8*k} ${-1.8*k}L${6*k} 0L${1.8*k} ${1.8*k}L0 ${6*k}L${-1.8*k} ${1.8*k}L${-6*k} 0L${-1.8*k} ${-1.8*k}Z" fill="${W}"/><circle r="${1.6*k}" fill="${R[3][1]}"/>`;
  return g}
function rankOf(rp,q,tier){rp=Math.max(0,+rp||0);if(tier===-1||(+q||0)<2)return{t:-1,name:'Unranked',full:'Unranked',color:'#7b8594',rp,q:+q||0};
  let t=0;while(t<6&&rp>=RANKS[t+1][1])t++;const R=RANKS[t],nx=RANKS[t+1];let div='';
  if(t<5){const span=(nx[1]-R[1])/3,d=Math.min(2,Math.floor((rp-R[1])/span));div=['III','II','I'][d]}
  return{t,name:R[0],div,full:R[0]+(div?' '+div:''),color:R[2],rp,q:+q,next:nx?nx[1]:null,nextName:nx?nx[0]:null,pct:nx?Math.round((rp-R[1])/(nx[1]-R[1])*100):100}}
const rankIcon=(t,sz=16)=>t<0?`<svg width="${sz}" height="${sz}" viewBox="-12 -12 24 24"><path d="M0 -10L8.7 -5L8.7 5L0 10L-8.7 5L-8.7 -5Z" fill="none" stroke="#7b8594" stroke-width="1.8" stroke-dasharray="3 2"/></svg>`:`<svg width="${sz}" height="${sz}" viewBox="-12 -12 24 24">${rankGem(t,10.5)}</svg>`;
const RK={},RK_AT={};let RK_OK=null,MYRANK=null,myRankAt=0;
function fetchRanks(ids){if(!sb||!ME||RK_OK===false)return;const now=Date.now();ids=[...new Set(ids.filter(Boolean))].filter(id=>!RK_AT[id]||now-RK_AT[id]>3e5);if(!ids.length)return;ids.forEach(id=>RK_AT[id]=now);
  sb.rpc('ranks',{p_users:ids}).then(({data,error})=>{if(error){RK_OK=false;return}RK_OK=true;(data||[]).forEach(r=>RK[r.user_id]={...rankOf(r.rp,r.qualified,r.tier),peak:r.peak});clearTimeout(lvT);lvT=setTimeout(()=>{try{render()}catch(e){}},50)})}
const rkBadge=(id,sz=15,label)=>{const r=RK[id];if(!r)return'';return`<span class="rkb" title="${r.full} · ${r.rp} RP${r.t<0?` · placement ${Math.min(r.q,2)}/2 ranked weeks`:''}" style="--rc:${r.color}">${rankIcon(r.t,sz)}${label?`<span>${r.full}</span>`:''}</span>`};
async function myRank(force){if(!sb||!ME||RK_OK===false)return MYRANK;if(!force&&MYRANK&&Date.now()-myRankAt<6e5)return MYRANK;myRankAt=Date.now();
  const {data,error}=await sb.rpc('my_rank');if(error){if(/function|schema cache/i.test(error.message))RK_OK=false;return MYRANK}
  MYRANK=data;RK[ME.id]={...rankOf(data.rp,data.qualified,data.tier),peak:data.peak};RK_AT[ME.id]=Date.now();
  if(data.peak>data.prev_peak&&data.peak>=0){const R=RANKS[data.peak];toast(data.prev_peak<0?`You're ranked: ${R[0]}`:`Rank up: ${R[0]}!`,`New frame unlocked: ${R[0]} rank frame. Wear it in the character editor.`);loadOwned().then(()=>{try{render()}catch(e){}})}
  return MYRANK}
function avatarBuilder(){if(!ME||!PROFILE)return showLogin();let A=avNorm(PROFILE.avatar,ME.id);
  const lk=(k,i)=>owns(k,i)?'':' locked',lt=(k,i)=>owns(k,i)?'':isRankItem(k,i)?` · earn it by reaching ${RANKS[i-7][0]} rank`:isPlusItem(k,i)?' · Zenith+ members':isSpecial(k,i)?` · ${specialOf(k,i).how}`:' · locked, get it in the Shop';
  const rowO=(k,label)=>`<div class="muted" style="font-size:11.5px">${label}</div><div class="avopt">${AVL[k].map((l,i)=>isExcl(k,i)&&!owns(k,i)?'':`<button data-k="${k}" data-v="${i}" class="${A[k]===i?'on':''}${lk(k,i)}" title="${l}${lt(k,i)}">${owns(k,i)?'':'🔒 '}${l}</button>`).join('')}</div>`;
  const swBg=c=>c.startsWith('g:')?`url('data:image/svg+xml;utf8,${encodeURIComponent(avSVG({bg:AV.bg.indexOf(c),skin:0,hair:7,eyes:0,mouth:0},'x').replace(/<circle cx="36"[\s\S]*<\/svg>/,'</svg>'))}') center/cover`:c;
  const rowC=(k,label)=>`<div class="muted" style="font-size:11.5px">${label}</div><div class="avopt">${AV[k].map((c,i)=>isExcl(k,i)&&!owns(k,i)?'':`<button class="sw ${A[k]===i?'on':''}${lk(k,i)}" data-k="${k}" data-v="${i}" style="background:${swBg(c)}" title="${(AVL[k]||[])[i]||label+' '+(i+1)}${lt(k,i)}"></button>`).join('')}</div>`;
  const draw=m=>{m.querySelector('#avp').innerHTML=`${avatarFull(A,ME.id,280)}<div class="avpv-s">${avatar(A,ME.id,44)}<span>In lists and chat</span></div>`;m.querySelector('#avc').innerHTML=rowC('skin','Skin')+rowO('hair','Hair')+rowC('hc','Hair color')+rowO('eyes','Eyes')+rowO('mouth','Mouth')+rowO('fh','Facial hair')+rowO('outfit','Outfit')+rowC('oc','Outfit color')+rowO('acc','Accessory')+rowC('bg','Background')+rowO('frame','Frame')+rowO('fx','Effect');
    const lock=avLocked(A);m.querySelector('#avlk').innerHTML=lock.length&&lock.every(x=>x.how)?`🏆 <b>${lock.map(x=>esc(x.name)).join(', ')}</b>: ${esc(lock.map(x=>x.how).join('; '))}. <a href="#loja/colecao" onclick="closeModal()">See progress</a>`:lock.length&&lock.every(x=>x.rarity==='rank')?`🏅 <b>${lock.map(x=>esc(x.name)).join(', ')}</b>: reach that rank in the League to earn it.`:lock.length?`🔒 Not in your inventory: <b>${lock.map(x=>esc(x.name)).join(', ')}</b>. <a href="#loja" onclick="closeModal()">Open the Shop</a>`:'';m.querySelector('#ok').disabled=!!lock.length;
    m.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{A[b.dataset.k]=+b.dataset.v;draw(m)})};
  modal(`<h2>Create your character</h2><div class="subt">Your friends see it on the leaderboard and on your profile.</div><div class="avb"><div style="text-align:center"><div id="avp"></div><button class="btn sm" id="avr" style="margin-top:10px">🎲 Random</button></div><div id="avc" style="max-height:56vh;overflow:auto;padding-right:4px"></div></div>
   <div id="avlk" class="muted" style="font-size:12px;margin-top:8px"></div><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ok">Save character</button></div>`,m=>{draw(m);
    m.querySelector('#avr').onclick=()=>{A=avDefault(Math.random());A.fh=Math.random()<.25?1+Math.floor(Math.random()*3):0;A.acc=Math.random()<.45?1+Math.floor(Math.random()*5):0;draw(m)};
    m.querySelector('#ok').onclick=async()=>{if(await saveLook(A)){closeModal();render()}}})}
async function saveLook(A){if(avLocked(A).length){toast('Some items are not yours yet','Get them in the Shop first.','down');return false}
  const {data,error}=await sb.from('profiles').update({avatar:A}).eq('id',ME.id).select().maybeSingle();if(error){toast('Could not save',/column/.test(error.message)?'Run the profiles SQL update in Supabase first.':error.message,'down');return false}
  PROFILE=data||{...PROFILE,avatar:A};toast('Character saved');return true}
const avLocked=A=>Object.keys(AV_FREE).filter(k=>!owns(k,A[k])).map(k=>SHOP.concat(XITEMS,RITEMS).find(x=>x.id===k+':'+A[k])||{name:k});
function editProfile(){if(!PROFILE)return;modal(`<h2>Edit profile</h2><div class="fgrid"><label class="f">Username<input name="u" maxlength="20" value="${esc(PROFILE.username)}"></label><label class="f">Favorite stock<input name="f" maxlength="10" value="${esc(PROFILE.fav_symbol||'')}" style="text-transform:uppercase"></label></div>
  <label class="f" style="margin-top:10px">Bio<textarea name="b" maxlength="160" placeholder="Day trader in training…">${esc(PROFILE.bio||'')}</textarea></label>
  <div class="hint" style="margin:12px 0 6px">People in your leagues can see:</div>
  <label class="chkl"><input type="checkbox" name="sw" ${PROFILE.share_watchlist!==false?'checked':''}> My watchlist (and copy it)</label>
  <label class="chkl" style="margin-top:6px"><input type="checkbox" name="st" ${PROFILE.share_trades!==false?'checked':''}> My closed trades (symbol, size, prices, P&L; never notes)</label><div class="acts"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="ok">Save</button></div>`,m=>m.querySelector('#ok').onclick=async()=>{
   const u=val(m,'u').trim(),f=sym(val(m,'f')),b=m.querySelector('[name=b]').value.trim().slice(0,160);if(!/^[A-Za-z0-9_.]{3,20}$/.test(u))return toast('Username: 3 to 20 letters, numbers, _ or .','','down');
   const upd={username:u,fav_symbol:f,bio:b};if('share_trades' in PROFILE){upd.share_watchlist=m.querySelector('[name=sw]').checked;upd.share_trades=m.querySelector('[name=st]').checked}
   const {data,error}=await sb.from('profiles').update(upd).eq('id',ME.id).select().maybeSingle();if(error)return toast('Could not save',error.code==='23505'?'That username is taken.':/column/.test(error.message)?'Run the profiles SQL update in Supabase first.':error.message,'down');PROFILE=data;closeModal();prof=null;render();toast('Profile saved')})}

