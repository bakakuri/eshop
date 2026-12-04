import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve,extname} from 'node:path';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://test.shop.dev';
const actor='11111111-1111-4111-8111-111111111111',storeId='22222222-2222-4222-8222-222222222222',
 threadId='33333333-3333-4333-8333-333333333333',otherStore='44444444-4444-4444-8444-444444444444';
const user={id:actor,role:'customer',name:'Fixture',email:'buyer@example.invalid'};
const product={id:'fixture-a',title:'Fixture item A',sku:'qa-item-A',category:'fashion',categoryId:'fashion',
 image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:4,price:12.15,currency:'GEL',sellerId:storeId};
const options=[['color','pink']],b={...product,id:'fixture-b',title:'Fixture item B',sku:'qa-item-B',price:18.99,
 optionGroups:[{id:'color',label:'ფერი',values:['pink','white']}]};
const c={...product,id:'fixture-c',title:'Other shop',sellerId:otherStore},
 d={...product,id:'fixture-d',title:'Other currency',currency:'EUR'};
const keyB=b.id+'~variant~'+encodeURIComponent(JSON.stringify(options));
const items=[{...product,quantity:2,selected:[]},{...b,itemId:keyB,variantId:'11',quantity:1,selected:[{groupId:'color',label:'ფერი',valueId:'pink'}]}];
const thread={id:threadId,milestone:'awaiting_payment',items,subtotal:43.29,quote:{currency:'GEL',subtotal:43.29,shippingFee:3.25,total:46.54},
 product:{id:product.id,title:product.title+' + 1',quantity:3,currency:'GEL',price:43.29},
 participants:[{roles:['buyer'],mine:true},{roles:['seller'],mine:false},{roles:['founder'],mine:false}],canReply:true};
