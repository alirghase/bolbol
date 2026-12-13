/* Persian 1000 offline cache: network first, cache as fallback; fonts cache first. */
const V='p1000-v20';
let weakUntil=0;
const CORE=['./','index.html','icon.png','base.json','weeks/index.json','weeks/w001.json','weeks/w002.json','weeks/w003.json','core.json','weeks/fixes.json','glossary.json','idioms.json','chips.json','vendor/ts-fsrs.min.js'];
// A file that won't download (weak signal) is carried over from the old cache, so an update never empties it.
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>caches.match(new URL(u,self.registration.scope).href).then(hit=>hit&&c.put(u,hit)).catch(()=>{}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('p1000-')&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url),font=/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(u.origin!==location.origin&&!font)return;
  if(font){e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})));return}
  const key=r.mode==='navigate'?'index.html':(u.href.startsWith(self.registration.scope)?u.href.slice(self.registration.scope.length).split(/[?#]/)[0]:u.pathname.replace(/^\//,''))||'index.html';
  // Network first, but never wait on a weak signal: if the network hasn't answered in 2.5 s and a
  // cached copy exists, show that; the fresh copy still lands in the cache for next time.
  // cache:'no-cache' revalidates with the server, so a new deploy isn't hidden behind the 10-minute HTTP cache.
  const ck=r.mode==='navigate'?'index.html':r.url;
  const fromCache=()=>caches.match(ck,{ignoreSearch:true}).then(hit=>hit||caches.match(key,{ignoreSearch:true}));
  const net=fetch(r.mode==='navigate'?r.url:r,r.mode==='navigate'?{cache:'no-cache',credentials:'same-origin'}:undefined)
    .then(res=>{if(res.ok){const c=res.clone();return caches.open(V).then(x=>x.put(ck,c)).catch(()=>{}).then(()=>res)}return res});
  e.waitUntil(net.catch(()=>{}));
  e.respondWith(new Promise(done=>{
    let settled=false;const answer=res=>{if(!settled&&res){settled=true;done(res)}};
    net.then(res=>{weakUntil=0;answer(res)},()=>fromCache().then(hit=>answer(hit||Response.error())));
    // Once the signal has proved weak, don't make every file wait again for the next 30 s.
    setTimeout(()=>fromCache().then(hit=>{if(hit&&!settled)weakUntil=Date.now()+3e4;answer(hit)}),Date.now()<weakUntil?0:2500);
  }));
});
