const C='zenith-desk-v10';
// every file the app needs offline; keep in step with the <link>/<script> tags in index.html
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./logo.svg','./favicon.svg',
 './css/base.css','./css/mobile.css','./css/features.css','./css/shop.css','./css/profile.css',
 './js/core.js','./js/market.js','./js/orders.js','./js/alpaca.js','./js/cloud.js','./js/league.js','./js/league-social.js','./js/logos.js','./js/avatar.js','./js/ranks.js','./js/replay.js','./js/review.js','./js/tour.js','./js/shop.js','./js/profile.js','./js/social.js','./js/bots.js','./js/library.js','./js/nav.js','./js/trade.js','./js/chart.js','./js/ticket.js','./js/alpaca-oauth.js','./js/trade-tools.js','./js/scanner.js','./js/trade-panel.js','./js/journal.js','./js/settings.js','./js/main.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==location.origin||e.request.method!=='GET')return;
  // always ask the server for the newest copy (skip the browser's HTTP cache); use the saved copy only when offline
  e.respondWith(fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request).then(m=>m||caches.match('./index.html'))))});
