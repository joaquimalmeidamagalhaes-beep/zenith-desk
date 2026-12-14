'use strict';
/* ---------- company logos (free public images by ticker; initial in a circle as fallback) ---------- */
const LOGO_BAD=new Set(JSON.parse(localStorage.getItem('zenithdesk.logobad')||'[]'));
const lgInit=(s,sz)=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))%360;return`<span class="lg ini" style="--sz:${sz}px;--h:${h}">${esc(s.slice(0,sz>=24?2:1))}</span>`};
/* tickers reused by a new company: logo by the company's website instead of the ticker */
const LOGO_DOMAIN={SPCX:'spacex.com'};
const LOGO_OFF=new Set(JSON.parse(localStorage.getItem('zenithdesk.logooff')||'[]'));
function logoToggle(s){LOGO_OFF.has(s)?LOGO_OFF.delete(s):LOGO_OFF.add(s);localStorage.setItem('zenithdesk.logooff',JSON.stringify([...LOGO_OFF]));try{render()}catch(e){}}
function logo(s,sz=18){if(!s)return'';if(LOGO_OFF.has(s))return lgInit(s,sz);const dom=LOGO_DOMAIN[s];
  if(dom)return`<span class="lg alt" style="--sz:${sz}px"><img src="https://www.google.com/s2/favicons?domain=${dom}&sz=128" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-s="${s}" data-sz="${sz}" onerror="lgErr(this)"></span>`;
  if(LOGO_BAD.has(s))return lgInit(s,sz);
  return`<span class="lg" style="--sz:${sz}px"><img src="https://assets.parqet.com/logos/symbol/${encodeURIComponent(s)}?format=png&size=128" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-s="${s}" data-sz="${sz}" onerror="lgErr(this)"></span>`}
function lgErr(img){const s=img.dataset.s;if(img.src.includes('google.com')){const w=img.parentElement;if(w)w.outerHTML=lgInit(s,+img.dataset.sz||18);return}if(img.src.includes('parqet')){img.parentElement&&img.parentElement.classList.add('alt');img.src='https://financialmodelingprep.com/image-stock/'+encodeURIComponent(s)+'.png';return}
  LOGO_BAD.add(s);try{localStorage.setItem('zenithdesk.logobad',JSON.stringify([...LOGO_BAD].slice(-3000)))}catch(e){}
  const w=img.parentElement;if(w)w.outerHTML=lgInit(s,+img.dataset.sz||18)}

