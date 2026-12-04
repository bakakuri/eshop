import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
const errors=[];const opens=[];const checkoutToken='a'.repeat(64),checkouts=[];
try{
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(10_000);page.on('pageerror',error=>errors.push(error.message));
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'group-test',products:[product,b,c,d],categories}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{[product.id]:2,[keyB]:1,[c.id]:1,[d.id]:1},wishes:[]}});
   if(path==='/api/v1/account/orders')return route.fulfill({json:{orders:[],chatOrders:[delivered]}});
   if(path==='/api/v1/account/purchase-chats'){
    if(req.method()==='POST'){
     const body=req.postDataJSON();
     if(body.action==='read')return route.fulfill({json:{unread:0}});
     if(body.action==='checkout_preview'){
      if(body.items.length===1)return route.fulfill({json:{lines:[{id:product.id,title:product.title,image:product.image,quantity:1,unitMinor:1215,selected:[]}],currency:'GEL',totalMinor:1215,orderable:false,demoOnly:true,token:checkoutToken}});
      checkouts.push(body);
      return route.fulfill({json:{lines:[{id:product.id,title:product.title,image:product.image,quantity:2,unitMinor:1215,selected:[]},{id:b.id,title:b.title,image:b.image,quantity:1,unitMinor:1899,selected:[{label:'ფერი',valueId:'pink'}]}],currency:'GEL',totalMinor:4329,orderable:true,demoOnly:false,token:checkoutToken}});
     }
     opens.push(body);return route.fulfill({json:{thread,messages:[]}});
    }
    if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
    if(u.searchParams.has('id'))return route.fulfill({json:{thread,messages:[]}});
    return route.fulfill({json:{threads:[]}});
   }
   if(path==='/api/v1/account/demo-payment')return route.fulfill({json:{mode:'demo',scenarios:[]}});
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));
   if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/home');
 await page.getByRole('button',{name:'შეიძინე: Fixture item A',exact:true}).first().click();
 await page.waitForURL('**/#/checkout');
 await page.getByText('ეს სატესტო პროდუქტია და რეალურ შეკვეთად არ იგზავნება.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'შეკვეთის მოთხოვნის გაგზავნა'}).count(),0);
 assert.equal(opens.length,0);
 await page.goto(host+'/#/cart');
 const group=page.locator('[data-act="purchase-chat-cart-group"]');
 await page.getByText('ერთად მონიშნე მხოლოდ ერთი დადასტურებული მაღაზიის ნივთები.',{exact:true}).waitFor();
 assert.equal(await group.count(),0);
 await page.locator('[data-act="select:fixture-c"]').click();
 await page.getByText('ერთ საუბარში მხოლოდ ერთი ვალუტის ნივთები ერთიანდება.',{exact:true}).waitFor();
 assert.equal(await group.count(),0);
 await page.locator('[data-act="select:fixture-d"]').click();
 await group.waitFor();assert.equal(await page.locator('[data-act="purchase-chat-cart"]').count(),4,'individual chat actions remain available');
 await group.click();
 await page.waitForURL('**/#/checkout');
 await page.getByRole('heading',{name:'შეკვეთის გაფორმება',exact:true}).waitFor();
 const submit=page.getByRole('button',{name:'შეკვეთის მოთხოვნის გაგზავნა',exact:true});
 await submit.waitFor();
 assert.equal(opens.length,0,'opening checkout cannot send an order');
 assert.match(await page.locator('.se-co-total').innerText(),/43[.,]29/);
 await page.getByRole('link',{name:'სატესტო გადახდის ცდა'}).click();
 await page.waitForURL('**/#/demo-payment?from=checkout&amount=4329');
 assert.equal(await page.locator('input[name=amount]').inputValue(),'43.29');
 assert.equal(opens.length,0,'entering demo cannot send an order');
 await page.goBack();
 await page.waitForURL('**/#/checkout');
 await submit.click();
 await page.waitForURL('**/#/purchase-chat?id='+threadId);
 const items=[{productId:product.id,options:[],quantity:2},{productId:b.id,options,quantity:1}];
 assert.deepEqual(opens,[{action:'open_group',expected:checkoutToken,termsVersion:2,items}]);
 assert.ok(checkouts.length>=1);for(const sent of checkouts)assert.deepEqual(sent.items,items);
 await page.locator('.se-chat-group h2').getByText('Fixture item B',{exact:true}).waitFor();
 await page.locator('.se-chat-group').getByText('pink',{exact:true}).waitFor();
 assert.match(await page.locator('.se-chat-group > header').innerText(),/43[.,]29/);
 assert.equal(await page.locator('.se-chat-group article, .se-chat-group section').count(),2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.goto(host+'/#/orders');
 await page.locator('.se-chat-order-lines').getByText(/Fixture item B.*pink/).waitFor();
 assert.equal(await page.locator('.se-chat-order-lines li').count(),2);
 await page.locator('.se-chat-order-records a').click();
 await page.locator('.se-chat-group').waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px grouped cart, mixed selections, one chat with each variant, and My Orders receipt PASS');
}finally{await browser.close();}
