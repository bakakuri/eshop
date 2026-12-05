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
const errors=[];const opens=[];const checkoutToken='a'.repeat(64),checkouts=[],demoCalls=[],scenarios=new Map();let simulateNetworkFailure=true;
try{
 const width=Number(process.env.CART_VIEWPORT||360);
 const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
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
   if(path==='/api/v1/account/demo-product-reviews'){
    assert.equal(u.searchParams.get('productId'),product.id);
    return route.fulfill({json:{mode:'demo',eligible:true,review:null}});
   }
   if(path==='/api/v1/account/local-commerce'){
    const role=u.searchParams.get('role')||'buyer';
    const local={mode:'demo',paymentProvider:'local',moneyMoved:false};
    if(req.method()!=='POST'){
     const full=[...scenarios.values()].map(({order})=>({...order,role}));
     const id=u.searchParams.get('id');return route.fulfill({json:id?{...local,order:full.find(o=>o.id===id)}:{...local,orders:full}});
    }
    const body=req.postDataJSON();demoCalls.push(body);
    if(body.action==='create'&&body.delivery==='courier')assert.deepEqual(body.deliveryAddress,{
     recipient:'Fixture Pilot Recipient',street:'Reserve Fixture street 24',phone:'+995555100101',postalCode:'0101'
    });
    else assert.equal(Object.hasOwn(body,'deliveryAddress'),false,'delivery address is only sent with a courier create');
    assert.ok(!['cardNumber','number','expiry','cvc','outcome','coupon'].some(k=>Object.hasOwn(body,k)));
    const combinedLines=body.items?.some(x=>x.productId===c.id);
    const children=[{id:'55555555-5555-4555-8555-555555555555',storeName:'პირველი მაღაზია',totalMinor:4329,firstItemTitle:product.title},
     {id:'66666666-6666-4666-8666-666666666666',storeName:'მეორე მაღაზია',totalMinor:1215,firstItemTitle:c.title}];
    const groupFields={kind:'marketplace_batch',currency:'GEL',subtotalMinor:5544,shippingMinor:0,discountMinor:0,creditMinor:0,totalMinor:5544,
     groups:children,items:[{...product,quantity:2},{...b,quantity:1},{...c,quantity:1}]};
    if(body.action==='quote'&&combinedLines)return route.fulfill({json:{...local,quote:{...groupFields,token:checkoutToken}}});
    if(body.action==='create'&&combinedLines){
     assert.equal(body.expected,checkoutToken);
     const order={id:body.id,role:'buyer',...groupFields,children,paymentStatus:'pending'};
     scenarios.set(body.id,{order});
     return route.fulfill({json:{...local,order}});
    }
    if(body.action==='quote')return route.fulfill({json:{...local,quote:{
     token:checkoutToken,items:[{id:product.id,title:product.title,quantity:2,unitMinor:1215},{id:b.id,title:b.title,quantity:1,unitMinor:1899}],
     currency:'GEL',subtotalMinor:4329,shippingMinor:body.delivery==='courier'?500:0,shippingSource:body.delivery==='courier'?'store_rate':'pickup',minDays:body.delivery==='courier'?1:0,maxDays:body.delivery==='courier'?2:1,discountMinor:0,creditMinor:0,totalMinor:4329+(body.delivery==='courier'?500:0)
    }}});
    if(body.action==='create'){
     assert.equal(body.expected,checkoutToken);
     if(!scenarios.has(body.id))scenarios.set(body.id,{order:{
      id:body.id,role:'buyer',items:[{id:product.id,title:product.title,quantity:2,unitMinor:1215},{id:b.id,title:b.title,quantity:1,unitMinor:1899}],
      currency:'GEL',subtotalMinor:4329,shippingMinor:500,discountMinor:0,creditMinor:0,totalMinor:4829,paymentStatus:'pending',
      fulfillmentStatus:'unfulfilled',createdAt:'2026-03-01T10:00:00Z',events:[],returns:[],delivery:body.delivery,city:body.city
     }});
    }
    const fixture=scenarios.get(body.id);assert.ok(fixture);
    if(body.action==='pay'){
     fixture.order.paymentStatus='paid';
     if(fixture.order.kind==='marketplace_batch')fixture.order.children=fixture.order.children.map(x=>({...x,paymentStatus:fixture.order.paymentStatus}));
     if(simulateNetworkFailure){simulateNetworkFailure=false;return route.fulfill({status:503,json:{error:'fixture_only'}});}
    }
    if(body.action==='message')fixture.order.events.push({id:1,kind:'message',role:'buyer',at:'2026-03-01T10:00:00Z',text:body.text});
    return route.fulfill({json:{...local,order:fixture.order}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));
   if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/home');
 await page.getByRole('button',{name:'შეიძინე: Fixture item A',exact:true}).first().click();
 await page.waitForURL('**/#/checkout-card');
 await page.getByRole('link',{name:'მაღაზიასთან შეთანხმება'}).click();
 await page.getByText('ამ პროდუქტზე ჩვეულებრივი შეკვეთის მოთხოვნა მიუწვდომელია.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'შეკვეთის მოთხოვნის გაგზავნა'}).count(),0);
 assert.equal(opens.length,0);
 await page.goto(host+'/#/cart');
 const group=page.locator('[data-act="purchase-chat-cart-group"]');
 const split=page.locator('[data-act^="checkout-group:"]');
 async function deselect(key){
  const button=page.locator('[data-act="select:'+key+'"]');
  await button.waitFor();
  if(await button.getAttribute('aria-pressed')==='true')await button.click();
 }
 await page.getByText('კალათა იყოფა მაღაზიისა და ვალუტის მიხედვით.',{exact:false}).waitFor();
 assert.equal(await split.count(),3);
 assert.equal(await group.count(),0);
 assert.equal(await page.locator('[data-act="purchase-chat-cart"]').count(),0,'old per-item chat buttons are not checkout calls to action');
 const quick=page.locator('.se-cart-fast');
 const bounds=await quick.boundingBox();
 assert.ok(bounds.y>=0&&bounds.y+bounds.height<740,'checkout action visible above bottom navigation');
 await page.getByRole('button',{name:'მონიშვნის მოხსნა'}).click();
 assert.ok(await quick.getByRole('button').isDisabled());
 await page.getByRole('button',{name:'ყველას მონიშვნა'}).click();
 await quick.getByRole('button',{name:'შეკვეთების არჩევა'}).click();
 assert.equal(await page.locator('#cart-checkout-options').evaluate(node=>node===document.activeElement),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await split.first().click();
 await page.locator('.se-pay-split-status').getByText('შეკვეთა 1 / 3').waitFor();
 await page.waitForURL('**/#/checkout-card');
 await page.getByRole('heading',{name:'შეკვეთის დადასტურება',exact:true}).waitFor();
 const confirm=page.getByRole('button',{name:'შეკვეთის დადასტურება',exact:true});
 await confirm.waitFor();
 assert.equal(await page.locator('[data-checkout-card], .se-pay-bank-preview').count(),0);
 assert.equal(await page.getByLabel('ბარათის ნომერი',{exact:true}).count(),0);
 await page.getByText('თანხა არ ჩამოგეჭრება. ბარათი და საბანკო მონაცემები არ არის საჭირო.',{exact:true}).waitFor();
 assert.ok(await confirm.isDisabled());
 assert.equal(opens.length+demoCalls.length,0,'opening checkout cannot send an order request');
 await page.getByLabel('მიწოდების მეთოდი',{exact:true}).selectOption('courier');
 await page.getByLabel('მიწოდების ქალაქი',{exact:true}).selectOption('tbilisi');
 const recipient=page.getByLabel('მიმღების სახელი და გვარი',{exact:true});
 const street=page.getByLabel('ქუჩა, სახლისა და ბინის ნომერი',{exact:true});
 const phone=page.getByLabel('მიმღების ტელეფონი',{exact:true});
 const postal=page.getByLabel('საფოსტო ინდექსი (არასავალდებულო)',{exact:true});
 const fillAddress=async()=>{
  await recipient.fill('Fixture Pilot Recipient');
  await street.fill('Reserve Fixture street 24');
  await phone.fill('+995 (555) 100-101');
  await postal.fill('0101');
 };
 const noSavedAddress=async()=>{
  const existing=await page.evaluate(()=>JSON.stringify({local:Object.values(localStorage),session:Object.values(sessionStorage),url:location.href}));
  assert.doesNotMatch(existing,/Fixture Pilot Recipient|Reserve Fixture street|555100101|deliveryAddress|shippingDraft/);
 };
 await recipient.fill('Fixture Pilot Recipient');
 await street.fill('Reserve Fixture street 24');
 await page.getByRole('button',{name:'გადაამოწმე საბოლოო თანხა'}).click();
 await page.locator('.se-co-total').getByText(/48[.,]29/).waitFor();
 await page.locator('.se-pay-eta').getByText(/1–2 სამუშაო დღე/).waitFor();
 assert.equal(await recipient.inputValue(),'Fixture Pilot Recipient','quote rerender retains unsaved address');
 await confirm.click();
 await page.locator('[data-delivery-address-error]').getByText(/7–15/).waitFor();
 assert.deepEqual(demoCalls.map(x=>x.action),['quote']);
 await fillAddress();
 await noSavedAddress();
 await confirm.click();
 const failed=page.getByRole('dialog',{name:'შეკვეთა ვერ დადასტურდა'});
 const retry=page.getByRole('button',{name:'შეკვეთის სტატუსის შემოწმება',exact:true});
 await failed.waitFor();
 assert.equal(await page.getByText('შეკვეთა დადასტურდა',{exact:true}).count(),0);
 await failed.getByRole('button',{name:'დახურვა'}).click();
 await retry.click();
 await page.getByText('შეკვეთა დადასტურდა',{exact:true}).waitFor();
 assert.equal(await recipient.count(),0);
 await noSavedAddress();
 assert.equal(demoCalls[2].id,demoCalls[3].id,'retry reused exact request id after a lost response');
 assert.equal(demoCalls.filter(x=>x.action==='create').length,1,'retry does not create a second order');
 await page.getByText('Fixture item B · 1 ცალი',{exact:true}).waitFor();
 assert.equal(scenarios.size,1);
 assert.ok(demoCalls.filter(x=>x.action==='create').every(x=>x.delivery==='courier'&&x.city==='tbilisi'));
 assert.equal(opens.length,0,'demo does not create a real order');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.reload();
 await page.getByText('შეკვეთა დადასტურდა',{exact:true}).waitFor();
 await page.getByRole('link',{name:'ჩემი შეკვეთის ნახვა'}).click();
 await page.getByRole('heading',{name:'შეკვეთა',exact:true}).waitFor();
 await page.getByRole('heading',{name:'შეკვეთის პირადი მიმოწერა',exact:true}).waitFor();
 await page.getByLabel('შეტყობინება',{exact:true}).fill('Disposable browser chat');
 await page.getByRole('button',{name:'გაგზავნა',exact:true}).click();
 await page.getByText('Disposable browser chat',{exact:true}).waitFor();
 assert.equal(await page.locator('.se-dco-items a[href*="demoReview=1"]').count(),0,'locally confirmed orders cannot create public verified-purchase reviews');
 await page.goBack();
 await page.getByRole('button',{name:'მომდევნო შეკვეთის გაფორმება'}).click();
 await page.locator('.se-pay-split-status').getByText('შეკვეთა 2 / 3').waitFor();
 assert.equal(demoCalls.filter(x=>x.action==='create').length,1,'advancing the split does not create another unpaid order');
 await page.goto(host+'/#/cart');
 await page.locator('[data-act="checkout-group:0"]').click();
 await page.getByText('შეკვეთა დადასტურდა',{exact:true}).waitFor();
 assert.equal(demoCalls.filter(x=>x.action==='create').length,1,'reopening an already confirmed group restores the receipt instead of charging again');
 await page.goto(host+'/#/cart');
 await deselect('fixture-d');
 const batchStart=demoCalls.length;
 await page.locator('[data-act="checkout-marketplace"]').click();
 await page.getByText('ერთი დადასტურება',{exact:true}).waitFor();
 assert.equal(await recipient.count(),0,'pickup orders do not show address fields');
 await page.getByLabel('მიწოდების მეთოდი',{exact:true}).selectOption('courier');
 await page.getByLabel('მიწოდების ქალაქი',{exact:true}).selectOption('tbilisi');
 await fillAddress();
 await page.getByRole('button',{name:'გადაამოწმე საბოლოო თანხა'}).click();
 await page.getByText(/პირველი მაღაზია/).waitFor();
 await page.getByRole('button',{name:'შეკვეთის დადასტურება',exact:true}).click();
 await page.getByRole('link',{name:'შეკვეთების ნახვა'}).click();
 await page.getByRole('heading',{name:'საერთო შეკვეთა',exact:true}).waitFor();
 await page.getByText('მეორე მაღაზია',{exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'შეკვეთის დეტალები',exact:true}).count(),2);
 assert.deepEqual(demoCalls.slice(batchStart).map(x=>x.action),['quote','create','pay']);
 await noSavedAddress();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 // Side trip to a separate store must not replace the already paid batch intent.
 await page.goto(host+'/#/cart');
 await page.locator('[data-act="checkout-group:0"]').click();
 await page.waitForURL('**/#/checkout-card');
 await page.goto(host+'/#/cart');
 await deselect('fixture-d');
 await page.locator('[data-act="checkout-marketplace"]').click();
 await page.getByRole('link',{name:'შეკვეთების ნახვა'}).waitFor();
 assert.deepEqual(demoCalls.slice(batchStart).map(x=>x.action),['quote','create','pay']);
 await page.getByRole('button',{name:'ახალი შეკვეთის დაწყება'}).click();
 await page.getByRole('button',{name:'გადაამოწმე საბოლოო თანხა'}).waitFor();
 await page.goto(host+'/#/cart');
 await deselect('fixture-c');
 await deselect('fixture-d');
 await group.click();
 await page.getByRole('link',{name:'მაღაზიასთან შეთანხმება'}).click();
 await page.waitForURL('**/#/checkout');
 const submit=page.getByRole('button',{name:'შეკვეთის მოთხოვნის გაგზავნა',exact:true});
 await submit.click();
 await page.waitForURL('**/#/purchase-chat?id='+threadId);
 const items=[{productId:product.id,options:[],quantity:2},{productId:b.id,options,quantity:1}];
 assert.deepEqual(opens,[{action:'open_group',expected:checkoutToken,termsVersion:2,items}]);
 assert.ok(checkouts.length>=1);for(const sent of checkouts)if(sent.items.length>1)assert.deepEqual(sent.items,items);
 await page.locator('.se-chat-group h2').getByText('Fixture item B',{exact:true}).waitFor();
 await page.locator('.se-chat-group').getByText('pink',{exact:true}).waitFor();
 assert.match(await page.locator('.se-chat-group > header').innerText(),/43[.,]29/);
 assert.equal(await page.locator('.se-chat-group article, .se-chat-group section').count(),2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.goto(host+'/#/orders');
 await page.getByRole('heading',{name:'ჩემი შეკვეთები',exact:true}).waitFor();
 await page.getByRole('heading',{name:'შენი შეკვეთების სია',exact:true}).waitFor();
 await page.getByRole('link',{name:'წინა შეკვეთები',exact:true}).click();
 await page.waitForURL('**/#/orders?view=legacy');
 await page.locator('.se-chat-order-lines').getByText(/Fixture item B.*pink/).waitFor();
 assert.equal(await page.locator('.se-chat-order-lines li').count(),2);
 await page.locator('.se-chat-order-records a').click();
 await page.locator('.se-chat-group').waitFor();
 assert.deepEqual(errors,[]);
 console.log(width+'px compact cart and split checkout, quote, local confirmation without card fields, idempotent connection retry, persisted order and chat, legacy grouped order PASS');
}finally{await browser.close();}
