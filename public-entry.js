(() => {
 'use strict';
 if (!window.ShopEasyPublicStore) return;
 // Send only selected public SKU/options and quantities to the isolated test provider.
 // Hide the link conservatively on the provider's announced expiration date.
 if(location.hostname==='eshop-five-puce.vercel.app'&&window.ShopEasyStripeOrdersOnly===true&&
    Date.now()<Date.parse('2026-12-12T00:00:00Z')){
  window.ShopEasyTrialCheckout='https://easyshop-stripe-sandbox.vercel.app/api/v1/storefront/test-payment';
 }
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
 // The worker is optional. It claims the storefront without reloading open pages.
 window.addEventListener('load',()=>{
  try{navigator.serviceWorker?.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});}catch{}
 },{once:true});
})();

// The storefront and its authentication stay eager. The management workspace
// is an optional dependency and never determines server-side authorization.
(() => {
 'use strict';
 const assets=window.ShopEasyManagementAssets;
 const groups=window.ShopEasyFeatureAssets||{};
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
 const routeGroups=new Map(Object.entries(groups).flatMap(([name,value])=>value.routes.map(route=>[route,name])));
 const featureStage=new Map();
 // Route hooks that generate markup must settle before the page is painted.
 // A page may need several independent groups in addition to its view owner.
 // The retired flow (and any separate Stripe Sandbox) can start checkout
 // from product cards anywhere. Keep that compatibility without making the
 // main site, where cards open details instead, pay the startup cost.
 const quickCheckout=window.ShopEasyStripeOrdersOnly!==true||window.ShopEasyStripeSandbox===true;
 const requirements=page=>Object.entries(groups).filter(([,group])=>
  group.requiredOn?.includes(page)||(group.legacyAlways===true&&quickCheckout)).map(([name])=>name);
 const failedFor=page=>[routeGroups.get(page),...requirements(page)].find(name=>featureStage.get(name)==='failed');
 function startFeature(name){
  if(featureStage.has(name))return;
  featureStage.set(name,'loading');
  const group=groups[name];
  void ready.then(async()=>{
   await Promise.all([...group.styles.map(url=>asset(url,'link')),...group.scripts.map(url=>asset(url,'script'))]);
   if(!group.routes.every(page=>typeof window.ShopEasyStudio?.views[page]==='function'))throw Error('Feature routes unavailable');
  }).then(()=>featureStage.set(name,'ready'),()=>featureStage.set(name,'failed')).then(()=>{
   const page=window.ShopEasyStudio?.state.page;
   // Store hours use a render-time hook; reply templates hydrate in place so
   // arrival cannot replace the buyer/seller's active chat composer.
   if(routeGroups.get(page)===name||requirements(page).includes(name)||(name==='sellerOperations'&&page==='marketplace-store'&&featureStage.get(name)==='ready'))window.ShopEasyStudio.render();
  });
 }
 window.ShopEasyRouteFeatures={
  claims:page=>routeGroups.has(page),
  view(page){
   for(const [name,group] of Object.entries(groups))if(group.alsoOn?.includes(page))startFeature(name);
   const required=requirements(page);
   if(required.some(name=>featureStage.get(name)==='failed'))return featureFailure();
   for(const name of required)startFeature(name);
   if(required.some(name=>featureStage.get(name)!=='ready'))return markup('იტვირთება','<p role="status">გვერდი იტვირთება…</p>');
   const name=routeGroups.get(page);
   if(!name)return;
   const status=featureStage.get(name);
   if(status==='ready')return;
   if(status==='failed')return featureFailure();
   startFeature(name);
   // Chat itself is already eager to handle the Buy CTA and login redirect;
   // only its supplemental sections wait until the chat is actually opened.
   if(name==='chatExtras')return;
   return markup('იტვირთება','<p role="status">გვერდი იტვირთება…</p>');
  }
 };
 document.addEventListener('click',e=>{
  if(!e.target.closest?.('[data-feature-retry]'))return;
  const name=failedFor(window.ShopEasyStudio?.state.page);
  if(featureStage.get(name)!=='failed')return;
  featureStage.delete(name);
  window.ShopEasyStudio?.render();
 });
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
   if((window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true)&&
      (typeof window.ShopEasyAdminCommandCenter?.render!=='function'||typeof window.ShopEasySellerCommandCenter?.render!=='function'))throw Error('Order workspace registration incomplete');
  }).then(()=>{stage='ready';window.ShopEasyStudio?.render();},()=>{stage='failed';window.ShopEasyStudio?.render();});
 }
 const markup=(heading,body)=>'<main class="screen p4-screen has-nav"><div class="p4-heading"><h1>'+heading+'</h1>'+body+'</div></main>';
 const featureFailure=()=>markup('გვერდი ვერ ჩაიტვირთა','<p role="alert">საჭირო ფაილების ჩატვირთვა ვერ მოხერხდა.</p><button class="btn btn-purple" type="button" data-feature-retry>ხელახლა ცდა</button>');
 const link=(route,title)=>'<button class="btn btn-purple" type="button" data-act="route:'+route+'">'+title+'</button>';
 window.ShopEasyManagementLoader={
  claims:page=>extraRoutes.has(page),
  view(page,state){
   const adminPage=page.startsWith('admin-'),sellerPage=sellerRoutes.has(page);
   if(!adminPage&&!sellerPage&&!marketplaceRoutes.has(page)){
    // Preserve the founder's existing application/category badges on the
    // storefront without blocking any shopper view on management downloads.
    if(accountReady()&&founder(state)&&['profile','notifications','notification-settings'].includes(page))start();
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
