'use strict';
// Cache only server-marked, credential-free catalog documents. The SPA and
// every API stay network-only regardless of their hash, cookies or headers.
const SHELL='easyshop-offline-shell-v1', CATALOG='easyshop-offline-catalog-v1', META='X-EasyShop-Cached-Ms';
const OFFLINE='/offline-catalog.html', CLIENT='/offline-catalog.js', DEADLINE=86400000;
const pathAllowed=p=>/^\/(?:categories(?:\/[a-z0-9][a-z0-9_-]{0,159})?|products\/[a-z0-9][a-z0-9_-]{0,159})$/.test(p);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const shell=await caches.open(SHELL);
 for(const path of [OFFLINE,CLIENT]){
  const request=new Request(new URL(path,self.location.origin),{credentials:'omit',cache:'reload',redirect:'error'});
  const response=await fetch(request);
  if(!response.ok)throw Error('offline_shell_unavailable');
  await shell.put(path,response);
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>/^shopeasy-v\d[\w.-]*-(?:shell|images)$/.test(k)||
  (/^easyshop-offline-(?:shell|catalog)-v\d+$/.test(k)&&k!==CATALOG&&k!==SHELL)).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
async function withNetwork(key){
 const cache=await caches.open(CATALOG);
 try{
  const fresh=await fetch(new Request(key,{credentials:'omit',cache:'no-store',redirect:'error',headers:{Accept:'text/html'}}));
  if(fresh.status===200&&fresh.headers.get('X-EasyShop-Offline-Public')==='1'&&
    /^text\/html\b/i.test(fresh.headers.get('Content-Type')||'')){
   await cache.delete(key).catch(()=>{});
   await cache.put(key,new Response(await fresh.clone().blob(),{status:200,headers:{
    'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',[META]:String(Date.now())
   }})).catch(()=>{});
   const keys=await cache.keys();
   await Promise.all(keys.slice(0,Math.max(0,keys.length-18)).map(k=>cache.delete(k)));
  }else if(fresh.status!==503)await cache.delete(key).catch(()=>{});
  if(fresh.status!==503)return fresh;
 }catch{}
 const cached=await cache.match(key), saved=Number(cached?.headers.get(META)||0);
 if(cached&&saved>0&&Date.now()-saved<DEADLINE){
  const html=(await cached.text()).replace(/<body>/i,'<body><p role="status" style="padding:1em;border-bottom:1px solid #888">კავშირის გარეშე · შენახული კატალოგი. ფასი და მარაგი შეიძლება შეცვლილიყო. <a href="/offline-catalog.html">ბოლო გვერდები</a></p>');
  return new Response(html,{headers:cached.headers});
 }
 if(cached)await cache.delete(key).catch(()=>{});
 return (await caches.match(OFFLINE,{cacheName:SHELL}))||Response.error();
}
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin||u.search)return;
 if(u.pathname===OFFLINE||u.pathname===CLIENT){
  event.respondWith(caches.match(u.pathname,{cacheName:SHELL}).then(hit=>hit||fetch(req)));return;
 }
 if(req.mode!=='navigate')return;
 if(pathAllowed(u.pathname)){event.respondWith(withNetwork(u.origin+u.pathname));return;}
 if(u.pathname==='/'||u.pathname==='/index.html'){
  event.respondWith(fetch(req).catch(async()=>await caches.match(OFFLINE,{cacheName:SHELL})||Response.error()));
 }
});

const warming=new Set();
self.addEventListener('message',event=>{
 const d=event.data;
 let sender;
 try{sender=new URL(event.source.url);}catch{return;}
 if(sender.origin!==self.location.origin||!['/','/index.html'].includes(sender.pathname)||
    !d||d.type!=='easyshop-public-visit'||typeof d.path!=='string'||!pathAllowed(d.path)||warming.size>=3||warming.has(d.path))return;
 const key=self.location.origin+d.path;
 warming.add(d.path);
 event.waitUntil((async()=>{
  try{
   const already=await caches.match(key,{cacheName:CATALOG});
   if(!already||Date.now()-Number(already.headers.get(META)||0)>15*60*1000)await withNetwork(key);
  }finally{warming.delete(d.path);}
 })());
});
