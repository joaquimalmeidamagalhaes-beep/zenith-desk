'use strict';
/* ---------- avatars (original SVG character builder) ---------- */
const AV={bg:['#1e3a5f','#2d4a3e','#4a2d4f','#5a3a1e','#1f2937','#0f4c5c','#5b2333','#334155','g:sunset','g:ocean','g:aurora','g:bull','g:bear','g:galaxy','g:gold','g:zenith'],
  skin:['#f6d7c3','#eec1a0','#d9a07a','#b97a52','#8d5a3b','#5e3b26','#8fd6a8','#b8c0cc','#b9a3f5'],
  hair:['short','buzz','long','curly','bun','mohawk','afro','none','spiky','ponytail','waves','flame'],hc:['#1b1b1b','#4a2e1f','#8a5a2b','#d9b26f','#b23a2a','#8f8f99','#3b6fd8','#d46aa8','#22d3ee','#a3e635','#f5c542','#f1f5f9'],
  eyes:['dots','happy','wide','wink','sleepy','star','laser','money'],mouth:['smile','grin','flat','open','smirk','tongue','gold'],fh:['none','beard','mustache','stubble','goatee','full'],
  acc:['none','glasses','sunglasses','cap','headphones','earring','beanie','bandana','monocle','vr','tophat','halo','crown'],outfit:['hoodie','tee','suit','jacket','tank','vest','tux','jersey','zenith'],oc:['#3b82f6','#10b981','#f43f5e','#f59e0b','#8b5cf6','#111827','#e5e7eb','#0ea5e9','#14b8a6','#ec4899','#84cc16','#d4af37'],
  frame:['none','silver','gold','neon','diamond','fire','creator'],fx:['none','glow','chart','sparkle','money','aura']};
const AV_FREE={bg:8,skin:6,hair:8,hc:8,eyes:5,mouth:5,fh:4,acc:6,outfit:4,oc:8,frame:1,fx:1};
const AVL={hair:['Short','Buzz','Long','Curly','Bun','Mohawk','Afro','Bald','Spiky','Ponytail','Waves','Flame'],eyes:['Dots','Happy','Wide','Wink','Sleepy','Star eyes','Laser eyes','Money eyes'],mouth:['Smile','Grin','Neutral','Wow','Smirk','Tongue out','Gold grill'],fh:['None','Beard','Mustache','Stubble','Goatee','Full beard'],acc:['None','Glasses','Shades','Cap','Headphones','Earring','Beanie','Bandana','Monocle','VR visor','Top hat','Halo','Crown'],outfit:['Hoodie','T-shirt','Suit','Jacket','Tank top','Trader vest','Tuxedo','Jersey','Zenith founder jacket'],frame:['None','Silver','Gold','Neon','Diamond','Fire','Owner'],fx:['None','Glow','Green chart','Sparkles','Money rain','Zenith aura'],
  bg:['Navy','Forest','Plum','Bronze','Slate','Teal','Wine','Steel','Sunset','Ocean','Aurora','Bull market','Bear market','Galaxy','Gold vault','Zenith'],skin:['Light','Fair','Tan','Brown','Deep','Dark','Alien','Robot','Galactic'],hc:['Black','Brown','Chestnut','Blonde','Red','Gray','Blue','Pink','Cyan','Lime','Gold','Platinum'],oc:['Blue','Green','Red','Amber','Purple','Black','White','Sky','Teal','Hot pink','Lime','Gold']};
/* shop catalog: every option past AV_FREE is a paid item, id "slot:index" (same ids as the shop_items table) */
const RAR={common:['Common',99,'#9aa4b2'],rare:['Rare',199,'#3b82f6'],epic:['Epic',299,'#a855f7'],legendary:['Legendary',499,'#f59e0b']};
const SHOP_RAR={'bg:8':'rare','bg:9':'rare','bg:10':'epic','bg:11':'epic','bg:12':'epic','bg:13':'legendary','bg:14':'legendary','skin:6':'epic','skin:7':'epic','skin:8':'epic',
  'hair:8':'common','hair:9':'common','hair:10':'common','hair:11':'legendary','hc:8':'common','hc:9':'common','hc:10':'rare','hc:11':'common',
  'eyes:5':'rare','eyes:6':'epic','eyes:7':'epic','mouth:5':'common','mouth:6':'epic','fh:4':'common','fh:5':'rare',
  'acc:6':'common','acc:7':'common','acc:8':'rare','acc:9':'epic','acc:10':'epic','acc:11':'legendary','acc:12':'legendary',
  'outfit:4':'common','outfit:5':'rare','outfit:6':'epic','outfit:7':'rare','oc:8':'common','oc:9':'common','oc:10':'common','oc:11':'rare',
  'frame:1':'common','frame:2':'rare','frame:3':'rare','frame:4':'legendary','frame:5':'epic','fx:1':'rare','fx:2':'rare','fx:3':'epic','fx:4':'legendary'};
