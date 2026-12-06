import {mkdir,readFile,writeFile,copyFile,cp,rm} from 'node:fs/promises';
const out=new URL('../public/',import.meta.url),root=new URL('../',import.meta.url);
await mkdir(out,{recursive:true});
let index=await readFile(new URL('index.html',root),'utf8');
const production=process.env.VERCEL_ENV==='production';
const management={scripts:[],styles:[]};
const features={
 pilotInfo:{routes:['legal-center'],scripts:[],styles:[]},
 support:{routes:['support','help-center','admin-helpdesk'],scripts:[],styles:[]},
 promotions:{routes:['collection','admin-promotions'],scripts:[],styles:[]},
 sellerOperations:{routes:['shop-operations'],alsoOn:['marketplace-store','purchase-chat'],scripts:[],styles:[]},
 productReviewExtras:{routes:[],alsoOn:['detail','reviews'],scripts:[],styles:[]},
 chatExtras:{routes:['purchase-chat','purchase-chats'],scripts:[],styles:[]},
 detailLayout:{routes:[],requiredOn:['detail'],scripts:[],styles:[]},
 productGuides:{routes:[],requiredOn:['detail','admin-products'],scripts:[],styles:[]},
 deliveryCities:{routes:[],requiredOn:['detail','seller-store','seller-dashboard','admin-dashboard','admin-menu'],scripts:[],styles:[]},
 reviewComplaints:{routes:[],alsoOn:['detail','reviews','notifications','notification-settings'],scripts:[],styles:[]},
 legacyFulfillment:{routes:[],alsoOn:['orders','purchase-chat','seller-store','seller-dashboard'],scripts:[],styles:[]},
 cartLayout:{routes:[],requiredOn:['cart'],scripts:[],styles:[]},
 checkout:{routes:['checkout','checkout-card','stripe-return'],requiredOn:['cart','detail','login','register'],legacyAlways:true,scripts:[],styles:[]},
 sellerTrust:{routes:['store-trust'],alsoOn:['detail'],scripts:[],styles:[]},
 orderPause:{routes:[],requiredOn:['detail','marketplace-store','seller-dashboard','seller-store'],scripts:[],styles:[]},
 orderNotices:{routes:['order-notifications','demo-order-notices','demo-order-queue'],alsoOn:['notifications','notification-settings','admin-dashboard','seller-dashboard','seller-store','orders','demo-orders','demo-seller-orders','demo-admin-orders'],scripts:[],styles:[]},
 community:{routes:['following-stores','product-question-moderation'],requiredOn:['detail','marketplace-store'],scripts:[],styles:[]},
 demoCommerce:{routes:['orders','demo-orders','demo-seller-orders','demo-admin-orders','demo-order'],scripts:[],styles:[]},
 business:{routes:['business-tools','business-logistics','business-warehouses','business-couriers','business-delivery-rates','business-b2b','business-rewards','admin-business-rewards','business-finance','seller-business-finance','admin-business-finance','stripe-finance','seller-stripe-finance','admin-stripe-finance','stripe-store-rewards','seller-stripe-store-rewards','business-reporting','store-rewards','seller-store-rewards'],scripts:[],styles:[]}
};
const businessFiles=['business-tools-ui.js','business-tools.css','business-logistics-ui.js','business-logistics.css','business-b2b-ui.js','business-rewards-ui.js','business-finance-ui.js','stripe-order-finance-ui.js','stripe-store-rewards-ui.js','business-reporting-ui.js','store-rewards-ui.js','store-rewards.css'];
const lazyFiles=new Map([
 ['pilot-info.js','pilotInfo'],['pilot-info.css','pilotInfo'],
 ['product-detail.css','detailLayout'],
 ['product-guides.js','productGuides'],['product-guides.css','productGuides'],
 ['city-delivery-ui.js','deliveryCities'],
 ['review-complaints-ui.js','reviewComplaints'],['review-complaints.css','reviewComplaints'],
 ['purchase-fulfillment-ui.js','legacyFulfillment'],['purchase-fulfillment.css','legacyFulfillment'],
 ['demo-cart-refresh.css','cartLayout'],
 ['checkout-flow.js','checkout'],['checkout-flow.css','checkout'],
 ['seller-trust-ui.js','sellerTrust'],['seller-trust.css','sellerTrust'],
 ['seller-order-pause-ui.js','orderPause'],
 ['demo-order-notices.js','orderNotices'],['demo-order-notices.css','orderNotices'],
 ['storefront-community.js','community'],['storefront-community.css','community'],
 ['seller-operations-ui.js','sellerOperations'],['seller-operations.css','sellerOperations'],
 ['demo-product-reviews.js','productReviewExtras'],['demo-product-reviews.css','productReviewExtras'],
 ['review-votes-ui.js','productReviewExtras'],['review-votes.css','productReviewExtras'],
 ...businessFiles.map(file=>[file,'business']),
 ['demo-commerce-ui.js','demoCommerce'],['demo-commerce.css','demoCommerce'],
 ['support-desk.js','support'],['support-desk.css','support'],
 ['founder-promotions-ui.js','promotions'],['founder-promotions.css','promotions'],
 ['purchase-shipping-lifecycle-ui.js','chatExtras'],['purchase-aftercare-ui.js','chatExtras'],['purchase-aftercare.css','chatExtras']
]);
if(production){
 const js=new Set(['admin-command-center.js','seller-command-center.js','seller-live-revision-ui.js','founder-catalog-ops-ui.js','category-readiness-ui.js','seller-import-ui.js','local-admin-ui.js','local-seller-ui.js','seller-taxonomy-ui.js','seller-offers-ui.js','admin-today-history.js','founder-growth-insights-ui.js']);
 const css=new Set(['command-centers.css','founder-catalog-ops.css','seller-import.css','admin-inbox.css','seller-catalog.css','seller-taxonomy.css','seller-offers.css','founder-growth-insights.css']);
 index=index.replace(/^  <script defer src="([^"]+)"><\/script>\n/gm,(tag,url)=>{
  const file=url.split('?')[0],group=lazyFiles.get(file);
  if(group){features[group].scripts.push('/'+url);return '';}
  if(!js.has(file))return tag;
  management.scripts.push('/'+url);
  return '';
 });
 index=index.replace(/^  <link rel="stylesheet" href="([^"]+)"(?: \/)?>$/gm,(tag,url)=>{
  const file=url.split('?')[0],group=lazyFiles.get(file);
  if(group){features[group].styles.push('/'+url);return '  <meta data-management-style="'+url+'">';}
  if(!css.has(file))return tag;
  management.styles.push('/'+url);
  return '  <meta data-management-style="'+url+'">';
 });
 if(Object.values(features).reduce((sum,g)=>sum+g.scripts.length+g.styles.length,0)!==lazyFiles.size)throw Error('Missing route assets in index.html');
 if(management.scripts.length!==js.size||management.styles.length!==css.size)throw Error('Missing management assets in index.html');
 // The public review surfaces are the moderated verified-purchase feed only.
 features.productReviewExtras.scripts=features.productReviewExtras.scripts.filter(path=>!path.startsWith('/demo-product-reviews.js?'));
 features.productReviewExtras.styles=features.productReviewExtras.styles.filter(path=>!path.startsWith('/demo-product-reviews.css?'));
 index=index.replace(/(<script defer src="app\.js\?[^"]+)(")/,'$1-management$2');
}
if(production)index=index.replace(/^  <script defer src="local-(?:finance|logistics|marketing|b2b|analytics)-ui\.js\?[^"]+"><\/script>\n/gm,'');
// Never publish the standalone payment simulator on Production.
if(production)index=index.replace(/^  <script defer src="demo-payment-ui\.js\?[^"]+"><\/script>\n/gm,'');
index=index.replace(/^  <script defer src="variant-engine[.]js[?][^"]+"><[/]script>$/m, tag=>'  <script defer src="/public-entry.js?v=42.42-same-item-stripe-test-command-centers"></script>\n'+tag);
await writeFile(new URL('index.html',out),index.replace('<head>',`<head><script>window.ShopEasyLocalBackend=true;window.ShopEasyCloudBackend=true;window.ShopEasyIntegratedTrial=${JSON.stringify(production&&process.env.VERCEL==='1')}&&location.hostname==='eshop-five-puce.vercel.app';if(location.hostname==='eshop-five-puce.vercel.app'||${JSON.stringify(production&&process.env.VERCEL==='1')})window.ShopEasyStripeOrdersOnly=true;window.ShopEasyPublicStore=${JSON.stringify(production)}||location.hostname==='eshop-five-puce.vercel.app';${production?'window.ShopEasyManagementAssets='+JSON.stringify(management)+';window.ShopEasyFeatureAssets='+JSON.stringify(features)+';if(location.protocol!=="file:"){window.ShopEasyInitialCatalogRequest=fetch("/data.json?catalogPage=1",{cache:"no-store",signal:AbortSignal.timeout?.(12000)});window.ShopEasyInitialCatalogRequest.catch(()=>{});}':''}</script>`));
for(const file of ['admin-command-center.js','seller-command-center.js','command-centers.css','demo-product-reviews.js','demo-product-reviews.css','demo-cart-refresh.css','demo-order-notices.js','demo-order-notices.css','checkout-flow.js','checkout-flow.css','review-votes-ui.js','review-votes.css','review-complaints-ui.js','review-complaints.css','purchase-shipping-lifecycle-ui.js','seller-live-revision-ui.js','storefront-accessibility.js','storefront-accessibility.css','seller-order-pause-ui.js','category-readiness-ui.js','seller-import-ui.js','seller-import.css','admin-today-history.js','storefront-search.css','storefront-search.js','catalog-upgrades.css','seller-trust.css','storefront-signals.css','catalog-upgrades.js','city-delivery-ui.js','seller-trust-ui.js','storefront-signals.js','purchase-worklists-ui.js','purchase-worklists.css','storefront-engagement.js','storefront-engagement.css','public-entry.js','seller-offers.css','seller-offers-ui.js','seller-taxonomy.css','seller-taxonomy-ui.js','account-panels.css','catalog-filters.css','product-detail.css','mobile-nav.css','homepage-categories.css','admin-inbox.css','purchase-chat.css','purchase-chat-ui.js','seller-catalog.css','support-desk.css','support-desk.js','public-account-ui.js','clean-storefront.js','clean-storefront.css','styles.css','app.js','variant-engine.js','studio-media.js','admin-studio.js','commerce-catalog.js','commerce-taxonomy-seed.js','commerce-tree-core.js','commerce-tree-ui.js','commerce-banners.js','manifest.webmanifest','local-auth-ui.js','local-admin-ui.js','local-seller-ui.js','local-finance-ui.js','local-logistics-ui.js','local-marketing-ui.js','local-communication-ui.js','local-b2b-ui.js','local-analytics-ui.js','purchase-fulfillment.css','purchase-fulfillment-ui.js','product-guides.css','product-guides.js','founder-catalog-ops-ui.js','founder-catalog-ops.css','founder-growth-insights-ui.js','founder-growth-insights.css','storefront-community.js','storefront-community.css','founder-promotions.css','founder-promotions-ui.js','purchase-aftercare-ui.js','purchase-aftercare.css','seller-operations-ui.js','seller-operations.css'])await copyFile(new URL(file,root),new URL(file,out));
for(const file of [...businessFiles,'pilot-info.js','pilot-info.css','demo-commerce-ui.js','demo-commerce.css','marketplace-growth-ui.js','marketplace-growth.css','offline-catalog.html','offline-catalog.js'])await copyFile(new URL(file,root),new URL(file,out));
for(const file of ['model-catalog.html','model-catalog.js','model-catalog.css','model-catalog-electronics.json'])await copyFile(new URL(file,root),new URL(file,out));
if(!production)await copyFile(new URL('demo-payment-ui.js',root),new URL('demo-payment-ui.js',out));
else await rm(new URL('demo-payment-ui.js',out),{force:true});
await copyFile(new URL('sw-public-offline.js',root),new URL('sw.js',out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true});

// Fail closed if new frontend controls reference a missing asset or expose a private source.
if(production)await import("./verify-cloud-assets.mjs");
