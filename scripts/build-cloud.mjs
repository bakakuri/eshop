import {mkdir,readFile,writeFile,copyFile,cp} from 'node:fs/promises';
const out=new URL('../public/',import.meta.url),root=new URL('../',import.meta.url);
await mkdir(out,{recursive:true});
let index=await readFile(new URL('index.html',root),'utf8');
if(process.env.VERCEL_ENV==='production')index=index.replace('<body>','<body><aside role="note" style="padding:8px 12px;text-align:center;background:#fff2ad;color:#35215d;font:600 13px system-ui">საჯარო სატესტო ვერსია · შეკვეთები და გადახდები გამორთულია</aside>');
await writeFile(new URL('index.html',out),index.replace('<head>','<head><script>window.ShopEasyLocalBackend=true;window.ShopEasyCloudBackend=true;</script>'));
for(const file of ['clean-storefront.js','clean-storefront.css','styles.css','app.js','variant-engine.js','studio-media.js','admin-studio.js','commerce-catalog.js','commerce-taxonomy-seed.js','commerce-tree-core.js','commerce-tree-ui.js','commerce-banners.js','manifest.webmanifest','local-auth-ui.js','local-admin-ui.js','local-seller-ui.js','local-finance-ui.js','local-logistics-ui.js','local-marketing-ui.js','local-communication-ui.js','local-b2b-ui.js','local-analytics-ui.js'])await copyFile(new URL(file,root),new URL(file,out));
await cp(new URL('assets/',root),new URL('assets/',out),{recursive:true});
