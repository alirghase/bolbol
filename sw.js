/* Persian 1000 offline cache: network first, cache as fallback; fonts cache first. */
const V='p1000-v10';
const CORE=['./','index.html','icon.png','manifest.webmanifest','base.json','weeks/index.json','weeks/w001.json','weeks/w002.json','weeks/w003.json','core.json','weeks/fixes.json','glossary.json','vendor/ts-fsrs.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url),font=/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(u.origin!==location.origin&&!font)return;
  if(u.href.startsWith(self.registration.scope+'lab/'))return; // Bolbol has its own service worker
  if(font){e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})));return}
  const key=r.mode==='navigate'?'index.html':(u.href.startsWith(self.registration.scope)?u.href.slice(self.registration.scope.length).split(/[?#]/)[0]:u.pathname.replace(/^\//,''))||'index.html';
  e.respondWith(fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(r.mode==='navigate'?'index.html':r.url,c))}return res})
    .catch(()=>caches.match(r.mode==='navigate'?'index.html':r.url,{ignoreSearch:true}).then(hit=>hit||caches.match(key,{ignoreSearch:true}))));
});
