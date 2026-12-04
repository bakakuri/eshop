import {mkdir,readFile,writeFile,copyFile,cp} from 'node:fs/promises';
const out=new URL('../public/',import.meta.url),root=new URL('../',import.meta.url);
await mkdir(out,{recursive:true});
let index=await readFile(new URL('index.html',root),'utf8');
const production=process.env.VERCEL_ENV==='production';
const management={scripts:[],styles:[]};
if(production){
 const js=new Set(['seller-live-revision-ui.js','founder-catalog-ops-ui.js','category-readiness-ui.js','seller-import-ui.js','local-admin-ui.js','local-seller-ui.js','seller-taxonomy-ui.js','seller-offers-ui.js','admin-today-history.js','founder-growth-insights-ui.js']);
 const css=new Set(['founder-catalog-ops.css','seller-import.css','admin-inbox.css','seller-catalog.css','seller-taxonomy.css','seller-offers.css','founder-growth-insights.css']);
 index=index.replace(/^  <script defer src="([^"]+)"><\/script>\n/gm,(tag,url)=>{
  if(!js.has(url.split('?')[0]))return tag;
  management.scripts.push('/'+url);
  return '';
 });
 index=index.replace(/^  <link rel="stylesheet" href="([^"]+)" \/>$/gm,(tag,url)=>{
  if(!css.has(url.split('?')[0]))return tag;
  management.styles.push('/'+url);
  return '  <meta data-management-style="'+url+'">';
 });
 if(management.scripts.length!==js.size||management.styles.length!==css.size)throw Error('Missing management assets in index.html');
 index=index.replace(/(<script defer src="app\.js\?[^"]+)(")/,'$1-management$2');
}
if(production)index=index.replace(/^  <script defer src="local-(?:finance|logistics|marketing|b2b|analytics)-ui\.js\?[^"]+"><\/script>\n/gm,'');
index=index.replace('  <script defer src="variant-engine.js?v=3"></script>', '  <script defer src="/public-entry.js?v=42.8-fifty-pwa"></script>\n  <script defer src="variant-engine.js?v=3"></script>');
await writeFile(new URL('index.html',out),index.replace('<head>',`<head><script>window.ShopEasyLocalBackend=true;window.ShopEasyCloudBackend=true;window.ShopEasyPublicStore=${JSON.stringify(production)}||location.hostname==='eshop-five-puce.vercel.app';${production?'window.ShopEasyManagementAssets='+JSON.stringify(management)+';':''}</script>`));
for(const file of ['purchase-shipping-lifecycle-ui.js','seller-live-revision-ui.js','storefront-accessibility.js','storefront-accessibility.css','seller-order-pause-ui.js','category-readiness-ui.js','seller-import-ui.js','seller-import.css','admin-today-history.js','storefront-search.css','storefront-search.js','catalog-upgrades.css','seller-trust.css','storefront-signals.css','catalog-upgrades.js','city-delivery-ui.js','seller-trust-ui.js','storefront-signals.js','purchase-worklists-ui.js','purchase-worklists.css','storefront-engagement.js','storefront-engagement.css','public-entry.js','seller-offers.css','seller-offers-ui.js','seller-taxonomy.css','seller-taxonomy-ui.js','account-panels.css','catalog-filters.css','mobile-nav.css','homepage-categories.css','admin-inbox.css','purchase-chat.css','purchase-chat-ui.js','seller-catalog.css','support-desk.css','support-desk.js','public-account-ui.js','clean-storefront.js','clean-storefront.css','styles.css','app.js','variant-engine.js','studio-media.js','admin-studio.js','commerce-catalog.js','commerce-taxonomy-seed.js','commerce-tree-core.js','commerce-tree-ui.js','commerce-banners.js','manifest.webmanifest','local-auth-ui.js','local-admin-ui.js','local-seller-ui.js','local-finance-ui.js','local-logistics-ui.js','local-marketing-ui.js','local-communication-ui.js','local-b2b-ui.js','local-analytics-ui.js','purchase-fulfillment.css','purchase-fulfillment-ui.js','product-guides.css','product-guides.js','founder-catalog-ops-ui.js','founder-catalog-ops.css','founder-growth-insights-ui.js','founder-growth-insights.css','storefront-community.js','storefront-community.css','founder-promotions.css','founder-promotions-ui.js','purchase-aftercare-ui.js','purchase-aftercare.css','seller-operations-ui.js','seller-operations.css'])await copyFile(new URL(file,root),new URL(file,out));
for(const file of ['marketplace-growth-ui.js','marketplace-growth.css','offline-catalog.html','offline-catalog.js'])await copyFile(new URL(file,root),new URL(file,out));
await copyFile(new URL('sw-public-offline.js',root),new URL('sw.js',out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true});

// Fail closed if new frontend controls reference a missing asset or expose a private source.
if(production)await import("./verify-cloud-assets.mjs");