const SHOP_CAT={hair:'Hair',hc:'Hair',eyes:'Face',mouth:'Face',fh:'Face',skin:'Face',acc:'Accessories',outfit:'Outfits',oc:'Outfits',bg:'Backgrounds',frame:'Frames',fx:'Effects'};
RAR.creator=['Owner exclusive',0,'#2fd18f'];
const EXCL=['outfit:8','frame:6','fx:5','bg:15'];/* creator-only: never sold, granted by the server */
const XITEMS=EXCL.map(id=>{const[slot,i]=id.split(':');return{id,slot,idx:+i,name:(AVL[slot][+i]||id)+({frame:' frame',bg:' background'}[slot]||''),rarity:'creator',price:0,cat:SHOP_CAT[slot],excl:true}});
const SHOP=Object.entries(SHOP_RAR).map(([id,r])=>{const[slot,i]=id.split(':');const idx=+i;return{id,slot,idx,name:(AVL[slot][idx]||id)+({hc:' hair',oc:' outfit',bg:' background',frame:' frame',skin:' skin'}[slot]||''),rarity:r,price:RAR[r][1],cat:SHOP_CAT[slot]}});
const isPaid=(k,v)=>v>=(AV_FREE[k]??99);
let OWNED=new Set(),IS_ADMIN=false,SHOP_OK=null,CREATORS=new Set();
const isExcl=(k,v)=>EXCL.includes(k+':'+v);
const creatorTag=(id,big)=>(CREATORS.has(id)?`<span class="crt${big?' big':''}" title="Owner of Zenith Desk">✦ OWNER</span>`:'')+plusTag(id,big);
const owns=(k,v)=>!isPaid(k,v)||OWNED.has(k+':'+v)||(IS_ADMIN&&isExcl(k,v))||(isPlusItem(k,v)&&hasPlus());/* the owner gets creator items, earns the rest */
/* levels: XP comes from the server (levels RPC); level curve and titles live here */
const LV={},LV_AT={};let LV_OK=null,lvT=null;
const LV_TITLES=[[40,'Legend','#f59e0b'],[30,'Portfolio Manager','#a855f7'],[20,'Senior Trader','#ec4899'],[15,'Trader','#3b82f6'],[10,'Associate','#14b8a6'],[5,'Analyst','#22c55e'],[1,'Intern','#94a3b8']];
const lvNeed=L=>25*L*(L-1);/* total XP to reach level L */
function levelOf(xp){xp=Math.max(0,+xp||0);let L=1;while(lvNeed(L+1)<=xp)L++;const t=LV_TITLES.find(x=>L>=x[0]);return{lv:L,xp,title:t[1],color:t[2],from:lvNeed(L),to:lvNeed(L+1),pct:Math.round((xp-lvNeed(L))/(lvNeed(L+1)-lvNeed(L))*100)}}
function fetchLevels(ids){fetchRanks(ids);plusFetch(ids);if(!sb||!ME||LV_OK===false)return;const now=Date.now();ids=[...new Set(ids.filter(Boolean))].filter(id=>!LV_AT[id]||now-LV_AT[id]>12e4);if(!ids.length)return;ids.forEach(id=>LV_AT[id]=now);
  sb.rpc('levels',{p_users:ids}).then(({data,error})=>{if(error){LV_OK=false;return}LV_OK=true;(data||[]).forEach(r=>LV[r.user_id]={...levelOf(r.xp),parts:r.parts});clearTimeout(lvT);lvT=setTimeout(()=>{try{render()}catch(e){}},50)})}
const lvBadge=(id,big)=>{const l=LV[id];return l?`<span class="lvl${big?' big':''}" style="--lc:${l.color}" title="Level ${l.lv} · ${l.title} · ${l.xp.toLocaleString('en-US')} XP">${l.lv}</span>`:''};
const avatarLv=(a,id,sz,big)=>`<span class="avw">${avatar(a,id,sz)}${lvBadge(id,big)}</span>`;
async function loadCreators(){if(!sb||!ME)return;const {data,error}=await sb.rpc('creators');if(!error&&Array.isArray(data))CREATORS=new Set(data.map(x=>typeof x==='string'?x:x.user_id||x.creators))}
async function loadOwned(){loadCreators().then(()=>{try{render()}catch(e){}});if(!sb||!ME){OWNED=new Set();IS_ADMIN=false;SHOP_OK=null;return}const {data,error}=await sb.rpc('my_items');if(error){SHOP_OK=false;OWNED=new Set();IS_ADMIN=false;return}SHOP_OK=true;IS_ADMIN=!!(data&&data.admin);OWNED=new Set((data&&data.items)||[])}
const money=c=>'$'+(c/100).toFixed(2);
function avDefault(seed){let h=7;for(const c of String(seed||'x'))h=(h*31+c.charCodeAt(0))>>>0;const pick=k=>{h=(h*1103515245+12345)>>>0;return(h>>>8)%AV_FREE[k]};
  return{bg:pick('bg'),skin:pick('skin'),hair:pick('hair'),hc:pick('hc'),eyes:pick('eyes'),mouth:pick('mouth'),fh:0,acc:0,outfit:pick('outfit'),oc:pick('oc'),frame:0,fx:0}}