const delivered={...thread.product,id:threadId,threadId,milestone:'delivered',items,deliveredAt:'2026-03-01T10:00:00Z'};
const categories=[{id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];const opens=[];
const starts=new Date(Math.ceil(Date.now()/60_000)*60_000+24*60*60_000);
const ends=new Date(starts.getTime()+30*60_000);
const minute=d=>d.toISOString().slice(0,16);
const slot={id:'55555555-5555-4555-8555-555555555555',location:'პიკაპი',address:'თბილისი, პირველი ქუჩა',
 startsAt:starts.toISOString(),endsAt:ends.toISOString()};
let activeActor=user, booking=null, published=false;
const seller={...user,id:storeId,name:'Seller'};
const deliveredRoom={...thread,milestone:'delivered',
 proposal:{sellerConfirmedAt:'2026-12-03',buyerConfirmedAt:'2026-12-03',terms:{city:'თბილისი',method:'კურიერი',conditions:'მოწმდება მისამართი'},quote:thread.quote,items}};
let pathMode='pickup',addressChange=null;
try{
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'UTC'});
 page.setDefaultTimeout(10_000);page.on('pageerror',error=>errors.push(error.message));
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'group-test',products:[product,b,c,d],categories}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user:activeActor}});
   if(path==='/api/v1/marketplace/stores')return route.fulfill({json:{stores:[]}});
   if(path==='/api/v1/seller/status')return route.fulfill({json:{store:{id:storeId,name:'Seller showroom',status:'approved'}}});
   if(path==='/api/v1/account/purchase-shipping-lifecycle'){
    assert.equal(u.searchParams.get('userId'),activeActor.id);assert.equal(u.searchParams.get('thread'),threadId);
    if(req.method()==='POST'){
     const posted=req.postDataJSON();
     if(posted.action==='request_address')addressChange={id:slot.id,address:posted.address,state:'pending'};
     if(posted.action==='accept_address'){assert.equal(posted.id,slot.id);addressChange.state='accepted';}
    }
    return route.fulfill({json:{canRequestAddress:activeActor===user&&!addressChange,canDecideAddress:activeActor===seller&&addressChange?.state==='pending',
     addressChange,acceptedAddress:addressChange?.state==='accepted'?addressChange.address:null,
     parcels:[{id:slot.id,label:'პირველი ამანათი',carrier:'Fixture',tracking:'QA-TRACK',state:'planned'}]}});
   }
   if(path==='/api/v1/account/purchase-pickup'){
    assert.equal(u.searchParams.get('userId'),activeActor.id);
    const action=req.method()==='POST'?req.postDataJSON().action:null,chat=u.searchParams.has('thread');
    if(action==='publish'){const posted=req.postDataJSON();assert.equal(posted.location,slot.location);assert.equal(posted.startsAt,slot.startsAt);assert.equal(posted.endsAt,slot.endsAt);published=true;}
    if(action==='request')booking={...slot,status:'pending'};
    if(action==='confirm')booking={...slot,status:'confirmed'};
    return route.fulfill({json:chat?{booking,canRequest:activeActor===user,canDecide:activeActor===seller,slots:published&&!booking?[slot]:[]}:{slots:published?[slot]:[]}});
   }
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{[product.id]:2,[keyB]:1,[c.id]:1,[d.id]:1},wishes:[]}});
   if(path==='/api/v1/account/orders')return route.fulfill({json:{orders:[],chatOrders:[delivered]}});
   if(path==='/api/v1/account/purchase-chats'){
    if(req.method()==='POST'){
     const body=req.postDataJSON();
     if(body.action==='read')return route.fulfill({json:{unread:0}});
     opens.push(body);return route.fulfill({json:{thread,messages:[]}});
    }
    if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
    if(u.searchParams.has('id'))return route.fulfill({json:{thread:pathMode==='pdf'?deliveredRoom:thread,messages:[]}});
    return route.fulfill({json:{threads:[]}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));
   if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 activeActor=seller;
 await page.goto(host+'/#/seller-store');
 const fold=page.locator('details[data-seller-fold=pickup]');
 await fold.locator('summary').click();
 const admin=fold.locator('[data-pickup-panel]');
 await admin.getByLabel('ადგილის სახელი').fill(slot.location);
 await admin.getByLabel('მისამართი').fill(slot.address);
 await admin.getByLabel('დაწყება').fill(minute(starts));
 await admin.getByLabel('დასრულება').fill(minute(ends));
 await admin.getByRole('button',{name:'დროის გამოქვეყნება'}).click();
 await admin.getByText('შენახულია.').waitFor();
 activeActor=user;
 await page.goto(host+'/#/purchase-chat?id='+threadId);
 await page.reload();
 const pickup=page.locator('[data-pickup-panel]');
 const shipping=page.locator('[data-shipping-lifecycle]');
 await shipping.getByText('QA-TRACK',{exact:false}).waitFor();
 await shipping.getByLabel('ახალი მისამართი მხოლოდ ამ შეკვეთისთვის').fill('ახალი ქუჩა 1');
 await shipping.getByRole('button',{name:'მისამართის შეცვლის მოთხოვნა'}).click();
 await shipping.getByText('განხილვაშია',{exact:false}).waitFor();
 await pickup.getByLabel('გატანის დრო').selectOption(slot.id);
 await pickup.getByRole('button',{name:'დროის მოთხოვნა'}).click();
 await pickup.getByText('ელოდება დადასტურებას').waitFor();
 activeActor=seller;
 await page.reload();
 await shipping.getByRole('button',{name:'მისამართის დადასტურება'}).click();
 await shipping.getByText('მიწოდების შეთანხმებული მისამართი: ახალი ქუჩა 1').waitFor();
 await pickup.getByRole('button',{name:'გატანის დადასტურება'}).click();
 await pickup.getByText('დადასტურებულია').waitFor();
 activeActor=user;pathMode='pdf';
 await page.goto(host+'/#/orders?view=legacy');
 await page.reload();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'PDF შეჯამება'}).click();
 const got=await download;
 assert.match(got.suggestedFilename(),/^EasyShop-order-.*\.pdf$/);
 const file=await got.path();
 const bytes=await readFile(file);assert.equal(bytes.subarray(0,8).toString(),'%PDF-1.4');
 assert.match(execFileSync('pdfinfo',[file],{encoding:'utf8'}),/Pages:\s+1/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('PASS 360px seller publishes pickup, buyer requests, seller confirms, buyer downloads valid grouped PDF');
}finally{await browser.close();}
