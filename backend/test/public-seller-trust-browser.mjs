import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../',import.meta.url);
const html=(await readFile(new URL('index.html',root),'utf8'))
 .replace('<head>','<head><script>window.ShopEasyPublicStore=true;window.ShopEasyCloudBackend=true;window.ShopEasyLocalBackend=true;</script>')
;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:740},reducedMotion:'reduce'});
const fixture='verified-catalog-item';
const product={id:fixture,title:'QA Catalog Item',description:'description',price:15,oldPrice:15,image:'brand-bags.png',images:['brand-bags.png'],
 category:'electronics',categoryId:'electronics',currency:'GBP',stock:20,optionGroups:[],variants:[]};
let trustCalls=0,temporarilyUnavailable=false;
const trust={approved:true,buyerConfirmedDeliveries:17,averageFirstReplyMinutes:45,identityVerified:null,completedOrders:12,liveBuyerConfirmedDeliveries:8,windowDays:90};
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const contentType={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',webmanifest:'application/manifest+json'};
await page.route('https://fixture.invalid/**',async route=>{
 const u=new URL(route.request().url()),path=u.pathname;
 if(path==='/')return route.fulfill({contentType:'text/html',body:html});
 if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'fixture-v1',products:[product],categories:[category]}});
 if(path==='/api/v1/storefront/seller-trust'){
  trustCalls++;assert.equal(route.request().method(),'GET');
  assert.equal(route.request().headers().cookie,undefined);
  if(temporarilyUnavailable)return route.fulfill({status:503,json:{error:'unavailable'}});
  return route.fulfill({json:{trust:u.searchParams.get('productId')===fixture?trust:null}});
 }
 if(path==='/api/v1/categories')return route.fulfill({json:{categories:[category]}});
 if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'not_found'}});
 const ext=path.split('.').at(-1);
 if(!contentType[ext]||!/^\/[a-zA-Z0-9._/-]+$/.test(path)||path.includes('..'))return route.fulfill({status:404});
 try{return route.fulfill({contentType:contentType[ext],body:await readFile(new URL(path.slice(1),root))});}catch{return route.fulfill({status:404});}
});
try{
 await page.goto('https://fixture.invalid/#/detail?id='+fixture);
 const link=page.getByRole('link',{name:/გამყიდველის პროფილი/});
 await link.waitFor();await link.focus();await page.keyboard.press('Enter');
 await page.getByRole('heading',{name:'გამყიდველის პროფილი'}).waitFor();
 await page.getByText('45 წუთი',{exact:false}).waitFor();await page.getByText('17',{exact:true}).waitFor();
 await page.getByText('12',{exact:true}).waitFor();await page.getByText('(67%)',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(trustCalls,1);
 await page.getByRole('button',{name:'უკან დაბრუნება'}).click();await link.waitFor();
 await page.goto('https://fixture.invalid/#/store-trust?productId=missing-item');
 await page.getByText('ამ პროდუქტისთვის გამყიდველის საჯარო პროფილი მიუწვდომელია.').waitFor();
 temporarilyUnavailable=true;
 await page.goto('https://fixture.invalid/#/store-trust?productId=unknown-retry');
 const retry=page.getByRole('button',{name:'ხელახლა ცდა'});
 await retry.waitFor();temporarilyUnavailable=false;await retry.click();
 await page.getByText('ამ პროდუქტისთვის გამყიდველის საჯარო პროფილი მიუწვდომელია.').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('360px real SPA: approved profile, anonymous API, keyboard and back navigation, direct missing/retry handling, no overflow');
}finally{await browser.close();}
