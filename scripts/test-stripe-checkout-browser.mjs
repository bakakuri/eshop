import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=await readFile(new URL('../public/checkout-flow.js',import.meta.url));
const root='https://easyshop-fixture.test', gateway='https://checkout.stripe.com', session='cs_test_checkoutBrowserFixture';
const quote={token:'fixed-server-quote',currency:'GEL',subtotalMinor:450000,totalMinor:405000,shippingMinor:0,creditMinor:0,discountMinor:45000,items:[]};
let orderId, quoteCalls=[], status='pending', localPay=false;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}), errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(7500);
 await page.route(root+'/**',async(route)=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;window.ShopEasyStripeOrdersOnly=true;window.ShopEasyStripeSandbox=!location.search.includes("provider=off");
    const views={},user='fixture-buyer', product={id:'fixture-product',title:'iPhone fixture',currency:'GEL',price:4500,image:'none'};
    if(window.ShopEasyStripeSandbox&&!sessionStorage.getItem('se_checkout_intent_v1'))sessionStorage.setItem('se_checkout_intent_v1',JSON.stringify({items:[{productId:product.id,quantity:1,options:[]}],marketplace:false,at:Date.now(),back:'cart',actor:user}));
    function render(){const hash=location.hash.slice(2).split('?')[0];document.getElementById('app').innerHTML=views[hash]?.()||'';}
    window.ShopEasyStudio={state:{localUserId:user,items:[product]},views,safe:s=>String(s??''),pound:n=>'₾'+n.toFixed(2),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render};
    window.ShopVariants={resolve:()=>({price:4500,images:[]})};
    window.addEventListener('hashchange',render);
  </script><script src="/checkout.js"></script><script>render()</script>`});
  if(p==='/checkout.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:source});
  if(p==='/api/v1/account/local-commerce'){
   const b=req.postDataJSON();
   if(b.action!=='quote'){localPay=true;return route.fulfill({status:409,json:{error:'unsafe'}});}
   quoteCalls.push({coupon:b.coupon,useCredit:b.useCredit===true});
   if(b.useCredit)return route.fulfill({json:{mode:'demo',paymentProvider:'local',quote:{...quote,token:'credit-quote',creditMinor:100,discountMinor:0,totalMinor:449900}}});
   assert.equal(b.coupon,'SAVE10');
   return route.fulfill({json:{mode:'demo',paymentProvider:'local',quote}});
  }
  if(p==='/api/v1/account/stripe-checkout'){
   const b=req.postDataJSON();
   if(b.action==='create'){
    orderId=b.id;assert.equal(b.expected,quote.token);assert.equal(b.totalMinor,undefined);assert.equal(b.coupon,'SAVE10');assert.equal(b.useCredit,false);
    return route.fulfill({json:{provider:'stripe',url:gateway+'/g/pay/'+session}});
   }
   assert.equal(b.id,orderId);
   if(b.action==='cancel')status='expired';
   return route.fulfill({json:{state:status}});
  }
  return route.fulfill({status:404});
 });
 await page.route(gateway+'/**',r=>r.fulfill({contentType:'text/html',body:'<h1>Isolated Stripe fixture</h1>'}));
 await page.goto(root+'/#/checkout-card');
 await page.getByRole('radio',{name:'მაღაზიის კრედიტი'}).check();
 await page.getByRole('button',{name:'გადაამოწმე საბოლოო თანხა'}).click();
 const creditPay=page.getByRole('button',{name:'Stripe Checkout-ის გახსნა'});
 await creditPay.waitFor();
 await page.getByRole('radio',{name:'კუპონი',exact:true}).check();
 assert.equal(await creditPay.isDisabled(),true);
 await page.getByLabel('კუპონის კოდი').fill('save10');
 await page.getByRole('button',{name:'გადაამოწმე საბოლოო თანხა'}).click();
 const button=page.getByRole('button',{name:'Stripe Checkout-ის გახსნა'});
 await button.click();
 await page.waitForURL(gateway+'/g/pay/'+session);
 assert.match(orderId,/^[0-9a-f-]{36}$/);
 await page.goto(root+'/#/stripe-return?order='+orderId+'&success=true');
 await page.getByRole('heading',{name:'Stripe-ის პასუხს ვამოწმებთ'}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'გადახდა დადასტურებულია'}).count(),0);
 status='paid';
 await page.getByRole('button',{name:'სტატუსის განახლება'}).click();
 await page.getByRole('heading',{name:'გადახდა დადასტურებულია'}).waitFor();
 assert.equal(await page.getByRole('link',{name:'შეკვეთისა და მიწოდების ნახვა'}).getAttribute('href'),'#/demo-order?id='+orderId+'&role=buyer');
 for(const path of ['checkout','checkout-card','stripe-return']){
  await page.goto(root+'/?provider=off#/'+path);
  await page.getByRole('heading',{name:'ონლაინ გადახდა ჯერ არ არის ჩართული'}).waitFor();
  assert.equal(await page.locator('[data-checkout-action="pay-demo"],[data-checkout-action="submit"]').count(),0);
 }
 assert.equal(localPay,false);assert.deepEqual(errors,[]);assert.deepEqual(quoteCalls,[{coupon:undefined,useCredit:true},{coupon:'SAVE10',useCredit:false}]);
 console.log('PASS mobile cart → Stripe host → pending return → verified order; no local-pay fallback.');
}finally{await browser.close();}
