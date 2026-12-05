import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {writeFile,readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {readStripeHealth} from '../cloud/stripe-health.mjs';
import {createStripeCheckout} from '../cloud/stripe-checkout.mjs';
import {createStripeReconciler} from '../cloud/stripe-reconciler.mjs';
import {createLocalServer} from '../src/local-server.mjs';

async function startSandboxWebhook(binary,port){
 const endpoint='http://127.0.0.1:'+port+'/api/v1/stripe/webhook';
 const child=spawn(binary,['listen','--events','checkout.session.completed,checkout.session.expired','--events-from','@self','--forward-to',endpoint,'--skip-update'],{stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32'});
 const exited=once(child,'close').catch(()=>[]);
 const stop=async()=>{
  function signal(name){
   try{
    if(process.platform!=='win32'&&child.pid)process.kill(-child.pid,name);
    else child.kill(name);
   }catch(e){if(e.code!=='ESRCH')throw e;}
  }
  signal('SIGTERM');
  const timer=setTimeout(()=>signal('SIGKILL'),3000).unref();
  try{await exited;}finally{clearTimeout(timer);}
 };
 const ready=new Promise((resolve,reject)=>{
  let recent='';
  function capture(chunk){
   recent=(recent+chunk).slice(-4096);
   const match=recent.match(/Ready![^\r\n]*(whsec_[A-Za-z0-9_-]{12,500})/);
   if(match){recent='';resolve(match[1]);}
  }
  child.stdout.on('data',capture);child.stderr.on('data',capture);
  child.once('error',()=>reject(Error('Could not launch Stripe CLI listener')));
  child.once('close',code=>reject(Error('Stripe CLI listener exited: '+code)));
 });
 const deadline=new AbortController();
 try{
  const secret=await Promise.race([ready,delay(25000,null,{signal:deadline.signal}).then(()=>{throw Error('Stripe CLI webhook listener did not become ready');})]);
  return {secret,stop};
 }catch(e){await stop();throw e;}finally{deadline.abort();}
}

export async function assertRealStripeSandbox({root,publicPool,providerPool,buyer,seller,outsider,founder,products}){
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
 assert.equal(process.env.ESHOP_TEST_STRIPE_REAL,'yes');
 const exec=promisify(execFile),binary=process.env.QA_STRIPE_CLI,account=process.env.QA_STRIPE_SANDBOX_ACCOUNT;
 assert.match(account,/^acct_[0-9a-z]+$/i);
 const auth=(await exec(binary,['login','list'],{timeout:25000})).stdout;
 assert.match(auth,/Authorized \(1 accounts\)/);
 assert.ok(auth.split('\n').some(x=>x.includes(account)&&/\bsandbox\s+● active/.test(x)),'CLI must have one active sandbox and no live account');
 const log=(msg)=>console.log('SANDBOX QA '+msg);
 const port=Number(process.env.QA_STRIPE_WEBHOOK_PORT??0);
 const scope=process.env.QA_STRIPE_SCOPE??'all';
 assert.ok(['all','delivery'].includes(scope));
 assert.ok(port===0||(Number.isInteger(port)&&port>=1024&&port<=65535));
 let relay,browser,server;
 try{
 relay=port?await startSandboxWebhook(binary,port):null;
 const provider=createStripeCheckout({
  ESHOP_STRIPE_MODE:'sandbox',ESHOP_STRIPE_SECRET_KEY:'sk_test_onlyCliTransportUsesOAuth',
  ESHOP_STRIPE_WEBHOOK_SECRET:relay?.secret??('whsec_'+randomBytes(24).toString('hex')),
  ESHOP_STRIPE_API_VERSION:'2026-11-18.endive'
 },{fetchImpl:async(url,{method,headers,body})=>{
  const u=new URL(url);assert.equal(u.origin,'https://api.stripe.com');
  assert.match(u.pathname,/^\/v1\/(?:checkout\/sessions(?:\/cs_test_[a-z0-9]+(?:\/expire)?)?|refunds(?:\/re_[a-z0-9]+)?|disputes(?:\/du_[a-z0-9]+)?)$/i);
  assert.ok(method==='GET'||(method==='POST'&&!u.pathname.startsWith('/v1/disputes')));
  if(method==='POST')assert.ok(headers['Idempotency-Key']?.startsWith('easyshop-'));
  const all=[...u.searchParams,...(body??[])];
  const args=[method.toLowerCase(),u.pathname,'--stripe-version',headers['Stripe-Version'],...(headers['Idempotency-Key']?['-i',headers['Idempotency-Key']]:[]),...all.flatMap(([k,v])=>['-d',k+'='+v])];
  const raw=await exec(binary,args,{timeout:25000});
  assert.ok(raw.stderr.includes(account)&&raw.stderr.includes('· sandbox'),'Stripe command context was not the selected Sandbox');
  const data=JSON.parse(raw.stdout);
  if(data.error){
   console.log('SANDBOX QA provider returned',data.error.type,data.error.code??'no-code',data.error.param??'no-param');
   return Response.json(data,{status:data.error.type==='permission_error'?403:400});
  }
  assert.notEqual(data?.livemode,true);
  return Response.json(data);
 }});
 const hosts=[];server=createLocalServer(publicPool,{cloud:true,publicCloud:true,hosts,ownerPool:providerPool,
  stripeCheckout:{provider,origin:'https://easyshop-qa.invalid'}});
 server.listen(port,'127.0.0.1');await once(server,'listening');
 hosts.push('127.0.0.1:'+server.address().port);

  const c='/api/v1/account/local-commerce',p='/api/v1/account/stripe-checkout';
  async function req(path,actor,data,expected=200){
   const r=await fetch('http://'+hosts[0]+path,{method:data===undefined?'GET':'POST',
    headers:{...(actor?{cookie:'eshop_local_session='+actor.token}:{}),
     ...(data===undefined?{}:{'content-type':'application/json',origin:'https://'+hosts[0]})},
    ...(data===undefined?{}:{body:JSON.stringify(data)})});
   const payload=await r.json();assert.equal(r.status,expected,path+' '+String(payload?.error??payload?.message??''));return payload;
  }
  await root.query('UPDATE shop.product_inventory SET verified=true,on_hand=2,reserved=0 WHERE product_id=ANY($1)',[products]);
  if(!process.env.QA_STRIPE_HOSTED_HANDOFF){
   const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
   const proxy=process.env.QA_STRIPE_BROWSER_PROXY;
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy,bypass:'127.0.0.1,localhost'}}:{})});
  }
  const select=productId=>({items:[{productId,quantity:1,options:[]}],delivery:'pickup',useCredit:false});
  async function checkout(productId,card,tag){
   const declined=tag==='decline',id=randomUUID(),selection=select(productId);
   const signedCapture=async()=>{
    const {rows:[row]}=await root.query(
     'SELECT status, EXISTS (SELECT 1 FROM shop.stripe_checkout_events WHERE checkout_id=$1 AND provider_mode=$2) AS event FROM shop.stripe_order_attempts WHERE checkout_id=$1',
     [id,'sandbox']);
    return row?.status==='paid'&&row.event;
   };
   async function waitForSignedCapture(signal,seconds){
    for(let i=0;i<seconds;i++){
     if(await signedCapture())return;
     await delay(1000,null,{signal});
    }
    throw Error('No signed Stripe callback recorded before any status refresh');
   }
   const {quote}=await req(c,buyer,{action:'quote',...selection});
   const order=await req(p,buyer,{action:'create',id,expected:quote.token,...selection});
   const u=new URL(order.url);assert.match(u.pathname,/^\/(?:c|g)\/pay\/cs_test_/);assert.equal(u.origin,'https://checkout.stripe.com');
   assert.equal((await req(p,buyer,{action:'status',id})).state,'pending');
   log('EasyShop reserved a GEL order and got a hosted Stripe test Checkout; no payment yet');
   if(process.env.QA_STRIPE_HOSTED_HANDOFF){
    const base=process.env.QA_STRIPE_HOSTED_HANDOFF;
    // Operator signals the observed hosted-screen outcome; this is never payment proof.
    await writeFile(base+'.'+tag+'.url',u.href,{mode:0o600,flag:'wx'});
    for(let i=0;;i++){
     if((await readFile(base+'.'+tag+'.paid','utf8').catch(()=>''))==='yes')break;
     if(i>=160)throw Error('Hosted Sandbox browser check did not finish in time');
     await new Promise(resolve=>setTimeout(resolve,3000));
    }
   }else{
   const context=await browser.newContext({viewport:{width:390,height:844},ignoreHTTPSErrors:false});
   const page=await context.newPage();
   try{
    await page.route('https://easyshop-qa.invalid/**',r=>r.fulfill({body:'Sandbox checkout return receipt'}));
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:45000});
    const paymentFrame=page.frameLocator('iframe[title="Secure payment input frame"],iframe[src*="componentName=paymentForm"]').first();
    const cardSelector='input[autocomplete="cc-number"],#cardNumber,#payment-numberInput';
    const target=await Promise.any([paymentFrame,page].map(async scope=>{
     await scope.locator(cardSelector).first().waitFor({timeout:30000});
     return scope;
    }));
    const field=(selector)=>target.locator(selector).first();
    const number=field(cardSelector);
    assert.match(await page.locator('body').innerText(),/sandbox|test mode/i);
    const email=field('input[type="email"],#email');
    if(await email.isVisible()&&await email.isEditable())await email.fill('easyshop-checkout-qa@example.com');
    await number.fill(card);
    await field('input[autocomplete="cc-exp"],#cardExpiry,#payment-expiryInput').fill('1230');
    await field('input[autocomplete="cc-csc"],#cardCvc,#payment-cvcInput').fill('123');
    const name=field('input[autocomplete="cc-name"],#billingName,#payment-nameInput');
    if(await name.isVisible())await name.fill('EasyShop Sandbox Buyer');
    const postcode=field('input[autocomplete="postal-code"],#billingPostalCode,#payment-postalCodeInput');
    if(await postcode.isVisible())await postcode.fill('10115');
    await target.getByRole('button',{name:/^pay(?:\s|$)/i}).last().click({timeout:15000});
    if(declined){
     await target.getByText(/card (was |has been )?declined|karte wurde abgelehnt/i).first().waitFor({timeout:45000});
    }else if(relay){
     // Buyer navigation back from Stripe is useful UX, not payment proof.
     // A confirmed order must also work if Stripe's redirect is delayed.
     const browserWait=new AbortController();
     try{
      await Promise.any([page.waitForURL('https://easyshop-qa.invalid/**',{timeout:45000}),
       waitForSignedCapture(browserWait.signal,45)]);
     }finally{browserWait.abort();}
    }else{
     await page.waitForURL('https://easyshop-qa.invalid/**',{timeout:45000});
    }
   }catch(e){
    console.log('SANDBOX QA hosted screen:',(await page.locator('body').innerText({timeout:3000}).catch(()=>'' )).replace(/easyshop-checkout-qa@example\.com/g,'[test email]').slice(0,600));
    throw Error('Hosted test Checkout did not complete: '+String(e.message).split(' at https:')[0].split('\n')[0]);
   }finally{await context.close();}
   }
   if(declined){
    const inventory=async()=>((await root.query(
      'SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1',[productId])).rows[0]);
    const held=await inventory();assert.equal(held.reserved,1);
    assert.equal((await req(p,buyer,{action:'status',id})).state,'pending');
    assert.equal((await req(p,buyer,{action:'cancel',id})).state,'expired');
    assert.deepEqual(await inventory(),{...held,reserved:0});
    assert.equal((await root.query(
     'SELECT payment_intent_id FROM shop.stripe_order_attempts WHERE checkout_id=$1',[id])).rows[0].payment_intent_id,null);
    log('Stripe declined the card without paying; provider cancellation released stock');
    return;
   }
   if(relay){
    await waitForSignedCapture(undefined,41);
    log('Signed Stripe callback marked order paid without any buyer status refresh');
   }else assert.equal((await req(p,buyer,{action:'status',id})).state,'paid');
   const orderDetail=(await req(c+'?id='+id,buyer)).order;
   const child=orderDetail.children?.[0]?.id??id;
   const view=(actor,role)=>req(c+'?id='+child+'&role='+role,actor).then(x=>x.order);
   for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
    const got=await view(actor,role);
    assert.equal(got.id,child);assert.equal(got.paymentStatus,'paid');assert.equal(got.currency,'GEL');assert.equal(got.role,role);
   }
   assert.equal((await req(c+'?id='+child,outsider,undefined,404)).error,'demo_commerce_not_found');
   log('Stripe verified paid; buyer, seller and founder read the same paid order');
   return {id,child,view};
  }
  if(scope==='all'){
  const ordinary=await checkout(products[0],'4242424242424242','refund');
  const {view,child}=ordinary;
  const lines=[{line:0,quantity:1}];
  const {quote}=await req(c,buyer,{action:'return_quote',id:child,lines});
  const rr=await req(c,buyer,{action:'return_lines',id:child,lines,expected:quote.token,reason:'EasyShop QA sandbox only'});
  const decision={action:'refund',id:child,returnId:rr.order.returns[0].id,decision:'approved',reason:'Isolated EasyShop QA refund'};
  await req(c,seller,decision,403);
  const a=await req(c,founder,decision);
  assert.equal(a.providerOutcome.state,'succeeded');
  assert.equal((await req(c,founder,decision)).providerOutcome.state,'succeeded');
  for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
   const got=await view(actor,role);assert.equal(got.paymentStatus,'refunded');assert.equal(got.stripeAftercare.refunds[0].status,'succeeded');
  }
  const ledger=await root.query("SELECT count(*)::int AS n FROM shop.demo_commerce_ledger WHERE order_id=$1 AND kind='refund'",[child]);
  assert.equal(ledger.rows[0].n,1);
  log('Stripe confirmed sandbox refund; all three actors saw it; repeated approval did not duplicate refund');
  const contested=await checkout(products[1],'4000000000000259','dispute');
  await root.query("UPDATE shop.stripe_order_attempts SET dispute_after=now()-interval '1 minute' WHERE checkout_id=$1",[contested.id]);
  const worker=createStripeReconciler({provider,providerPool});
  const sync=await worker.once({limit:5});assert.equal(sync.provider_error+sync.mismatch+sync.permission_denied,0);
  for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
   const got=await contested.view(actor,role);assert.equal(got.stripeAftercare.cardDisputes[0].status,'needs_response');
  }
  await req(c,buyer,{action:'dispute',id:contested.child,reason:'Sandbox testing app dispute and card dispute separation'});
  await req(c,founder,{action:'adjudicate_dispute',id:contested.child,decision:'full_refund',reason:'Must remain blocked with open card dispute'},409);
  assert.ok((await readStripeHealth(root,'sandbox')).disputesToReview>=1);
  assert.equal((await readStripeHealth(root,'live')).disputesToReview,0);
  log('Stripe dispute reconciled to all three actor views and triggered the sandbox-only operator count');
  }
  if(products[2]){
   const productId=products[2], delivered=await checkout(productId,'4242424242424242','delivery');
   const id=delivered.child,engagement='/api/v1/storefront/engagement';
   const reviews=engagement+'?productId='+encodeURIComponent(productId);
   const review={action:'review',productId,rating:5,text:'Delivered EasyShop Sandbox item'};
   await req(engagement,buyer,review,403);
   await req(c,outsider,{action:'fulfill',id,status:'preparing',role:'seller'},404);
   for(const status of ['preparing','shipped']){
    const updated=await req(c,seller,{action:'fulfill',id,status,role:'seller'});
    if(status==='shipped')assert.equal(updated.order.stripeDelivery.stage,'ready_for_pickup');
   }
   await req(c,founder,{action:'fulfill',id,status:'delivered',role:'admin'});
   await req(engagement,buyer,review,403);
   await req(c,buyer,{action:'confirm_receipt',id});
   assert.equal((await req(reviews,buyer)).canReview,true);
   assert.equal((await req(reviews,outsider)).canReview,false);
   assert.equal((await req(engagement,buyer,review)).review,'pending');
   const pending=(await req(engagement+'?view=moderation',founder)).reviews.find(x=>x.productId===productId);
   assert.ok(pending?.id);
   await req(engagement,founder,{action:'moderate',reviewId:pending.id,decision:'approve'});
   const published=await req(reviews);
   assert.equal(published.total,1);
   assert.equal(Number(published.rating),5);
   assert.equal(published.reviews[0].text,review.text);
   for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
    const got=await delivered.view(actor,role);
    assert.equal(got.paymentStatus,'paid');
    assert.equal(got.fulfillmentStatus,'delivered');
   }
   log('Buyer confirmed receipt, founder approved verified review, guests saw its rating');
  }
  if(products[3])await checkout(products[3],'4000000000000002','decline');
 }finally{
  await relay?.stop();
  await browser?.close();
  if(server?.listening)await new Promise(r=>server.close(r));
 }
}
