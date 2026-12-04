import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../',import.meta.url), app=new URL('public/',root);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const product={id:'fixture-widget',title:'ქართული პროდუქტი',titleEn:'English Widget',sku:'widget',category:'fashion',categoryId:'fashion',
 image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:10,price:75,currency:'GEL',sellerId:'9e2562ea-e208-4c8d-8635-2d21df746186'};
const user={id:'aaa4562e-e208-4c8d-8635-2d21df746196',name:'Buyer'}, config={negotiate:true,wholesale:true,tierQty:3,tierMinor:6500,titleEn:product.titleEn,currency:'GEL',canAsk:true};
const posts=[], pageErrors=[], capturedCookies=[];
let inquiries=[], cart={}, privateApiCount=0, fixtureNetworkDown=false;
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const server=createServer(async(req,res)=>{
 // Some Chromium builds emulate offline only in the page target, leaving
 // the service worker's own fetches online. Drop the test connection too.
 if(fixtureNetworkDown){req.socket.destroy();return;}
 const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname,q=url.searchParams;
 const send=(code,type,data,headers={})=>{res.writeHead(code,{'Content-Type':type,...headers});res.end(data);};
 const json=(data,status=200)=>send(status,'application/json',JSON.stringify(data),{'Cache-Control':'no-store'});
 const category={id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'brand-bags.png',enabled:true,position:0};
 if(p==='/data.json')return json({localBackend:true,version:'growth-fixture',products:[product],categories:[category]});
 if(p==='/api/v1/categories')return json({categories:[category]});
 if(p==='/api/v1/auth/me'){privateApiCount++;return json({user});}
 if(p==='/api/v1/account/commerce'){
  if(req.method==='POST'){let b='';for await(const c of req)b+=c;const j=JSON.parse(b);if(j.action==='add')cart[j.key]=(cart[j.key]||0)+j.quantity;}
  return json({cart,wishes:[]});
 }
 if(p==='/api/v1/storefront/growth'){
  if(req.method==='POST'){let b='';for await(const c of req)b+=c;const j=JSON.parse(b);posts.push(j);
   if(j.action==='submit')inquiries=[{kind:j.kind,status:'pending',quantity:j.quantity,offerMinor:j.offerMinor,currency:'GEL'}];
   return json({ok:true});
  }
  if(q.get('view')==='product')return json({...config,inquiries});
  if(q.get('view')==='threshold')return json({thresholds:[{city:'თბილისი',currency:'GEL',minimumMinor:10_000}]});
  if(q.get('view')==='showcases')return json({showcases:[{id:product.sellerId,name:'Fixture store',theme:'A showcase',sponsored:true,product:product.id}]});
  if(q.get('view')==='seller')return json({products:[{...product,...config}],inquiries:[],thresholds:[]});
 }
 if(p.startsWith('/products/')||p==='/categories'){
  capturedCookies.push(req.headers.cookie);
  if(p==='/products/no-header')return send(200,'text/html','<!doctype html><h1>UNMARKED</h1>',{'Cache-Control':'private, no-store'});
  return send(200,'text/html','<!doctype html><html><body><h1>Public fixture page</h1><a href="/">Shop</a></body></html>',{'X-EasyShop-Offline-Public':'1'});
 }
 if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
 if(!/^\/[A-Za-z0-9._/-]*$/.test(p)||p.includes('..'))return send(400,'text/plain','Invalid');
 const name=p==='/'?'index.html':p.slice(1);
 try{
  let b=await readFile(new URL(name,app));
  if(name==='index.html')b=Buffer.from(b.toString().replace('<head>','<head><script>window.ShopEasyPublicStore=true</script>').replace('window.ShopEasyPublicStore=false||','window.ShopEasyPublicStore=true||'));
  return send(200,mime[name.split('.').at(-1)]||'application/octet-stream',b);
 }catch{return send(404,'text/plain','Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const host='http://127.0.0.1:'+server.address().port;
try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',isMobile:true,hasTouch:true});
 const page=await ctx.newPage();page.setDefaultTimeout(10_000);page.on('pageerror',err=>pageErrors.push(err.message));
 await ctx.addCookies([{name:'fixtureSession',value:'never-cache',url:host}]);
 await page.goto(host+'/#/home');
 await page.getByText('სპონსორირებული',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-eg-lang]').count(),0);
 await page.getByRole('button',{name:'ყველა პროდუქტი'}).click();
 await page.getByText('კატალოგის პარამეტრები',{exact:true}).click();
 await page.getByRole('button',{name:'კატალოგის სათაურები: ქართული'}).click();
 await page.getByRole('heading',{name:product.titleEn,exact:true}).waitFor();
 await page.goto(host+'/#/home');
 await page.getByRole('link',{name:'პროდუქტის ნახვა →'}).click();
 await page.getByText('ფასის მოლაპარაკება',{exact:true}).click();
 await page.getByLabel('შეთავაზებული ერთეულის ფასი (GEL)').fill('71,25');
 await page.getByRole('button',{name:'გაგზავნა',exact:true}).first().click();
 await page.getByText('ფასის მოლაპარაკება: განხილვის მოლოდინში · 1', {exact:false}).waitFor();
 assert.deepEqual(posts.map(p=>p.action),['track_open','submit']);
 assert.equal(posts[1].offerMinor,7125);
 await page.getByRole('button',{name:'კალათაში დამატება',exact:true}).click();
 await page.goto(host+'/#/cart');
 await page.getByText('უფასო მიწოდების ზღვრები').waitFor();
 assert.match(await page.getByText('დარჩა',{exact:false}).innerText(),/25/);
 await page.getByRole('button',{name:'კალათა ერთხელ შემახსენე'}).click();
 await page.evaluate(()=>localStorage.setItem('easyshop-growth-reminder-at',String(Date.now()-21*60000)));
 await page.goto(host+'/#/home');await page.getByText('კალათაში ნივთები დაგრჩა',{exact:true}).waitFor();
 await page.getByRole('button',{name:'დახურვა',exact:true}).click();
 assert.equal(await page.getByText('კალათაში ნივთები დაგრჩა',{exact:true}).count(),0);
 await page.goto(host+'/#/growth-seller');
 await page.getByText('გაყიდვების დამატებითი ხელსაწყოები',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await page.waitForFunction(async id=>!!(await caches.match('/products/'+id,{cacheName:'easyshop-offline-catalog-v1'})),product.id);
 await page.goto(host+'/products/no-header');await page.getByText('UNMARKED').waitFor();
 assert.deepEqual(capturedCookies,[undefined,undefined]);
 const manifest=await (await page.request.get(host+'/manifest.webmanifest')).json();
 assert.equal(manifest.display,'standalone');assert.deepEqual(manifest.icons.map(x=>x.sizes),['192x192','512x512']);
 fixtureNetworkDown=true;await ctx.setOffline(true);
 await page.goto(host+'/products/'+product.id);await page.getByText('კავშირის გარეშე',{exact:false}).waitFor();
 await page.goto(host+'/products/no-header');await page.getByText('ბოლო ნანახი საჯარო გვერდები').waitFor();
 await page.getByRole('link',{name:'Public fixture page'}).waitFor();
 assert.equal(await page.getByText('UNMARKED').count(),0);
 await page.goto(host+'/#/purchase-chat?id='+user.id);await page.getByText('ბოლო ნანახი საჯარო გვერდები').waitFor();
 const count=privateApiCount;
 assert.equal(await page.evaluate(()=>fetch('/api/v1/auth/me').then(()=>false,()=>true)),true);
 assert.equal(privateApiCount,count);
 assert.deepEqual(await page.evaluate(async ()=>(await (await caches.open('easyshop-offline-catalog-v1')).keys()).map(x=>new URL(x.url).pathname)),['/products/'+product.id]);
 assert.deepEqual(pageErrors,[]);
 console.log('PASS 360px growth interactions: negotiation, GEL cart/threshold, single dismissable reminder, language, sponsored link; credential-free PWA allowlist, fallback, private route/API isolation.');
}finally{
 await browser.close();await new Promise(r=>server.close(r));
}
