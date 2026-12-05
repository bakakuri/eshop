const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {readFile} from 'node:fs/promises';
import {strict as a} from 'node:assert';
const js=await readFile(new URL('../public/demo-commerce-ui.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/demo-commerce.css',import.meta.url),'utf8');
const origin='https://demo-panels.test';
const id='50000000-0000-4000-8000-000000000000',ret='50000000-0000-4000-8000-100000000000',now=new Date().toISOString(),token='a'.repeat(32);
let viewer='buyer';
const order={id,items:[{id:'one',title:'ტესტი · ფეხსაცმელი',sku:'UNIT1',quantity:2,unitMinor:500,selected:[{label:'ზომა',value:'18'}]}],currency:'GEL',subtotalMinor:1000,shippingMinor:300,totalMinor:1300,discountMinor:0,delivery:'courier',city:'თბილისი',paymentStatus:'processing',fulfillmentStatus:'unfulfilled',createdAt:now,events:[{kind:'payment_processing',at:now,role:'system'}],returns:[],ledger:[],settlement:{status:'awaiting_delivery',sellerMinor:950},points:0,refundedMinor:0,returnLineEligibility:{canRequest:true,available:[{line:0,quantity:2}]}};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const err=[];page.on('pageerror',e=>err.push(e.message));
 page.setDefaultTimeout(5000);
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;const views={};function render(){document.querySelector('#app').innerHTML=views[location.hash.split('?')[0].slice(2)]?.()||''}window.ShopEasyStudio={state:{localUserId:'fixture'},views,safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k]),pound:n=>'₾'+Number(n).toFixed(2),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render};window.addEventListener('hashchange',render);
  </script><script src="/js"></script><script>render()</script>`});
  if(u.pathname==='/css')return route.fulfill({contentType:'text/css',body:css});
  if(u.pathname==='/js')return route.fulfill({contentType:'text/javascript',body:js});
  if(u.pathname!=='/api/v1/account/local-commerce')return route.fulfill({status:404});
  if(req.method()==='GET'){
   if(!u.searchParams.has('id'))return route.fulfill({json:{mode:'demo',orders:[{...order,role:viewer,disputeStatus:order.dispute?.status,settlementStatus:order.settlement?.status}]}});
   return route.fulfill({json:{mode:'demo',order:{...order,role:viewer}}});
  }
  const b=req.postDataJSON();a.equal(b.id,id);
  if(b.action==='pay'){
   a.equal(viewer,'buyer');order.paymentStatus='paid';order.events.push({kind:'payment_paid',role:'system',at:now});
  }else if(b.action==='message'){
   a.equal(b.text,'<b>ჰეი</b>');order.events.push({kind:'message',role:viewer,text:b.text,at:now});
  }else if(b.action==='fulfill'){
   order.fulfillmentStatus=b.status;order.events.push({kind:'fulfillment_'+b.status,role:viewer,at:now,tracking:b.tracking});
  }else if(b.action==='return_quote'){
   a.deepEqual(b.lines,[{line:0,quantity:1}]);
   return route.fulfill({json:{mode:'demo',quote:{token,amountMinor:500,shippingMinor:0,lines:[{line:0,title:'ტესტი · ფეხსაცმელი',quantity:1,amountMinor:500}]}}});
  }else if(b.action==='return_lines'){
   a.equal(b.expected,token);a.deepEqual(b.lines,[{line:0,quantity:1}]);a.equal(b.amountMinor,undefined);
   order.returns=[{id:ret,amountMinor:500,reason:b.reason,status:'pending',lines:[{line:0,title:'ტესტი · ფეხსაცმელი',quantity:1,amountMinor:500}]}];
   order.returnLineEligibility.canRequest=false;
  }else if(b.action==='dispute'){
   a.equal(viewer,'buyer');order.dispute={status:'open',reason:b.reason};order.settlement.status='dispute_hold';
  }else if(b.action==='adjudicate_dispute'){
   a.equal(viewer,'admin');a.equal(b.decision,'continue');order.dispute.status='resolved';order.dispute.resolution=b.reason;order.dispute.decision=b.decision;order.settlement.status='ready';
  }else if(b.action==='settle_seller'){
   a.equal(viewer,'admin');order.settlement={status:'released',sellerMinor:475,releasedMinor:475,releasedAt:now};
  }else if(b.action==='refund'){
   a.equal(b.returnId,ret);a.equal(b.decision,'approved');order.returns[0].status='approved';order.refundedMinor=500;order.paymentStatus='partially_refunded';order.ledger=[{kind:'refund',delta:-500,at:now}];
  }
  return route.fulfill({json:{mode:'demo',order:{...order,role:viewer}}});
 });
 await page.goto(origin+'/#/demo-orders');
 await page.getByRole('link',{name:/ტესტი · ფეხსაცმელი/}).click();
 await page.getByRole('button',{name:'დადასტურების სტატუსის შემოწმება'}).click();
 await page.getByText('ადგილობრივად დადასტურებულია',{exact:true}).waitFor();
 await page.getByLabel('შეტყობინება',{exact:true}).fill('<b>ჰეი</b>');await page.getByRole('button',{name:'გაგზავნა',exact:true}).click();
 await page.getByText('<b>ჰეი</b>',{exact:true}).waitFor();
 a.equal(await page.locator('.se-dco-message p b').count(),0);
 const refundForm=page.locator('[data-dco-form=return_lines]');
 const qty=refundForm.getByLabel(/რაოდენობა:/);
 const approveReturn=refundForm.getByRole('button',{name:'დაბრუნების მოთხოვნა',exact:true});
 a.equal(await approveReturn.isDisabled(),true);
 await qty.fill('1');
 await refundForm.getByLabel('დაბრუნების მიზეზი',{exact:true}).fill('შეფუთვა დაზიანებულია');
 await refundForm.getByRole('button',{name:'თანხის გამოთვლა',exact:true}).click();
 await refundForm.getByText('დაბრუნებად აღსარიცხი ოდენობა: ₾5.00',{exact:true}).waitFor();
 await qty.fill('2');
 a.equal(await approveReturn.isDisabled(),true);
 await qty.fill('1');
 await refundForm.getByRole('button',{name:'თანხის გამოთვლა',exact:true}).click();
 await refundForm.getByText('დაბრუნებად აღსარიცხი ოდენობა: ₾5.00',{exact:true}).waitFor();
 a.equal(await refundForm.getByLabel('დაბრუნების მიზეზი',{exact:true}).inputValue(),'შეფუთვა დაზიანებულია');
 await approveReturn.click();
 await page.getByText('განხილვაშია',{exact:true}).waitFor();
 a.equal(await page.getByRole('button',{name:'გადაწყვეტილების შენახვა'}).count(),0);
 viewer='seller';await page.goto(origin+'/#/demo-seller-orders');
 await page.getByRole('heading',{name:'მომზადება და გაგზავნა'}).waitFor();
 const prepare=page.getByRole('button',{name:/მოსამზადებელი/});
 await prepare.click();a.equal(await prepare.getAttribute('aria-pressed'),'true');
 a.equal(await page.locator('[data-dco-filter]').inputValue(),'to_prepare');
 await prepare.click();a.equal(await page.locator('[data-dco-filter]').inputValue(),'all');
 await page.getByRole('link',{name:/ტესტი · ფეხსაცმელი/}).click();
 await page.getByRole('button',{name:'მომზადების დაწყება'}).click();
 await page.getByLabel('ტრეკინგის კოდი').fill('TEST-123');
 await page.getByRole('button',{name:'გაგზავნის მონიშვნა'}).click();
 await page.getByText('TEST-123',{exact:true}).waitFor();
 a.equal(await page.getByRole('button',{name:'გადაწყვეტილების შენახვა'}).count(),0);
 a.equal(await page.getByRole('link',{name:/სატესტო შეფასება/}).count(),0);
 viewer='buyer';await page.goto(origin+'/#/demo-order?id='+id+'&role=buyer');
 await page.getByRole('button',{name:'ჩაბარების დადასტურება'}).click();
 await page.getByText('ჩაბარებულია',{exact:true}).waitFor();
 await page.locator('[data-dco-form=dispute]').getByLabel('მიზეზი',{exact:true}).fill('მიწოდების პრობლემა');
 await page.getByRole('button',{name:'დავის გახსნა'}).click();
 await page.getByText('მიწოდების პრობლემა',{exact:true}).waitFor();
 viewer='admin';await page.goto(origin+'/#/demo-admin-orders');
 await page.getByRole('heading',{name:'დავები, დაბრუნებები და წილები'}).waitFor();
 await page.getByRole('button',{name:/ღია დავები/}).click();
 a.equal(await page.locator('[data-dco-filter]').inputValue(),'disputes');
 await page.getByRole('link',{name:/ტესტი · ფეხსაცმელი/}).click();
 await page.getByText('დავის გამო შეჩერებულია',{exact:true}).waitFor();
 a.equal(await page.getByRole('button',{name:'წილის აღრიცხვა'}).count(),0);
 await page.getByLabel('გადაწყვეტილების მიზეზი').fill('დადასტურებული სატესტო დაბრუნება');
 await page.getByRole('button',{name:'გადაწყვეტილების შენახვა'}).click();
 await page.getByText('ნაწილობრივი დაბრუნება აღრიცხულია',{exact:true}).waitFor();
 await page.getByRole('heading',{name:'ადგილობრივი ფინანსური ჩანაწერები'}).waitFor();
 await page.locator('[data-dco-form=adjudicate_dispute] select').selectOption('continue');
 await page.locator('[data-dco-form=adjudicate_dispute]').getByLabel('მიზეზი',{exact:true}).fill('დავა მოგვარებულია');
 await page.getByRole('button',{name:'დავის გადაწყვეტის შენახვა'}).click();
 await page.getByText(/დავა მოგვარებულია/).waitFor();
 await page.getByRole('button',{name:'წილის აღრიცხვა'}).click();
 await page.getByText('წილი ადგილობრივად აღირიცხა',{exact:true}).first().waitFor();
 await page.getByText('გამყიდველის წილი მხოლოდ სისტემაში აღირიცხება. საბანკო გადარიცხვა არ ხდება.',{exact:true}).waitFor();
 a.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 a.deepEqual(err,[]);
 console.log('PASS mocked 360px local checkout confirmation, encoded chat and return; seller progression; founder refund, dispute resolution and finance');
} catch(e) { console.error(e); for(const p of browser.contexts().flatMap(c=>c.pages())) console.error(await p.locator('body').innerText()); process.exitCode=1; } finally {await browser.close();}
