// ShopEasy UI refresh — network-first for application files, cache-first for PNG.
const CACHE='shopeasy-design-v31';
const CORE=['./','./index.html','./styles.css','./premium.css','./atelier.css','./reference.css','./experience.css','./admin-studio.css','./commerce-v2.css','./app.js','./studio-media.js','./admin-studio.js','./commerce-catalog.js','./commerce-taxonomy-seed.js','./commerce-tree-core.js','./commerce-tree-ui.js','./commerce-tree-v3.css','./commerce-banners.js','./manifest.webmanifest','./data.json','./design-system.css?v=2','./app.js?v=21','./styles.css?v=2','./studio-media.js?v=3','./assets/img/shop-category-sprite.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shopeasy-')&&k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return;
  const isDocument=e.request.mode==='navigate'||/\.(?:html|css|js|json|webmanifest)$/.test(url.pathname);
  if(isDocument){
    e.respondWith(fetch(e.request).then(response=>{
      if(response.ok){const copy=response.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)));}
      return response;
    }).catch(()=>caches.match(e.request).then(async hit=>hit||await caches.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await caches.match('./index.html'):Response.error()))));
  } else {
    e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(response=>{
      if(response.ok){const copy=response.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)));}
      return response;
    })));
  }
});
