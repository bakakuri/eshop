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

// The storefront and its authentication stay eager. The management workspace
// is an optional dependency and never determines server-side authorization.
(() => {
 'use strict';
 const assets=window.ShopEasyManagementAssets;
 if(!window.ShopEasyPublicStore||!assets)return;
 const sellerRoutes=new Set(['seller-dashboard','seller-store','seller-products','seller-messages','seller-taxonomy-requests']);
 const marketplaceRoutes=new Set(['marketplace','marketplace-store']);
 const extraRoutes=new Set(['admin-catalog-ops','admin-requests','admin-subcategories','admin-taxonomy','admin-taxonomy-requests','admin-seller-offers','seller-taxonomy-requests',...marketplaceRoutes]);
 // These pages were replaced by modules that follow local-admin/local-seller
 // in the original order; keep the same owners when loading management later.
 const laterViews=[
  'admin-helpdesk','admin-logistics','admin-warehouses','admin-delivery-rates','admin-couriers','admin-return-inspection',
  'admin-b2b','admin-analytics','admin-marketing','admin-coupons','admin-loyalty','admin-gift-cards',
  'admin-finance','admin-refunds','admin-tax','admin-payouts'
 ];
 const admin=state=>!!state.localUserId&&(state.publicFounder===true&&state.localRole==='admin'||['catalog_manager','order_manager'].includes(state.localRole));
 const founder=state=>!!state.localUserId&&state.publicFounder===true&&state.localRole==='admin';
 const accountReady=()=>window.ShopEasyAccountLoading===false;
 const loaded=new Set();
 const ready=new Promise(resolve=>{
  if(document.readyState==='complete')resolve();
  else document.addEventListener('DOMContentLoaded',resolve,{once:true});
 });
 let stage='idle', preserved=null;
 function asset(url,type){
  if(loaded.has(url))return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const node=document.createElement(type);
   node.onload=()=>{loaded.add(url);resolve();};
   node.onerror=()=>{node.remove();reject(Error('Management asset could not load'));};
   if(type==='script'){
    node.src=url;
    document.head.append(node);
   }else{
    node.rel='stylesheet';node.href=url;
    const mark=[...document.querySelectorAll('meta[data-management-style]')].find(x=>'/'+x.dataset.managementStyle===url);
    if(mark)mark.before(node);else document.head.append(node);
   }
  });
 }
 function start(){
  if(stage!=='idle')return;
  stage='loading';
  void ready.then(async()=>{
   const api=window.ShopEasyStudio;
   if(!api)throw Error('Storefront unavailable');
   preserved??=new Map(Object.entries(api.views).filter(([page])=>laterViews.includes(page)||page.startsWith('seller-')&&!sellerRoutes.has(page)));
   const styleResults=Promise.allSettled(assets.styles.map(url=>asset(url,'link')));
   try{for(const url of assets.scripts)await asset(url,'script');}
   finally{for(const [page,view] of preserved)api.views[page]=view;}
   if((await styleResults).some(x=>x.status==='rejected'))throw Error('Management styles unavailable');
   if(typeof api.founderStoreInbox!=='function'||typeof api.views.marketplace!=='function'||typeof api.views['admin-subcategories']!=='function')throw Error('Management registration incomplete');
  }).then(()=>{stage='ready';window.ShopEasyStudio?.render();},()=>{stage='failed';window.ShopEasyStudio?.render();});
 }
 const markup=(heading,body)=>'<main class="screen p4-screen has-nav"><div class="p4-heading"><h1>'+heading+'</h1>'+body+'</div></main>';
 const link=(route,title)=>'<button class="btn btn-purple" type="button" data-act="route:'+route+'">'+title+'</button>';
 window.ShopEasyManagementLoader={
  claims:page=>extraRoutes.has(page),
  view(page,state){
   const adminPage=page.startsWith('admin-'),sellerPage=sellerRoutes.has(page);
   if(!adminPage&&!sellerPage&&!marketplaceRoutes.has(page)){
    // Preserve the founder's existing application/category badges on the
    // storefront without blocking any shopper view on management downloads.
    if(accountReady()&&founder(state))start();
    return;
   }
   if((adminPage||sellerPage)&&!accountReady())return markup('იტვირთება','<p role="status">ანგარიში მოწმდება…</p>');
   if(adminPage&&!admin(state))return markup('წვდომა შეზღუდულია','<p>საჭიროა შესაბამისი ადმინისტრატორის ანგარიში.</p>'+link('profile','პროფილი'));
   if(sellerPage&&!state.localUserId)return markup('ჩემი მაღაზია','<p>შედი შენს ანგარიშში.</p>'+link('login','შესვლა'));
   if(stage==='ready')return;
   if(stage==='failed')return markup('გვერდი ვერ ჩაიტვირთა','<p role="alert">მართვის ფაილები ვერ ჩაიტვირთა.</p><button class="btn btn-purple" type="button" data-management-retry>ხელახლა ცდა</button>');
   start();
   return markup('იტვირთება','<p role="status">გვერდი იტვირთება…</p>');
  }
 };
 document.addEventListener('click',e=>{
  if(stage!=='failed'||!e.target.closest?.('[data-management-retry]'))return;
  stage='idle';
  window.ShopEasyStudio?.render();
 });
})();
