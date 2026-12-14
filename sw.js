const C='zenith-desk-v14';
// every file the app needs offline; keep in step with the <link>/<script> tags in index.html
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./logo.svg','./favicon.svg',
 './css/base.css','./css/mobile.css','./css/features.css','./css/shop.css','./css/profile.css',
 './js/core.js','./js/i18n.js','./js/market.js','./js/orders.js','./js/alpaca.js','./js/cloud.js','./js/league.js','./js/league-social.js','./js/invite.js','./js/logos.js','./js/avatar.js','./js/ranks.js','./js/replay.js','./js/review.js','./js/tour.js','./js/shop.js','./js/profile.js','./js/social.js','./js/bots.js','./js/library.js','./js/nav.js','./js/trade.js','./js/chart.js','./js/ticket.js','./js/alpaca-oauth.js','./js/trade-tools.js','./js/scanner.js','./js/trade-panel.js','./js/journal.js','./js/settings.js','./js/simple.js','./js/quests.js','./js/start.js','./js/push.js','./js/plus.js','./js/main.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==location.origin||e.request.method!=='GET')return;
  // always ask the server for the newest copy (skip the browser's HTTP cache); use the saved copy only when offline
  const net=fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r});
  const saved=()=>caches.match(e.request).then(m=>m||caches.match('./index.html'));
  // slow network: after 2.5 s use the saved copy (if there is one) and let the download refresh the cache for next time
  const slow=new Promise(res=>setTimeout(()=>caches.match(e.request).then(m=>m&&res(m)),2500));
  e.respondWith(Promise.race([net.catch(()=>saved()),slow]))});
// web push (see js/push.js and supabase/functions/push)
self.addEventListener('push',e=>{let m={};try{m=e.data?e.data.json():{}}catch(_){m={title:'Zenith Desk',body:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(m.title||'Zenith Desk',{body:m.body||'',icon:'icon-192.png',badge:'icon-64.png',tag:m.tag||'zd',data:{url:m.url||'./'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL((e.notification.data&&e.notification.data.url)||'./',self.registration.scope).href;
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if(w.url.startsWith(self.registration.scope)&&'focus' in w){w.navigate&&w.navigate(url).catch(()=>{});return w.focus()}}return clients.openWindow(url)}))});
