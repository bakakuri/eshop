import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve('public'),host='https://test.shop.dev';
const store='9e2562ea-e208-4c8d-8635-2d21df746186',actor='52ad623e-b73c-4f4a-af09-9bad748be2e3';
const product={id:'fixture-shoes',title:'Fixture shoes',sku:'shoe-fixture',category:'fashion',categoryId:'fashion',
 image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:4,price:75,currency:'GEL',sellerId:store};
const category={id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0};
let paused=false,mutations=0,browser;
const errors=[];
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.route(host+'/**',async route=>{
  try{
   const request=route.request(),u=new URL(request.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'readable-fixture',products:[product],categories:[category]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[category]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user:{id:actor,role:'customer',name:'Fixture seller'}}});
   if(path==='/api/v1/seller/status')return route.fulfill({json:{store:{id:store,name:'Fixture store',status:'approved'}}});
   if(path==='/api/v1/seller/order-pause'){
    if(request.method()==='POST'){paused=request.postDataJSON().paused;mutations++;}
    return route.fulfill({json:{paused}});
   }
   if(path==='/api/v1/marketplace/order-availability'){
    assert.equal(u.searchParams.get('store'),store);return route.fulfill({json:{acceptsOrders:!paused}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));
   if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(e){if(e.code!=='ENOENT')errors.push(e.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/profile');
 for(const name of ['დიდი ტექსტი და ღილაკები','მაღალი კონტრასტი','ნაკლები მოძრაობა'])await page.getByRole('checkbox',{name}).check();
 await page.reload();
 await page.getByRole('checkbox',{name:'დიდი ტექსტი და ღილაკები'}).waitFor();
 assert.equal(await page.getByRole('checkbox',{name:'დიდი ტექსტი და ღილაკები'}).isChecked(),true);
 assert.equal(await page.locator('html').evaluate(x=>['large','contrast','motion'].every(k=>x.classList.contains('se-a11y-'+k))),true);
 assert.ok(await page.locator('.ref-profile-links button').first().evaluate(x=>x.offsetHeight>=44));
 assert.equal(await page.locator('.ref-profile-links button b').first().evaluate(x=>parseFloat(getComputedStyle(x).fontSize)>=16),true);
 await page.goto(host+'/#/seller-dashboard');
 await page.getByRole('button',{name:'ახალი შეკვეთების პაუზა'}).click();
 await page.getByText('ახალი შეკვეთები შეჩერებულია.',{exact:true}).waitFor();
 assert.equal(mutations,1);
 await page.goto(host+'/#/detail?id='+product.id);
 await page.getByText('მაღაზია დროებით არ იღებს ახალ შეკვეთებს.',{exact:false}).first().waitFor();
 assert.ok(await page.getByAltText('Fixture shoes',{exact:false}).count());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.goto(host+'/#/seller-dashboard');
 await page.getByRole('button',{name:'შეკვეთების ხელახლა ჩართვა'}).click();
 await page.getByText('მაღაზია იღებს ახალ შეკვეთებს.',{exact:true}).waitFor();
 assert.equal(mutations,2);
 assert.deepEqual(errors,[]);
 console.log('360px readability sizing and persistence, seller pause/resume, public notice and product alt text PASS');
}finally{await browser?.close();}
