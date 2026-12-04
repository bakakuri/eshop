(async()=>{
 'use strict';
 const list=document.querySelector('#offline-pages'),status=document.querySelector('#offline-empty');
 try {
  if(!(await caches.has('easyshop-offline-catalog-v1')))throw Error();
  const cache=await caches.open('easyshop-offline-catalog-v1');
  for(const req of (await cache.keys()).reverse()){
   const u=new URL(req.url);
   if(u.origin!==location.origin||u.search||!/^\/(?:categories(?:\/[a-z0-9][a-z0-9_-]{0,159})?|products\/[a-z0-9][a-z0-9_-]{0,159})$/.test(u.pathname))continue;
   const response=await cache.match(req);
   if(Date.now()-Number(response?.headers.get('X-EasyShop-Cached-Ms')||0)>=86400000)continue;
   const page=new DOMParser().parseFromString(await response.text(),'text/html');
   const li=document.createElement('li'),a=document.createElement('a');
   a.href=u.pathname;a.textContent=page.querySelector('h1')?.textContent?.trim()||u.pathname;
   li.append(a);list.append(li);
  }
  if(list.children.length)return;
 }catch{}
 status.textContent='ჯერჯერობით არცერთი საჯარო გვერდი არ არის შენახული.';
})();
