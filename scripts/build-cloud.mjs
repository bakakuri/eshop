import {mkdir,readFile,writeFile,copyFile,cp} from 'node:fs/promises';
const out=new URL('../public/',import.meta.url),root=new URL('../',import.meta.url);
await mkdir(out,{recursive:true});
let index=await readFile(new URL('index.html',root),'utf8');
if(process.env.VERCEL_ENV==='production')index=index.replace(/^  <script defer src="local-(?:finance|logistics|marketing|b2b|analytics)-ui\.js\?[^"]+"><\/script>\n/gm,'');
await writeFile(new URL('index.html',out),index.replace('<head>',`<head><script>window.ShopEasyLocalBackend=true;window.ShopEasyCloudBackend=true;window.ShopEasyPublicStore=${JSON.stringify(process.env.VERCEL_ENV==='production')}||location.hostname==='eshop-five-puce.vercel.app';</script>`));
for(const file of ['account-panels.css','catalog-filters.css','mobile-nav.css','homepage-categories.css','admin-inbox.css','purchase-chat.css','purchase-chat-ui.js','seller-catalog.css','support-desk.css','support-desk.js','public-account-ui.js','clean-storefront.js','clean-storefront.css','styles.css','app.js','variant-engine.js','studio-media.js','admin-studio.js','commerce-catalog.js','commerce-taxonomy-seed.js','commerce-tree-core.js','commerce-tree-ui.js','commerce-banners.js','manifest.webmanifest','local-auth-ui.js','local-admin-ui.js','local-seller-ui.js','local-finance-ui.js','local-logistics-ui.js','local-marketing-ui.js','local-communication-ui.js','local-b2b-ui.js','local-analytics-ui.js'])await copyFile(new URL(file,root),new URL(file,out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true});
