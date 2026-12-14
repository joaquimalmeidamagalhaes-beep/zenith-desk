'use strict';
/* ---------- início ---------- */
render();(b=>{if(b){b.classList.add('off');setTimeout(()=>b.remove(),400)}})(document.getElementById('boot'));connectWS();if(isAlp())alpSync();
if(S.settings.apiKey)neededSyms().slice(0,8).forEach((s,i)=>setTimeout(()=>fetchQuote(s),i*400));
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
window.addEventListener('beforeunload',saveNow);