function avNorm(a,seed){const d=avDefault(seed);a=a&&typeof a==='object'?a:{};const o={};for(const k of Object.keys(d)){const v=+a[k];o[k]=Number.isInteger(v)&&v>=0&&v<AV[k].length?v:d[k]}return o}
function shade(hex,f){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;const t=f<0?0:255,p=Math.abs(f);r=Math.round((t-r)*p+r);g=Math.round((t-g)*p+g);b=Math.round((t-b)*p+b);return'#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1)}
function avSVG(a0,seed,full){const a=avNorm(a0,seed);const mq=a0&&a0.mq;/* mq = shop mannequin: faceless, neutral, shows only the item */
  const H=full?230:120,clear=full==='clear'||!!(mq&&mq.nobg);const sk=mq&&!mq.skin?'#cfd5de':AV.skin[a.skin],sk2=shade(sk,-.12),hc=AV.hc[a.hc],oc=mq&&!mq.oc?'#8a94a6':AV.oc[a.oc],oc2=shade(oc,-.25),hair=AV.hair[a.hair],ink='#1d1d22';let g='';
  const bgv=AV.bg[a.bg];
  if(clear){}else if(bgv.startsWith('g:')){const n=bgv.slice(2),G={sunset:['#f97316','#db2777','#4c1d95'],ocean:['#0ea5e9','#1e40af','#0b1e4a'],zenith:['#123a2c','#0c1622','#0a0e13'],aurora:['#34d399','#0f766e','#312e81'],bull:['#22c55e','#166534','#052e16'],bear:['#ef4444','#7f1d1d','#2a0a0a'],galaxy:['#6d28d9','#1e1b4b','#020617'],gold:['#fde68a','#d4a017','#6b4f0a']}[n];
    g+=`<defs><linearGradient id="zbg-${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${G[0]}"/><stop offset=".55" stop-color="${G[1]}"/><stop offset="1" stop-color="${G[2]}"/></linearGradient></defs><rect width="120" height="${H}" fill="url(#zbg-${n})"/>`;
    if(n==='galaxy')g+=[[14,18,1.2],[96,22,1],[24,72,.9],[104,64,1.3],[70,12,.8],[8,44,.8],[112,40,.7],[40,8,1]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".9"/>`).join('')+`<circle cx="98" cy="96" r="9" fill="#f472b6" opacity=".35"/>`;
    if(n==='bull')g+=`<path d="M6 92L30 70L48 80L76 46L94 56L116 26" stroke="#bbf7d0" stroke-width="3" fill="none" opacity=".35"/><path d="M108 24L117 25L115 34" stroke="#bbf7d0" stroke-width="3" fill="none" opacity=".35"/>`;
    if(n==='bear')g+=`<path d="M6 24L30 44L48 36L76 70L94 62L116 92" stroke="#fecaca" stroke-width="3" fill="none" opacity=".3"/>`;
    if(n==='gold')g+=`<circle cx="18" cy="20" r="6" fill="#fff7cc" opacity=".35"/><circle cx="100" cy="30" r="4" fill="#fff7cc" opacity=".35"/>`;
    if(n==='zenith')g+=`<path d="M8 100L34 78L52 86L80 50L98 58L114 30" stroke="url(#zfr-zl)" stroke-width="3" fill="none" opacity=".5"/><defs><linearGradient id="zfr-zl" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2fd18f"/><stop offset="1" stop-color="#5aa6ff"/></linearGradient></defs>`+[[18,18],[100,16],[108,80],[14,62]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.1" fill="#9ff5d0"/>`).join('');
    if(n==='sunset')g+=`<circle cx="60" cy="64" r="30" fill="#fde047" opacity=".25"/>`;
  }else g+=`<rect width="120" height="${H}" fill="${bgv}"/><circle cx="60" cy="40" r="46" fill="${shade(bgv,.08)}"/>`;
  const fx=AV.fx[a.fx];
  if(fx==='glow')g+=`<defs><radialGradient id="zfx-glow"><stop offset="0" stop-color="#fff6b0" stop-opacity=".75"/><stop offset="1" stop-color="#fff6b0" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="52" r="50" fill="url(#zfx-glow)"/>`;
  if(fx==='aura')g+=`<defs><radialGradient id="zfx-aura"><stop offset=".45" stop-color="#2fd18f" stop-opacity=".55"/><stop offset=".75" stop-color="#5aa6ff" stop-opacity=".25"/><stop offset="1" stop-color="#5aa6ff" stop-opacity="0"/></radialGradient></defs><ellipse cx="60" cy="62" rx="52" ry="56" fill="url(#zfx-aura)"/>`;
  if(fx==='chart')g+=`<path d="M2 98L24 84L40 90L62 58L80 66L118 18" stroke="#4ade80" stroke-width="4" fill="none" stroke-linejoin="round" opacity=".8"/><path d="M106 17L119 17L118 30" stroke="#4ade80" stroke-width="4" fill="none" stroke-linejoin="round" opacity=".8"/>`;
  // behind-head hair
  if(hair==='ponytail')g+=`<path d="M78 30C98 30 100 60 92 84C88 72 86 56 76 44Z" fill="${shade(hc,-.08)}"/>`;
  if(hair==='long')g+=`<path d="M31 54C29 24 46 16 60 16C76 16 92 24 89 54L91 98H74L77 58H43L46 98H29Z" fill="${shade(hc,-.08)}"/>`;
  if(hair==='afro')g+=`<circle cx="60" cy="44" r="35" fill="${hc}"/>`;
  // body
  const o=AV.outfit[a.outfit];
  if(full){const tc=o==='tux'?'#111318':o==='zenith'?'#0d141c':oc,pc=o==='suit'?oc2:o==='tux'?'#111318':o==='zenith'?'#0d141c':'#2b3a55',slv=o==='tank'?sk2:tc,shortS=o==='tee'||o==='jersey';
    g+=`<ellipse cx="60" cy="209" rx="36" ry="5.5" fill="#000" opacity=".28"/>`;
    g+=`<rect x="37" y="140" width="21" height="58" rx="6" fill="${pc}"/><rect x="62" y="140" width="21" height="58" rx="6" fill="${pc}"/><path d="M60 146V196" stroke="${shade(pc,-.3)}" stroke-width="1.2" opacity=".6"/>`;
    g+=`<path d="M34 196H58V203Q58 207 54 207H35Q31 207 31 203Q31 197 34 196Z" fill="#1b1f27"/><path d="M86 196H62V203Q62 207 66 207H85Q89 207 89 203Q89 197 86 196Z" fill="#1b1f27"/><path d="M32 205H57M63 205H88" stroke="#e5e7eb" stroke-width="1.6" opacity=".8"/>`;
    const arm=(x1,x2)=>`<path d="M${x1} 100L${x2} 142" stroke="${shortS?sk2:slv}" stroke-width="12" stroke-linecap="round"/>`+(shortS?`<path d="M${x1} 100L${x1+(x2-x1)*.38} 116" stroke="${tc}" stroke-width="13" stroke-linecap="round"/>`:'')+`<circle cx="${x2}" cy="${146}" r="6.2" fill="${sk2}"/>`;
    g+=arm(35,27)+arm(85,93);
    g+=`<rect x="52" y="70" width="16" height="16" rx="4" fill="${sk2}"/><rect x="34" y="112" width="52" height="38" rx="5" fill="${tc}"/><path d="M34 146H86" stroke="${shade(pc,-.35)}" stroke-width="3"/>`;
    g+=`<g transform="translate(60 0) scale(.6 1) translate(-60 0)"><path d="M16 122C18 97 36 86 60 86C84 86 102 97 104 122Z" fill="${tc}"/>`;
  }else g+=`<rect x="52" y="70" width="16" height="16" rx="4" fill="${sk2}"/><path d="M16 122C18 97 36 86 60 86C84 86 102 97 104 122Z" fill="${oc}"/>`;
  if(o==='tee')g+=`<path d="M50 86Q60 95 70 86Z" fill="${sk2}"/>`;
  if(o==='hoodie')g+=`<path d="M38 90Q60 108 82 90Q78 86 60 86Q42 86 38 90Z" fill="${oc2}"/><path d="M54 96V108M66 96V108" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`;
  if(o==='suit')g+=`<path d="M49 86L60 110L71 86Z" fill="#f3f4f6"/><path d="M57 90H63L62 96L64 110L60 114L56 110L58 96Z" fill="${AV.oc[(a.oc+2)%AV.oc.length]}"/><path d="M49 86L60 110L44 98ZM71 86L60 110L76 98Z" fill="${oc2}"/>`;
  if(o==='tank')g+=`<path d="M40 122C40 104 44 92 46 88L52 87C52 98 56 104 60 104C64 104 68 98 68 87L74 88C76 92 80 104 80 122Z" fill="${oc}"/><path d="M16 122C18 97 36 86 46 88C44 96 40 108 40 122ZM104 122C102 97 84 86 74 88C76 96 80 108 80 122Z" fill="${sk2}"/>`;
  if(o==='vest')g+=`<path d="M60 88V122" stroke="${oc2}" stroke-width="2"/><rect x="66" y="98" width="14" height="10" rx="2" fill="#f8fafc"/><text x="73" y="106" font-size="7" font-weight="700" text-anchor="middle" fill="#111" font-family="Arial">ZD</text><path d="M48 86L60 98L72 86" stroke="#f8fafc" stroke-width="2" fill="none"/>`;
  if(o==='tux')g+=`<path d="M16 122C18 97 36 86 60 86C84 86 102 97 104 122Z" fill="#111318"/><path d="M50 86L60 112L70 86Z" fill="#f8fafc"/><path d="M53 90L60 93L67 90L67 96L60 93L53 96Z" fill="${oc}"/><path d="M50 86L60 112L42 100ZM70 86L60 112L78 100Z" fill="#1f2430"/><circle cx="60" cy="102" r="1.2" fill="#111"/><circle cx="60" cy="108" r="1.2" fill="#111"/>`;
  if(o==='jersey')g+=`<path d="M50 86Q60 94 70 86" stroke="#f8fafc" stroke-width="3" fill="none"/><path d="M30 96L36 122M90 96L84 122" stroke="#f8fafc" stroke-width="3" opacity=".8"/><text x="60" y="116" font-size="18" font-weight="800" text-anchor="middle" fill="#f8fafc" font-family="Arial">1</text>`;
  if(o==='zenith')g+=`<path d="M16 122C18 97 36 86 60 86C84 86 102 97 104 122Z" fill="#0d141c"/><path d="M60 88V122" stroke="#2fd18f" stroke-width="1.6"/><path d="M47 86L58 98L52 86ZM73 86L62 98L68 86Z" fill="#1a2533"/><path d="M28 104L36 96M92 104L84 96" stroke="#5aa6ff" stroke-width="1.5" opacity=".7"/><path d="M68 112L73 106L76 109L82 101" stroke="#2fd18f" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="82" cy="101" r="1.6" fill="#5aa6ff"/>`;
  if(o==='jacket')g+=`<path d="M60 88V122" stroke="${oc2}" stroke-width="2"/><path d="M46 86L56 96L52 86ZM74 86L64 96L68 86Z" fill="${oc2}"/>`;
  if(full)g+='</g>';
  // ears + head
  g+=`<circle cx="36" cy="54" r="5.5" fill="${sk2}"/><circle cx="84" cy="54" r="5.5" fill="${sk2}"/><ellipse cx="60" cy="52" rx="24" ry="27" fill="${sk}"/>`;
  // facial hair
  const fh=AV.fh[a.fh];
  if(fh==='beard')g+=`<path d="M36 52C37 74 47 81 60 81C73 81 83 74 84 52C81 66 73 71 60 71C47 71 39 66 36 52Z" fill="${hc}"/>`;
  if(fh==='goatee')g+=`<path d="M53 72C54 80 57 83 60 83C63 83 66 80 67 72C64 75 56 75 53 72Z" fill="${hc}"/>`;
  if(fh==='full')g+=`<path d="M35 50C35 80 46 96 60 98C74 96 85 80 85 50C82 66 74 72 60 72C46 72 38 66 35 50Z" fill="${hc}"/>`;
  if(fh==='stubble')g+=`<path d="M38 58C40 74 49 79 60 79C71 79 80 74 82 58C78 68 71 72 60 72C49 72 42 68 38 58Z" fill="${hc}" opacity=".28"/>`;
  // eyes
  const e=mq&&!mq.eyes?'':AV.eyes[a.eyes];
  if(e==='dots')g+=`<circle cx="50" cy="54" r="2.8" fill="${ink}"/><circle cx="70" cy="54" r="2.8" fill="${ink}"/>`;
  if(e==='happy')g+=`<path d="M46 56Q50 51 54 56M66 56Q70 51 74 56" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  if(e==='wide')g+=`<circle cx="50" cy="54" r="4.6" fill="#fff"/><circle cx="70" cy="54" r="4.6" fill="#fff"/><circle cx="51" cy="55" r="2.4" fill="${ink}"/><circle cx="71" cy="55" r="2.4" fill="${ink}"/>`;
  if(e==='wink')g+=`<circle cx="50" cy="54" r="2.8" fill="${ink}"/><path d="M66 55Q70 52 74 55" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const star=(x,y,r,c)=>`<path d="M${x} ${y-r}L${x+r*.3} ${y-r*.3}L${x+r} ${y}L${x+r*.3} ${y+r*.3}L${x} ${y+r}L${x-r*.3} ${y+r*.3}L${x-r} ${y}L${x-r*.3} ${y-r*.3}Z" fill="${c}"/>`;
  if(e==='star')g+=star(50,54,5,'#facc15')+star(70,54,5,'#facc15');
  if(e==='laser')g+=`<circle cx="50" cy="54" r="5.5" fill="#ef4444" opacity=".35"/><circle cx="70" cy="54" r="5.5" fill="#ef4444" opacity=".35"/><circle cx="50" cy="54" r="3" fill="#ff2d2d"/><circle cx="70" cy="54" r="3" fill="#ff2d2d"/><path d="M50 54L0 70M70 54L120 70" stroke="#ff2d2d" stroke-width="1.6" opacity=".55"/>`;
  if(e==='money')g+=`<text x="50" y="58.5" font-size="11" font-weight="800" text-anchor="middle" fill="#16a34a" font-family="Arial">$</text><text x="70" y="58.5" font-size="11" font-weight="800" text-anchor="middle" fill="#16a34a" font-family="Arial">$</text>`;
  if(e==='sleepy')g+=`<path d="M46 54Q50 57 54 54M66 54Q70 57 74 54" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  if(!mq){g+=`<path d="M45 46Q50 43 55 45M65 45Q70 43 75 46" stroke="${shade(hc,-.1)}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>`;
  g+=`<circle cx="44" cy="63" r="3.5" fill="#ff7a7a" opacity=".18"/><circle cx="76" cy="63" r="3.5" fill="#ff7a7a" opacity=".18"/>`}
  if(fh==='mustache')g+=`<path d="M51 63Q56 59 60 62Q64 59 69 63Q64 64.5 60 63.5Q56 64.5 51 63Z" fill="${hc}"/>`;
  // mouth
  const m=mq&&!mq.mouth?'':AV.mouth[a.mouth];
  if(m==='smile')g+=`<path d="M53 66Q60 72 67 66" stroke="${ink}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;
  if(m==='grin')g+=`<path d="M51 65Q60 76 69 65Z" fill="${ink}"/><path d="M53.5 66H66.5" stroke="#fff" stroke-width="2"/>`;
  if(m==='flat')g+=`<path d="M54 67H66" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;
  if(m==='open')g+=`<ellipse cx="60" cy="67.5" rx="4" ry="4.6" fill="${ink}"/>`;
  if(m==='tongue')g+=`<path d="M53 66Q60 72 67 66" stroke="${ink}" stroke-width="2.3" fill="none" stroke-linecap="round"/><path d="M57 69Q60 76 63 69Z" fill="#f472b6"/>`;
  if(m==='gold')g+=`<path d="M51 65Q60 76 69 65Z" fill="${ink}"/><path d="M53 65.5H67V68.5H53Z" fill="#f5c542"/><path d="M57 65.5V68.5M60 65.5V68.5M63 65.5V68.5" stroke="#a16207" stroke-width=".7"/>`;
  if(m==='smirk')g+=`<path d="M54 67Q62 69 67 64" stroke="${ink}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;
  // front hair
  if(hair==='short'||hair==='long'||hair==='bun')g+=`<path d="M35 50C33 26 49 19 60 19C75 19 88 27 85 50C81 38 71 32 60 32C48 32 40 38 35 50Z" fill="${hc}"/>`;
  if(hair==='buzz')g+=`<path d="M37 45C37 29 49 24 60 24C72 24 83 29 83 45C77 37 69 34 60 34C51 34 43 37 37 45Z" fill="${hc}" opacity=".85"/>`;
  if(hair==='bun')g+=`<circle cx="60" cy="16" r="9" fill="${hc}"/>`;
  if(hair==='curly')g+=[[38,42,8],[44,32,9],[53,26,9],[64,25,9],[74,30,9],[81,39,8],[60,32,8],[48,38,6],[72,38,6]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${hc}"/>`).join('');
  if(hair==='spiky')g+=`<path d="M35 50L33 30L42 36L44 20L52 30L58 14L64 29L72 18L75 33L86 26L85 50C81 38 71 32 60 32C48 32 40 38 35 50Z" fill="${hc}"/>`;
  if(hair==='ponytail')g+=`<path d="M35 50C33 26 49 19 60 19C75 19 88 27 85 50C81 38 71 32 60 32C48 32 40 38 35 50Z" fill="${hc}"/><rect x="78" y="34" width="6" height="5" rx="2" fill="${AV.oc[a.oc]}"/>`;
  if(hair==='waves')g+=`<path d="M35 50C33 26 49 19 60 19C75 19 88 27 85 50C83 42 80 38 76 40C73 34 68 36 66 33C62 37 58 32 54 35C50 32 46 37 43 36C40 40 37 42 35 50Z" fill="${hc}"/>`;
  if(hair==='flame')g+=`<defs><linearGradient id="zhair-flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ef4444"/><stop offset=".6" stop-color="#f97316"/><stop offset="1" stop-color="#fde047"/></linearGradient></defs><path d="M35 50C30 34 36 22 42 16C42 26 46 28 48 24C48 14 54 8 60 4C60 14 66 18 68 12C74 18 74 24 76 26C80 20 82 16 84 14C90 26 88 40 85 50C81 38 71 32 60 32C48 32 40 38 35 50Z" fill="url(#zhair-flame)"/>`;
  if(hair==='mohawk')g+=`<path d="M53 14Q60 6 67 14L65 38H55Z" fill="${hc}"/>`;
  if(hair==='afro')g+=`<path d="M37 48C37 30 48 24 60 24C72 24 83 30 83 48C78 40 70 36 60 36C50 36 42 40 37 48Z" fill="${shade(hc,-.1)}"/>`;
  // accessories
  const ac=AV.acc[a.acc];
  if(ac==='glasses')g+=`<g fill="none" stroke="${ink}" stroke-width="2"><circle cx="50" cy="54" r="7"/><circle cx="70" cy="54" r="7"/><path d="M57 54H63M43 53L37 51M77 53L83 51"/></g>`;
  if(ac==='sunglasses')g+=`<g fill="#0b0b0f"><rect x="41" y="49" width="17" height="11" rx="4"/><rect x="62" y="49" width="17" height="11" rx="4"/></g><path d="M58 53H62M41 52L36 50M79 52L84 50" stroke="#0b0b0f" stroke-width="2"/><path d="M44 52L48 52" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>`;
  if(ac==='cap')g+=`<path d="M34 44C34 20 86 20 86 44Z" fill="${oc}"/><path d="M60 41C76 40 92 41 99 45C92 48 76 47 60 46Z" fill="${oc2}"/><circle cx="60" cy="22" r="2.5" fill="${oc2}"/>`;
  if(ac==='headphones')g+=`<path d="M33 54C31 26 89 26 87 54" stroke="#2b2f36" stroke-width="5" fill="none"/><rect x="28" y="47" width="10" height="16" rx="5" fill="${oc}"/><rect x="82" y="47" width="10" height="16" rx="5" fill="${oc}"/>`;
  if(ac==='earring')g+=`<circle cx="36" cy="61" r="2.4" fill="#f5c542"/>`;
  if(ac==='beanie')g+=`<path d="M34 44C34 18 86 18 86 44Z" fill="${oc}"/><rect x="32" y="38" width="56" height="9" rx="4" fill="${oc2}"/><circle cx="60" cy="16" r="5" fill="${oc2}"/>`;
  if(ac==='bandana')g+=`<path d="M35 42C45 36 75 36 85 42L85 47C75 41 45 41 35 47Z" fill="#dc2626"/><path d="M85 44L95 40L92 50Z" fill="#b91c1c"/><circle cx="50" cy="42" r="1" fill="#fff"/><circle cx="62" cy="40.5" r="1" fill="#fff"/><circle cx="74" cy="42" r="1" fill="#fff"/>`;
  if(ac==='monocle')g+=`<circle cx="70" cy="54" r="7.5" fill="#bfe3ff" fill-opacity=".25" stroke="#d4af37" stroke-width="2"/><path d="M77 57Q82 72 76 86" stroke="#d4af37" stroke-width="1.2" fill="none"/>`;
  if(ac==='vr')g+=`<rect x="37" y="45" width="46" height="18" rx="7" fill="#111827"/><rect x="40" y="48" width="40" height="12" rx="5" fill="#22d3ee" opacity=".85"/><path d="M42 50H60" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/><path d="M37 54H32M83 54H88" stroke="#111827" stroke-width="3"/>`;
  if(ac==='tophat')g+=`<rect x="44" y="4" width="32" height="30" rx="2" fill="#111318"/><rect x="44" y="26" width="32" height="5" fill="${oc}"/><ellipse cx="60" cy="34" rx="28" ry="5" fill="#111318"/>`;
  if(ac==='halo')g+=`<ellipse cx="60" cy="14" rx="20" ry="5" fill="none" stroke="#fde047" stroke-width="3.5"/><ellipse cx="60" cy="14" rx="20" ry="5" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/>`;
  if(ac==='crown')g+=`<path d="M38 34L40 12L50 24L60 8L70 24L80 12L82 34Z" fill="#f5c542" stroke="#b7791f" stroke-width="1.2"/><rect x="38" y="30" width="44" height="6" rx="1.5" fill="#e3a91c"/><circle cx="60" cy="22" r="3" fill="#ef4444"/><circle cx="47" cy="28" r="2" fill="#3b82f6"/><circle cx="73" cy="28" r="2" fill="#10b981"/>`;
  if(fx==='sparkle')g+=[[16,22,6],[102,18,5],[108,62,4],[12,70,4],[94,42,3]].map(([x,y,r])=>`<path d="M${x} ${y-r}Q${x} ${y} ${x+r} ${y}Q${x} ${y} ${x} ${y+r}Q${x} ${y} ${x-r} ${y}Q${x} ${y} ${x} ${y-r}Z" fill="#fff7b0"/>`).join('');
  if(fx==='money')g+=[[14,20,-15],[100,14,20],[106,58,-10],[10,64,12]].map(([x,y,r])=>`<g transform="rotate(${r} ${x} ${y})"><rect x="${x-9}" y="${y-5}" width="18" height="10" rx="1.5" fill="#22c55e" stroke="#14532d" stroke-width=".8"/><text x="${x}" y="${y+3}" font-size="7" font-weight="800" text-anchor="middle" fill="#14532d" font-family="Arial">$</text></g>`).join('');
  const fr=AV.frame[a.frame];
  if(fr!=='none'&&!clear){const F={silver:['#f1f5f9','#94a3b8'],gold:['#fde68a','#b7791f'],creator:['#2fd18f','#5aa6ff'],neon:['#22d3ee','#a855f7'],diamond:['#e0f2fe','#7dd3fc'],fire:['#fde047','#ef4444'],plus:['#fde68a','#a855f7']}[fr]||RANK_FR[fr];
    const ring=(sw,c,op=1)=>full?`<rect x="3.5" y="3.5" width="113" height="${H-7}" rx="18" fill="none" stroke="${c}" stroke-width="${sw}" opacity="${op}"/>`:`<circle cx="60" cy="60" r="56.5" fill="none" stroke="${c}" stroke-width="${sw}" opacity="${op}"/>`;
    const pts=full?[[60,3.5],[116.5,H/2],[60,H-3.5],[3.5,H/2]]:[[60,3.5],[116.5,60],[60,116.5],[3.5,60]];const rt=/^rk\d$/.test(fr)?+fr[2]:-1;
    g+=`<defs><linearGradient id="zfr-${fr}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${F[0]}"/><stop offset="1" stop-color="${F[1]}"/></linearGradient></defs>`+ring(rt>=0?6+Math.min(rt,4)*.5:7,`url(#zfr-${fr})`);
    if(fr==='diamond')g+=pts.map(([x,y])=>`<path d="M${x} ${y-4}L${x+4} ${y}L${x} ${y+4}L${x-4} ${y}Z" fill="#fff"/>`).join('');
    if(fr==='creator'||fr==='plus')g+=pts.map(([x,y])=>`<path d="M${x} ${y-5}L${x+1.6} ${y-1.6}L${x+5} ${y}L${x+1.6} ${y+1.6}L${x} ${y+5}L${x-1.6} ${y+1.6}L${x-5} ${y}L${x-1.6} ${y-1.6}Z" fill="${fr==='plus'?'#fff7d6':'#eafff6'}"/>`).join('');
    if(fr==='neon')g+=ring(1,'#22d3ee',.9);
    if(rt>=3)g+=ring(1.2,'#fff',.55);
    if(rt>=0){const[x,y]=pts[2];g+=`<g transform="translate(${x} ${y-(full?2:1)})">${rankGem(rt,rt>=5?11:9)}</g>`;if(rt>=5){const tx=pts[0][0],ty=pts[0][1]+5;g+=`<path d="M${tx-9} ${ty+3}L${tx-11} ${ty-6}L${tx-4} ${ty-1}L${tx} ${ty-9}L${tx+4} ${ty-1}L${tx+11} ${ty-6}L${tx+9} ${ty+3}Z" fill="url(#zfr-${fr})" stroke="#fff" stroke-width=".8"/>`}}}
  return`<svg viewBox="0 0 120 ${H}" xmlns="http://www.w3.org/2000/svg">${g}</svg>`}
const avatar=(a,seed,sz=28)=>`<span class="av" style="width:${sz}px;height:${sz}px">${avSVG(a,seed)}</span>`;
/* full-body character: mode 1 = card with the background and frame, 'clear' = just the character */
const avatarFull=(a,seed,h=120,mode=1)=>`<span class="avf${mode==='clear'?' clr':''}" style="width:${Math.round(h*120/230)}px;height:${h}px">${avSVG(a,seed,mode)}</span>`;
const avTint=(a,seed)=>{const b=AV.bg[avNorm(a,seed).bg];return b.startsWith('g:')?({sunset:'#db2777',ocean:'#1e40af',zenith:'#2fd18f',aurora:'#0f766e',bull:'#166534',bear:'#7f1d1d',galaxy:'#6d28d9',gold:'#d4a017'}[b.slice(2)]||'#334155'):b};
