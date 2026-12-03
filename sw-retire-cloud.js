'use strict';
// This cloud-only replacement has no fetch handler and never reloads the page.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{
  const names=await caches.keys(), versions=/^shopeasy-v\d[\w.-]*-(?:shell|images)$/;
  await Promise.allSettled(names.filter(name=>versions.test(name)).map(name=>caches.delete(name)));
 }finally{await self.registration.unregister();}
})()));
