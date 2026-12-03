(() => {
 'use strict';
 if (!window.ShopEasyPublicStore) return;
 // Clean only this app's local UI state when entering a new document.
 // A refresh, back/forward traversal, or hash change must not reset it.
 const navigation = window.performance?.getEntriesByType?.('navigation')?.[0];
 if (navigation?.type === 'navigate') {
  try {
   const storage=window.localStorage, keys=[];
   for(let i=0;i<storage.length;i++){
    const key=storage.key(i);if(key?.startsWith('se_'))keys.push(key);
   }
   for(const key of keys)storage.removeItem(key);
  }catch { /* Storage may be disabled by the browser. */ }
 }
 // Public authentication uses a server session cookie, not Web Storage.
 // Look for the prior ShopEasy worker, but never register a new one.
 try {
  const sw=navigator.serviceWorker;
  if(!sw?.getRegistration)return;
  sw.getRegistration('/').then(reg=>{
   const url=new URL('/sw.js',location.origin).href;
   if(reg?.scope===new URL('/',location.origin).href&&
      (reg.installing||reg.waiting||reg.active)?.scriptURL===url)return reg.update();
  }).catch(()=>{});
 }catch { /* Service workers may be disabled by the browser. */ }
})();
