'use strict';
/* ---------- more cosmetics (migration-15): new shop items, achievement items and event items ----------
   Loads after plus.js, so new frames come after the rank frames (7..13) and the Zenith+ frame (14).
   Each row: [slot, value in AV, label, rarity, special]. The ORDER IS THE ITEM ID ("slot:index"):
   only append at the end, never insert or reorder (the ids are stored in shop_items and in avatars).
   special = {ach:kind} (earned by an achievement) or {event:id} (earned during an event): never in the shop or a box, never traded. */
const NEW_ITEMS=[
  ['hc','#8b5cf6','Purple','common'],['hc','#f97316','Orange','common'],['hc','#6ee7b7','Mint','common'],['hc','#be123c','Ruby','rare'],
  ['oc','#1e3a8a','Navy','common'],['oc','#7f1d1d','Maroon','common'],['oc','#4d5d2a','Olive','common'],['oc','#c4b5fd','Lavender','rare'],
  ['skin','#f9c6d8','Pastel','rare'],['skin','#cfe9ff','Ice','epic'],['skin','#e0b84a','Golden','legendary'],
  ['bg','g:candles','Candlesticks','rare'],['bg','g:skyline','Wall Street at night','rare'],['bg','g:synth','Synthwave','epic'],['bg','g:tape','Ticker tape','epic'],['bg','g:storm','Volatility storm','epic'],['bg','g:moon','To the moon','legendary'],
  ['hair','bob','Bob','common'],['hair','sidepart','Side part','common'],['hair','undercut','Undercut','common'],['hair','braids','Braids','rare'],['hair','pompadour','Pompadour','rare'],['hair','locs','Locs','epic'],['hair','galaxy','Galaxy hair','legendary'],
  ['eyes','closed','Calm','common'],['eyes','angry','Focused','common'],['eyes','hearts','Heart eyes','rare'],['eyes','robot','Robot eyes','epic'],['eyes','diamond','Diamond eyes','legendary'],
  ['mouth','whistle','Whistle','common'],['mouth','fangs','Fangs','rare'],['mouth','gum','Bubblegum','epic'],['mouth','dgrill','Diamond grill','legendary'],
  ['fh','chin','Chinstrap','common'],['fh','handlebar','Handlebar','rare'],['fh','viking','Viking beard','epic'],
  ['acc','beret','Beret','common'],['acc','visor','Trader visor','common'],['acc','patch','Eye patch','common'],['acc','aviators','Aviators','rare'],['acc','cowboy','Cowboy hat','rare'],['acc','flowers','Flower crown','rare'],['acc','horns','Bull horns','epic'],['acc','wizard','Wizard hat','epic'],['acc','astro','Astronaut helmet','legendary'],['acc','dcrown','Diamond crown','legendary'],
  ['outfit','polo','Polo','common'],['outfit','sweater','Sweater','common'],['outfit','bomber','Bomber jacket','rare'],['outfit','hawaii','Hawaiian shirt','rare'],['outfit','leather','Leather jacket','epic'],['outfit','armor','Knight armor','legendary'],['outfit','space','Space suit','legendary'],
  ['frame','bronze','Bronze','common'],['frame','emerald','Emerald','rare'],['frame','ruby','Ruby','epic'],['frame','ice','Ice','epic'],['frame','holo','Holographic','legendary'],['frame','circuit','Circuit','legendary'],
  ['fx','bubbles','Bubbles','common'],['fx','confetti','Confetti','rare'],['fx','hearts','Floating hearts','rare'],['fx','lightning','Lightning','epic'],['fx','fire','Flames','epic'],['fx','orbit','Orbit','legendary'],['fx','rocket','Rocket','legendary'],
  /* achievements */
  ['acc','laurel','Laurel wreath','legendary',{ach:'level'}],['acc','headband','Challenger headband','epic',{ach:'chal'}],['bg','g:hall','Hall of Fame','legendary',{ach:'green'}],
  ['outfit','cape','Champion cape','legendary',{ach:'rank'}],['frame','collector','Collector','legendary',{ach:'boxes'}],['fx','blueflame','Blue flame','epic',{ach:'streak'}],
  /* events */
  ['acc','santa','Santa hat','rare',{event:'holiday-2026'}],['outfit','xsweater','Holiday sweater','epic',{event:'holiday-2026'}],['fx','snow','Snowfall','legendary',{event:'holiday-2026'}],
  ['acc','party','Party hat','rare',{event:'newyear-2027'}],['bg','g:fireworks','Fireworks','epic',{event:'newyear-2027'}]];
/* how each achievement is earned (the server checks it: collection_sync in migration-15) */
const ACH={level:['Reach level 20',20],chal:['Finish all 3 weekly challenges in 5 different weeks',5],green:['Finish 10 League weeks in profit',10],
  rank:['Reach Diamond rank',4],boxes:['Open 50 boxes',50],streak:['Reach a 30-day streak on the daily box',30]};
const SPECIAL=[];
NEW_ITEMS.forEach(([slot,val,label,rarity,sp])=>{const idx=AV[slot].length;AV[slot].push(val);AVL[slot].push(label);const id=slot+':'+idx;
  const name=label+({hc:' hair',oc:' outfit',bg:' background',frame:' frame',skin:' skin'}[slot]||'');
  const x={id,slot,idx,name,rarity,price:0,cat:SHOP_CAT[slot]};
  if(sp){Object.assign(x,sp.ach?{ach:sp.ach,how:ACH[sp.ach][0]}:{event:sp.event,how:'Event item: log in during the event'});SPECIAL.push(x);RITEMS.push(x)}
  else{x.coins=COIN[rarity];SHOP.push(x)}});
const isSpecial=(k,v)=>SPECIAL.some(x=>x.slot===k&&x.idx===v);
const specialOf=(k,v)=>SPECIAL.find(x=>x.slot===k&&x.idx===v);
/* Collection: achievement and event progress from the server; it also hands out what you just earned */
let COL=null,colAt=0;
async function colSync(force){if(!sb||!ME||COL===false)return COL;if(!force&&COL&&Date.now()-colAt<6e4)return COL;colAt=Date.now();
  const {data,error}=await sb.rpc('collection_sync');if(error){if(/function|schema cache/i.test(error.message))COL=false;return COL}COL=data||{};
  (COL.granted||[]).forEach(id=>{OWNED.add(id);const x=ITEM(id);if(x)notify('got-'+id,x.ach?'🏆':'🎉',x.ach?'Achievement item unlocked':'Event item unlocked',`${x.name} is in your inventory.`,'#loja/inv');if(x)toast(x.ach?'🏆 Achievement unlocked':'🎉 Event item',x.name)});
  return COL}
