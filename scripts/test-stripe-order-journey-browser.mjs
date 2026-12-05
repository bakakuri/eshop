import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=await readFile(new URL('../public/demo-commerce-ui.js',import.meta.url));
const css=await readFile(new URL('../public/demo-commerce.css',import.meta.url));
const root='https://easyshop-journey.test',id='ba111111-1111-4111-8111-111111111111';
const revision='ba222222-2222-4222-8222-222222222222', future=ms=>new Date(Date.now()+ms).toISOString();
const pickupPrivate={state:'awaiting_confirmation',deadlineAt:future(86400000),revision,
 proposedBy:'seller',appointmentAt:future(3600000),location:'Meeting fixture <img src=/bogus>'};
const cases=[
 {role:'buyer',stage:'unfulfilled',pay:'pending',title:'გადახდის დადასტურებას ელოდება',delivery:'pickup',step:'გადახდა'},
 {role:'seller',stage:'unfulfilled',pay:'paid',title:'Stripe-მა გადახდა დაადასტურა',delivery:'courier',step:'მომზადება'},
 {role:'seller',stage:'preparing',pay:'paid',title:'მაღაზია ამზადებს შეკვეთას',delivery:'courier',step:'გაგზავნა',input:true},
 {role:'buyer',stage:'shipped',pay:'paid',title:'მზადაა გასატანად',delivery:'pickup',step:'ჩაბარება',receive:true},
 {role:'buyer',stage:'shipped',pay:'paid',title:'მზადაა გასატანად',delivery:'pickup',step:'ჩაბარება',pickup:pickupPrivate},
 {role:'seller',stage:'shipped',pay:'paid',title:'მზადაა გასატანად',delivery:'pickup',step:'ჩაბარება',pickup:{...pickupPrivate,state:'overdue',deadlineAt:future(-1000)}},
 {role:'admin',stage:'shipped',pay:'paid',title:'მზადაა გასატანად',delivery:'pickup',step:'ჩაბარება',pickup:{...pickupPrivate,location:undefined}},
 {role:'buyer',stage:'delivered',pay:'paid',title:'მიღების დადასტურებას ელოდება',delivery:'courier',step:'დადასტურება',receive:true},
 {role:'buyer',stage:'delivered',pay:'paid',title:'მიღება დადასტურებულია',delivery:'courier',received:true},
 {role:'admin',stage:'unfulfilled',pay:'expired',title:'გადახდა არ დასრულებულა',delivery:'pickup'}
];
let scen=cases[0];
const writes=[];
function order(s){
 return {id,role:s.role,currency:'GEL',paymentStatus:s.pay,fulfillmentStatus:s.stage,delivery:s.delivery,
  inventoryMode:'physical-v1',items:[{id:'p',title:'Fixture',quantity:1,unitMinor:1250}],
  totalMinor:1250,shippingMinor:0,subtotalMinor:1250,events:s.received?[{role:'buyer',kind:'receipt_confirmed'}]:[],
  stripeAftercare:{mode:'sandbox',refunds:[],cardDisputes:[]},
  stripeDelivery:{method:s.delivery,next:s.stage==='unfulfilled'&&s.pay==='paid'?'preparing':s.stage==='preparing'?'shipped':s.stage==='shipped'&&(!s.pickup||s.pickup.confirmedAt&&s.role==='buyer')?'delivered':null,
    pickup:s.pickup,
    requiresTracking:Boolean(s.input),stage:s.delivery==='pickup'&&s.stage==='shipped'?'ready_for_pickup':s.stage}
 };
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce'}), errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(root+'/**',async(route)=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/ui.css"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;window.ShopEasyStripeOrdersOnly=true;window.ShopEasyStripeSandbox=true;const views={};
    function render(){document.querySelector('#app').innerHTML=views[location.hash.split('?')[0].slice(2)]?.()||'';}
    window.ShopEasyStudio={state:{localUserId:'fixture'},views,safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[k]),pound:n=>'₾'+Number(n).toFixed(2),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render};
    window.addEventListener('hashchange',render);
  </script><script src="/ui"></script><script>render()</script>`});
  if(u.pathname==='/ui')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:source});
  if(u.pathname==='/ui.css')return route.fulfill({contentType:'text/css; charset=utf-8',body:css});
  if(u.pathname==='/api/v1/account/local-commerce'){
   if(req.method()==='POST'){
    writes.push(req.postDataJSON());
    const agreed={...scen,pickup:{...scen.pickup,state:'confirmed',confirmedAt:future(0)}};
    return route.fulfill({json:{mode:'demo',order:order(agreed)}});
   }
   if(!u.searchParams.get('id'))return route.fulfill({json:{mode:'demo',orders:[
    {...order({role:'seller',stage:'shipped',pay:'paid',delivery:'pickup'}),stripeMode:'sandbox',stripePickup:{state:'overdue'}},
    {...order({role:'seller',stage:'preparing',pay:'paid',delivery:'pickup'}),id:revision,stripeMode:'sandbox',stripePickup:{state:'awaiting_confirmation'}}
   ]}});
   return route.fulfill({json:{mode:'demo',order:order(scen)}});
  }
  return route.fulfill({status:404});
 });
 for(const [i,s] of cases.entries()){
  scen=s;
  await page.goto(root+'/?scenario='+i+'#/demo-order?id='+id+'&role='+s.role);
  await page.getByRole('heading',{name:s.title,exact:true}).waitFor();
  const focus=page.locator('.se-dco-journey [aria-current=step]');
  assert.equal(await focus.count(),s.step?1:0,s.title);
  if(s.step)await focus.getByText(s.step,{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'ნივთი მივიღე',exact:true}).count(),s.receive?1:0,s.title);
  assert.equal(await page.getByRole('textbox',{name:'ტრეკინგის კოდი'}).count(),s.input?1:0,s.title);
  assert.equal(await page.getByRole('link',{name:'შეაფასე ნივთი'}).count(),s.received?1:0,s.title);
  if(s.pickup){
   await page.getByRole('region',{name:'გატანის შეთანხმება'}).waitFor();
   assert.equal(await page.locator('.se-dco-pickup img').count(),0);
   assert.equal(await page.getByText('Meeting fixture <img src=/bogus>',{exact:true}).count(),s.role==='admin'?0:1);
   if(s.role==='buyer'){
    await page.getByRole('button',{name:'დრო და ადგილი მაწყობს'}).click();
    await page.getByRole('button',{name:'ნივთი მივიღე',exact:true}).waitFor();
    assert.deepEqual(writes.at(-1),{id,action:'pickup_confirm',role:'buyer',revision});
   }
   if(s.role==='seller')await page.getByText('გატანის ვადა გავიდა. შეკვეთა არ გაუქმებულა.',{exact:true}).waitFor();
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),s.title);
 }
 await page.goto(root+'/?scenario=worklist#/demo-seller-orders');
 const later=page.getByRole('button',{name:/ვადაგასული გატანა/});
 const pending=page.getByRole('button',{name:/შესათანხმებელი გატანა/});
 await later.waitFor();
 assert.equal(await page.locator('.se-dco-document').count(),2);
 await later.click();
 assert.equal(await page.locator('.se-dco-document').count(),1);
 await page.getByText('გატანის ვადა გავიდა',{exact:true}).waitFor();
 await pending.click();
 assert.equal(await page.locator('.se-dco-document').count(),1);
 assert.equal(await page.getByText('გატანის ვადა გავიდა',{exact:true}).count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'seller pickup worklist');
 assert.deepEqual(errors,[]);
 console.log('PASS 320px order journey: paid, pending, courier, pickup, receipt, verified review, expiry and seller pickup worklist.');
}finally{await browser.close();}
