import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {createHash} from 'node:crypto';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://seller-offers.test';
const actor='11111111-1111-4111-8111-111111111111',storeId='22222222-2222-4222-8222-222222222222';
const owner={id:actor,founder:true,name:'Fixture owner',email:'founder@example.invalid'},seller={id:storeId,founder:false,name:'Fixture seller',email:'seller@example.invalid'};
const png=await readFile(root+'/assets/img/brand-bags.png');
const hash=createHash('sha256').update(png).digest('hex'),imagePath='media/'+hash+'.png';
const fixtureTime=Date.UTC(2035,5,12,10),ends=fixtureTime+60*60*1000;
let now=fixtureTime,media=[],offers=[],nextOffer=0;
const errors=[],mutations=[],adminRequests=[];
const active=o=>o.enabled&&(!o.startsAt||Date.parse(o.startsAt)<=now)&&(!o.endsAt||Date.parse(o.endsAt)>now);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const bind=async(page,user)=>{
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'seller-offers-fixture',products:[],categories:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/orders')return route.fulfill({json:{orders:[],chatOrders:[]}});
   if(path==='/api/v1/seller/status')return route.fulfill({json:{store:{id:storeId,status:'approved',name:'Fixture seller'}}});
   if(path==='/api/v1/seller/offers')return route.fulfill({json:{offers:offers.filter(active).map(({id,title,body,cta,theme,image})=>({id,title,body,cta,theme,image}))}});
   if(path==='/api/v1/admin'){
    assert.equal(user,owner);
    if(req.method()==='POST'){
     const posted=req.postDataJSON();
     assert.equal(posted.userId,actor);assert.equal(posted.entity,'media');assert.equal(posted.action,'upload');
     assert.equal(posted.data.filename,'seller-offer.png');assert.deepEqual(Buffer.from(posted.data.base64,'base64'),png);
     media=[{hash,path:imagePath,filename:'seller-offer.png',width:100,height:100,bytes:png.length,archived:false}];
     mutations.push('upload');
    }
    return route.fulfill({json:{categories:[],brands:[],products:[],sellers:[],orders:[],users:[],media}});
   }
   if(path==='/api/v1/admin/seller-offers'){
    adminRequests.push(user.id);assert.equal(user,owner);
    if(req.method()==='POST'){
     const {action,id,enabled,offer}=req.postDataJSON();mutations.push(action);
     if(action==='save'){
      assert.equal(offer.imageHash,hash);
      const entry={...offer,image:imagePath,id:offer.id||'10000000-1000-4000-8000-'+String(++nextOffer).padStart(12,'0')};
      if(offer.id)offers=offers.map(o=>o.id===offer.id?entry:o);else offers.push(entry);
     }else{
      assert.equal(action,'toggle');
      assert.ok(offers.some(o=>o.id===id));offers=offers.map(o=>o.id===id?{...o,enabled}:o);
     }
    }
    return route.fulfill({json:{offers,media,serverNow:new Date(now).toISOString()}});
   }
   if(path==='/assets/img/'+imagePath)return route.fulfill({contentType:'image/png',body:png});
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({contentType:type,body});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
};
try{
 const config={viewport:{width:360,height:800},timezoneId:'UTC',reducedMotion:'reduce'};
 const admin=await browser.newPage(config),view=await browser.newPage(config);
 await bind(admin,owner);await bind(view,seller);
 await admin.goto(host+'/#/admin-media');
 const upload=admin.locator('#localMediaForm');
 await upload.locator('input[type=file]').setInputFiles({name:'seller-offer.png',mimeType:'image/png',buffer:png});
 await upload.getByRole('button',{name:'ატვირთვა',exact:true}).click();
 await admin.getByText('seller-offer.png',{exact:true}).waitFor();
 await admin.goto(host+'/#/admin-seller-offers');
 await admin.getByRole('button',{name:'ახალი შეთავაზება',exact:true}).click();
 const form=admin.locator('#seSellerOfferForm');
 const title='Fixture seller promo';
 await form.locator('[name=title]').fill(title);
 await form.locator('[name=body]').fill('Fixture promo description');
 await form.locator('[name=imageHash]').selectOption(hash);
 await form.locator('[name=endsAt]').fill(new Date(ends).toISOString().slice(0,16));
 await form.locator('[name=enabled]').uncheck();
 await form.getByRole('button',{name:'შენახვა',exact:true}).click();
 const row=admin.locator('.se-offer-admin-row').filter({hasText:title});
 await row.getByText('შეჩერებული',{exact:true}).waitFor();
 assert.equal(await row.locator('img').getAttribute('src'),'/assets/img/'+imagePath);
 // A saved paused banner previews in admin, but is not exposed to the seller.
 const promo=view.locator('.se-seller-offers').getByRole('heading',{name:title});
 const sellerRead=view.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/seller/offers');
 await view.goto(host+'/#/seller-store');
 assert.deepEqual((await (await sellerRead).json()).offers,[]);
 await view.locator('.se-seller-offer-notice').waitFor({state:'hidden'});
 assert.equal(await promo.count(),0);
 await row.getByRole('button',{name:'ჩართვა',exact:true}).click();
 await row.getByText('აქტიური',{exact:true}).waitFor();
 await view.reload();await promo.waitFor();
 assert.equal(await promo.locator('xpath=ancestor::article').locator('img').getAttribute('src'),'/assets/img/'+imagePath);
 await row.getByRole('button',{name:'შეჩერება',exact:true}).click();
 await row.getByText('შეჩერებული',{exact:true}).waitFor();
 await row.getByRole('button',{name:'ჩართვა',exact:true}).click();
 await row.getByText('აქტიური',{exact:true}).waitFor();
 now=ends+60_000;
 await admin.getByRole('button',{name:'განახლება',exact:true}).click();
 const historic=admin.locator('.se-offer-history').getByText(title,{exact:true});
 await historic.waitFor();
 const expiredRead=view.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/seller/offers');
 await view.reload();assert.deepEqual((await (await expiredRead).json()).offers,[]);
 await view.locator('.se-seller-offer-notice').waitFor({state:'hidden'});assert.equal(await promo.count(),0);
 await admin.locator('.se-offer-history').getByRole('button',{name:'თავიდან გაშვება'}).click();
 assert.equal(await form.locator('[name=endsAt]').inputValue(),'');
 assert.equal(await form.locator('[name=imageHash]').inputValue(),hash);
 await form.getByRole('button',{name:'შენახვა',exact:true}).click();
 await row.getByText('აქტიური',{exact:true}).waitFor();await historic.waitFor();
 await view.reload();await promo.waitFor();
 await view.goto(host+'/#/admin-seller-offers');
 await view.getByRole('heading',{name:'წვდომა შეზღუდულია',exact:true}).waitFor();
 assert.equal(await view.locator('#seSellerOfferForm').count(),0);
 assert.ok(adminRequests.length>0&&adminRequests.every(id=>id===actor));
 assert.deepEqual(mutations,['upload','save','toggle','toggle','toggle','save']);
 assert.deepEqual(errors,[]);
 console.log('PASS 360px founder uploads and previews a store banner, toggles it, expires and restores it from history; approved seller only sees published banners.');
}finally{await browser.close();}
