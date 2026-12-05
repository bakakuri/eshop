import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {createLocalServer} from '../src/local-server.mjs';
import {readStripeHealth} from '../cloud/stripe-health.mjs';
import {createStripeCheckout} from '../cloud/stripe-checkout.mjs';
import {actorTxn} from '../cloud/purchase-chats.mjs';
import {createStripeReconciler} from '../cloud/stripe-reconciler.mjs';

export async function assertStripeCheckoutDb({root,publicPool,providerPool,buyer,other,founder,products}){
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
 const key='whsec_isolatedVerificationFixture', sessions=new Map(), allocation=new Map();
 const refunds=new Map();let refundCalls=0,disputeStatus='needs_response',workerDisputeIntent=null;
 let counter=0;
 const provider=createStripeCheckout({ESHOP_STRIPE_MODE:'sandbox',ESHOP_STRIPE_SECRET_KEY:'sk_test_disposableProviderFixture',
  ESHOP_STRIPE_WEBHOOK_SECRET:key,ESHOP_STRIPE_API_VERSION:'2026-11-18.endive'}, {fetchImpl:async(url,{method,headers,body})=>{
  const u=new URL(url);
  if(u.pathname==='/v1/refunds'&&method==='POST'){
   refundCalls++;
   const prior=[...refunds.values()].find(x=>x.key===headers['Idempotency-Key']);if(prior)return Response.json(prior);
   const id='re_testOrderRefund'+refunds.size;
   const r={id,object:'refund',payment_intent:body.get('payment_intent'),amount:Number(body.get('amount')),currency:'gel',
    status:'pending',key:headers['Idempotency-Key'],
    metadata:{easyshop_kind:body.get('metadata[easyshop_kind]'),easyshop_refund_job:body.get('metadata[easyshop_refund_job]')}};
   refunds.set(id,r);return Response.json(r);
  }
  if(u.pathname.startsWith('/v1/refunds/'))return Response.json(refunds.get(u.pathname.split('/').pop()));
  if(u.pathname==='/v1/disputes/du_fixturePaymentDispute')return Response.json({id:'du_fixturePaymentDispute',object:'dispute',livemode:false,
   payment_intent:'pi_checkoutFixturePaidOnce',status:disputeStatus});
  if(u.pathname==='/v1/disputes'){
   const intent=u.searchParams.get('payment_intent');
   return Response.json({object:'list',has_more:false,data:intent===workerDisputeIntent?[{id:'du_discoveredWithoutWebhook',object:'dispute',livemode:false,payment_intent:intent,status:disputeStatus}]:[]});
  }
  if(u.pathname==='/v1/refunds'&&method==='GET')
   return Response.json({object:'list',has_more:false,data:[...refunds.values()].filter(r=>r.payment_intent===u.searchParams.get('payment_intent'))});
  if(u.pathname==='/v1/checkout/sessions'&&method==='GET')
   return Response.json({object:'list',has_more:false,data:[...sessions.values()]});


  if(u.pathname==='/v1/checkout/sessions'&&method==='POST'){
   let id=allocation.get(headers['Idempotency-Key']);
   if(id)return Response.json(sessions.get(id));
   id='cs_test_orderSession'+(++counter);
   const s={id,object:'checkout.session',status:'open',payment_status:'unpaid',mode:'payment',livemode:false,
    amount_total:Number(body.get('line_items[0][price_data][unit_amount]')),currency:body.get('line_items[0][price_data][currency]'),
    client_reference_id:body.get('client_reference_id'),metadata:{easyshop_attempt:body.get('metadata[easyshop_attempt]'),easyshop_kind:'checkout_v1'},
    url:'https://checkout.stripe.com/g/pay/'+id,expires_at:Number(body.get('expires_at'))};
   sessions.set(id,s);allocation.set(headers['Idempotency-Key'],id);
   return Response.json(s);
  }
  const id=u.pathname.split('/')[4], s=sessions.get(id);
  if(!s)return Response.json({},{status:404});
  if(u.pathname.endsWith('/expire')){
   assert.equal(s.status,'open');s.status='expired';
  }
  return Response.json(s);
 }});
 const hosts=[],server=createLocalServer(publicPool,{cloud:true,publicCloud:true,hosts,ownerPool:providerPool,
  stripeCheckout:{provider,origin:'https://sandbox.example'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 hosts.push('127.0.0.1:'+server.address().port);
 try{
  const path='/api/v1/account/stripe-checkout',local='/api/v1/account/local-commerce';
  const finance='/api/v1/account/stripe-order-finance?view=';

  async function req(path,actor=null,data,expected=200,extra={}){
    const r=await fetch('http://'+hosts[0]+path,{method:data===undefined?'GET':'POST',
     headers:{...(actor?{cookie:'eshop_local_session='+actor.token}:{}),...(data===undefined?{}:{'content-type':'application/json',origin:'https://'+hosts[0]}),...extra},
     ...(data===undefined?{}:{body:typeof data==='string'?data:JSON.stringify(data)})});
    const result=await r.json();assert.equal(r.status,expected,JSON.stringify(result));return result;
  }
  await root.query('UPDATE shop.product_inventory SET verified=true,on_hand=2,reserved=0 WHERE product_id=ANY($1)',[products]);
  const stock=async()=>Object.fromEntries((await root.query(
   'SELECT product_id,on_hand,reserved FROM shop.product_inventory WHERE product_id=ANY($1)',[products]
  )).rows.map(r=>[r.product_id,[r.on_hand,r.reserved]]));
  const assertStock=async(n)=>assert.deepEqual(await stock(),Object.fromEntries(products.map(p=>[p,[2,n]])));
  await assertStock(0);
  const items=products.map(productId=>({productId,quantity:1,options:[]}));
  const {quote}=await req(local,buyer,{action:'quote',items,delivery:'pickup',useCredit:false});
  assert.equal(quote.groups.length,2);
  await req(finance+'admin',buyer,undefined,403);
  await req(finance+'seller',null,undefined,401);
  assert.equal((await req(finance+'admin',founder)).report.capturedMinor,'0','legacy local payment records are never Stripe revenue');

  const start={action:'create',id:randomUUID(),items,delivery:'pickup',useCredit:false,expected:quote.token};
  await req(path,null,start,401);
  await req(path,buyer,start,403,{origin:'https://other.invalid'});
  await req(local,buyer,start,409);
  await assertStock(0);
  const order=await req(path,buyer,start);
  assert.match(order.url,/^https:\/\/checkout\.stripe\.com\//);
  let s=sessions.get(order.url.split('/').pop());assert.equal(s.amount_total,quote.totalMinor);assert.equal(s.currency,'gel');
  assert.equal((await req(path,buyer,start)).url,order.url);
  await assertStock(1);
  assert.equal((await req(local+'?id='+start.id,buyer)).order.children.length,2);
  await req(path,other,{action:'status',id:start.id},404);
  await req(local,buyer,{action:'pay',id:start.id},409);
  await assert.rejects(actorTxn(publicPool,buyer.user.id,async c=>{
   await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[buyer.user.id]);
   return c.query("SELECT shop.demo_marketplace_checkout('pay',$1,'{}')",[start.id]);
  }),{code:'PT427'});
  await assert.rejects(publicPool.query("SELECT shop.stripe_apply_provider_result($1,$2,$3,'paid',$4,NULL)",
   [start.id,s.metadata.easyshop_attempt,s.id,'pi_neverTrusted']),{code:'42501'});
  await assert.rejects(publicPool.query('SELECT * FROM shop.stripe_order_attempts'),{code:'42501'});
  assert.equal((await req(path,buyer,{action:'status',id:start.id})).state,'pending');
  await root.query("UPDATE shop.demo_commerce_orders SET held_until=now()-interval '1 minute' WHERE id IN (SELECT order_id FROM shop.stripe_order_items WHERE checkout_id=$1)",[start.id]);
  await publicPool.query('SELECT shop.expire_local_checkout_inventory()');
  await assertStock(1);
  assert.equal((await req(path,buyer,{action:'cancel',id:start.id})).state,'expired');
  await assertStock(0);
  assert.equal((await req(path,buyer,{action:'cancel',id:start.id})).state,'expired');
  await assertStock(0);
  const second={...start,id:randomUUID()},begin=await req(path,buyer,second);
  s=sessions.get(begin.url.split('/').pop());
  const event={id:'evt_fixtureOrderPaid',type:'checkout.session.completed',livemode:false,data:{object:{...s,status:'complete',payment_status:'paid'}}};
  const notify=async(ev,expected=200,valid=true)=>{
   const raw=JSON.stringify(ev),ts=Math.floor(Date.now()/1000);
   const hash=createHmac('sha256',key).update(ts+'.').update(raw).digest('hex');
   return req('/api/v1/stripe/webhook',null,raw,expected,{'stripe-signature':'t='+ts+',v1='+(valid?hash:'0'.repeat(64))});
  };
  await notify(event,400,false);
  assert.equal((await notify(event)).state,'pending','a signed payload alone cannot mark an order paid');
  s.status='complete';s.payment_status='paid';s.payment_intent='pi_checkoutFixturePaidOnce';
  const paid={...event,id:'evt_fixtureVerifiedPaid'};
  const both=await Promise.all([notify(paid),notify(paid)]);
  assert.equal(both.filter(x=>x.duplicate).length,1);
  assert.ok(both.every(x=>x.state==='paid'));
  const detail=(await req(local+'?id='+second.id,buyer)).order;
  assert.ok(detail.children.every(x=>x.paymentStatus==='paid'));
  const adminFinance=await req(finance+'admin',founder);
  assert.equal(adminFinance.mode,'sandbox');
  assert.equal(adminFinance.report.capturedMinor,String(quote.totalMinor));
  assert.equal(adminFinance.report.orderCount,'2');
  assert.equal(adminFinance.report.refundedMinor,'0');
  assert.equal(adminFinance.report.sellerDueMinor,'0','payment without buyer receipt is not yet due to seller');
  const sellerFinance=await req(finance+'seller',other);
  const ownShop=(await root.query("SELECT id FROM shop.seller_stores WHERE owner_id=$1",[other.user.id])).rows[0].id;
  const ownChild=detail.children.find(x=>x.storeId===ownShop);
  assert.equal(sellerFinance.report.capturedMinor,String(ownChild.totalMinor));
  assert.equal(sellerFinance.report.orderCount,'1');
  const buyerFinance=await req(finance+'buyer',buyer);
  assert.equal(buyerFinance.report.capturedMinor,String(quote.totalMinor));
  assert.equal(buyerFinance.report.sellerDueMinor,undefined);
  assert.equal((await req(finance+'buyer',other)).report.capturedMinor,'0');
  assert.doesNotMatch(JSON.stringify(sellerFinance),/pi_|cs_test_|@|buyerId|storeId/);

  const captures=await root.query("SELECT count(*)::int AS n,sum(delta)::int AS total FROM shop.demo_commerce_ledger WHERE kind='capture' AND source='stripe_checkout'");
  assert.deepEqual(captures.rows[0],{n:2,total:quote.totalMinor});
  await assertStock(1);

  const first=detail.children[0].id,secondChild=detail.children[1].id;
  const buyerList=await req(local+'?role=buyer',buyer);
  assert.ok([first,secondChild].every(id=>buyerList.orders.some(x=>x.id===id&&x.stripeMode==='sandbox')));
  assert.ok(buyerList.orders.every(x=>x.stripeMode==='sandbox'));
  const sellerList=await req(local+'?role=seller',other);
  assert.equal(sellerList.orders.length,1,'seller only sees its own Stripe order');
  assert.equal(sellerList.orders[0].stripeMode,'sandbox');
  assert.equal(sellerList.orders[0].paymentStatus,'paid');
  const adminList=await req(local+'?role=admin',founder);
  assert.ok([first,secondChild].every(id=>adminList.orders.some(x=>x.id===id&&x.stripeMode==='sandbox')));
  const currentNotices=await req('/api/v1/account/demo-order-notices?view=notices',other);
  assert.ok(currentNotices.notices.some(n=>n.orderId===sellerList.orders[0].id&&n.kind==='payment_paid'));
  assert.ok(currentNotices.notices.every(n=>n.orderId===sellerList.orders[0].id));
  const archiveList=await req(local+'?role=buyer&view=archive',buyer);
  assert.ok(archiveList.orders.every(x=>!x.stripeMode));

  const lines=[{line:0,quantity:1}];
  const estimate=(await req(local,buyer,{action:'return_quote',id:first,lines})).quote;
  const sellerOrderId=sellerList.orders[0].id;
  const support='/api/v1/account/support',desk='/api/v1/admin/support';
  const ask={action:'create',subject:'Fixture order support',message:'Please check this order',orderId:first,userId:buyer.user.id};
  await req(support,other,{...ask,userId:other.user.id},404);
  const {ticket}=await req(support,buyer,ask,201);
  assert.equal(ticket.orderId,first);
  await req(support+'?id='+ticket.id,other,undefined,404);
  assert.equal((await req(desk+'?id='+ticket.id,founder)).ticket.orderId,first);
  assert.equal((await req(support+'?id='+ticket.id,buyer)).ticket.orderId,first);

  const evidenceJpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCBAUBB/9k=';
  const returnRequest={action:'return_lines',id:first,lines,expected:estimate.token,reason:'Disposable Stripe refund fixture'};
  await req(local,buyer,{...returnRequest,evidenceJpeg:'AAA='},400);
  const returned=(await req(local,buyer,{...returnRequest,evidenceJpeg})).order;
  const pendingReturn=returned.returns[0];
  assert.equal(pendingReturn.hasEvidence,true);
  assert.ok(!JSON.stringify(returned).includes(evidenceJpeg),'the order response never includes image bytes');
  assert.deepEqual(pendingReturn.lines.map(x=>[x.line,x.quantity]),[[0,1]]);
  const evidencePath=(role,order=first)=>local+'?id='+order+'&role='+role+'&returnEvidence='+pendingReturn.id;
  await req(evidencePath('buyer'),null,undefined,401);
  await req(evidencePath('buyer'),other,undefined,404);
  await req(evidencePath('admin'),other,undefined,404);
  await req(evidencePath('buyer',secondChild),buyer,undefined,404);
  assert.deepEqual(await req(evidencePath('buyer'),buyer),{jpeg:evidenceJpeg,paymentProvider:'local',moneyMoved:false});
  assert.equal((await req(evidencePath('admin'),founder)).jpeg,evidenceJpeg);
  if(sellerOrderId!==first)await req(evidencePath('seller'),other,undefined,404);
  else assert.equal((await req(evidencePath('seller'),other)).jpeg,evidenceJpeg);
  const evidenceResponse=await fetch('http://'+hosts[0]+evidencePath('buyer'),{headers:{cookie:'eshop_local_session='+buyer.token}});
  assert.equal(evidenceResponse.headers.get('cache-control'),'private, no-store, max-age=0');
  await evidenceResponse.text();
  await assert.rejects(publicPool.query('SELECT jpeg FROM shop.stripe_return_evidence'),{code:'42501'});
  const decision={action:'refund',id:first,returnId:pendingReturn.id,decision:'approved',reason:'Approved scoped Stripe refund'};
  await req(local,other,decision,403);
  const started=await req(local,founder,decision);
  assert.equal(started.providerOutcome.state,'pending');
  assert.equal(started.order.paymentStatus,'paid');
  assert.equal(started.order.stripeAftercare.refunds[0].status,'pending');
  assert.equal(started.order.returns[0].status,'pending');
  const pendingFinance=(await req(finance+'admin',founder)).report;
  assert.equal(pendingFinance.pendingRefundMinor,String(estimate.amountMinor));
  assert.equal(pendingFinance.refundedMinor,'0');
  assert.equal(pendingFinance.netMinor,String(quote.totalMinor),'pending refund does not alter confirmed ledger');

  assert.equal(refundCalls,1);
  await assertStock(1);
  const retry=await req(local,founder,decision);
  assert.equal(retry.providerOutcome.state,'pending');
  assert.equal(refundCalls,1,'provider refund is never recreated after binding provider ID');
  await req(local,founder,{...decision,decision:'rejected'},409);
  const rf=[...refunds.values()][0];
  const re={id:'evt_fixtureRefund100',type:'refund.updated',livemode:false,data:{object:{...rf,status:'succeeded'}}};
  assert.equal((await notify(re)).state,'pending','refund callback payload cannot change local financial record');
  rf.status='succeeded';
  assert.equal((await notify(re)).state,'succeeded');
  assert.equal((await notify(re)).state,'succeeded');
  const refunded=(await req(local+'?id='+first,buyer)).order;
  assert.equal(refunded.paymentStatus,'refunded');
  assert.equal(refunded.returns[0].status,'approved');
  assert.equal(refunded.stripeAftercare.refunds[0].decisionReason,null);
  const refundedFinance=(await req(finance+'admin',founder)).report;
  assert.equal(refundedFinance.refundedMinor,String(estimate.amountMinor));
  assert.equal(refundedFinance.netMinor,String(quote.totalMinor-estimate.amountMinor));
  assert.equal(refundedFinance.pendingRefundMinor,'0');

  assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.demo_commerce_ledger WHERE order_id=$1 AND kind='refund'",[first])).rows[0].n,1);
  const remaining=Object.values(await stock()).map(v=>v[1]).sort();
  assert.deepEqual(remaining,[0,1]);
  await req(local,buyer,{action:'dispute',id:secondChild,reason:'Delivery dispute for remaining fixture order'});
  const disputeDecision={action:'adjudicate_dispute',id:secondChild,decision:'full_refund',reason:'Refund remaining disputed order'};
  const card={id:'evt_fixtureDispute100',type:'charge.dispute.created',livemode:false,data:{object:{id:'du_fixturePaymentDispute',object:'dispute'}}};
  assert.equal((await notify(card)).state,'needs_response');
  assert.equal((await req(local+'?id='+secondChild,buyer)).order.stripeAftercare.cardDisputes[0].status,'needs_response');
  await req(local,founder,disputeDecision,409);
  disputeStatus='won';
  assert.equal((await notify({...card,type:'charge.dispute.closed'})).state,'won');
  assert.equal((await req(local,founder,disputeDecision)).providerOutcome.state,'pending');
  const disputedRefund=[...refunds.values()][1];disputedRefund.status='succeeded';
  assert.equal((await notify({...re,id:'evt_fixtureDisputeRefund',data:{object:disputedRefund}})).state,'succeeded');
  const resolved=(await req(local+'?id='+secondChild,buyer)).order;
  assert.equal(resolved.paymentStatus,'refunded');
  assert.equal(resolved.dispute.status,'resolved');
  assert.equal(resolved.dispute.decision,'full_refund');
  await assertStock(0);
  // The provider succeeded but no callback was delivered and no device is
  // polling it. Recover by immutable identifiers from the provider listing.
  const worker=createStripeReconciler({provider,providerPool});
  const orphan={...start,id:randomUUID()},orphanResult=await req(path,buyer,orphan);
  const remote=sessions.get(orphanResult.url.split('/').pop());
  remote.status='complete';remote.payment_status='paid';remote.payment_intent='pi_checkoutRecoveredPayment';
  await root.query("UPDATE shop.stripe_order_attempts SET session_id=NULL,reconcile_after=now()-interval '1 minute' WHERE checkout_id=$1",[orphan.id]);
  await assert.rejects(publicPool.query("SELECT shop.stripe_claim_reconcile('checkout','sandbox',1)"),{code:'42501'});
  const concurrent=await Promise.all([worker.once({limit:1}),worker.once({limit:1})]);
  assert.equal(concurrent.reduce((n,r)=>n+r.checked,0),1,'one worker recovers and commits the same lost event');
  const recovered=(await req(local+'?id='+orphan.id,buyer)).order;
  assert.ok(recovered.children.every(o=>o.paymentStatus==='paid'));
  const payoutFixture=recovered.children[1];
  const snapshot=(await root.query(`SELECT i.seller_commission_bps,o.store_id,(o.quote->>'subtotalMinor')::int AS net
    FROM shop.stripe_order_items i JOIN shop.demo_commerce_orders o ON o.id=i.order_id WHERE i.order_id=$1`,[payoutFixture.id])).rows[0];
  const deliverySeller=snapshot.store_id===ownShop?other:founder;
  await req(local,deliverySeller,{action:'fulfill',id:payoutFixture.id,role:deliverySeller===founder?'admin':'seller',status:'preparing'});
  await req(local,deliverySeller,{action:'fulfill',id:payoutFixture.id,role:deliverySeller===founder?'admin':'seller',status:'shipped'});
  await req(local,founder,{action:'fulfill',id:payoutFixture.id,role:'admin',status:'delivered'});
  assert.equal((await req(finance+'admin',founder)).report.sellerDueMinor,'0');
  await req(local,buyer,{action:'confirm_receipt',id:payoutFixture.id});
  const assessed=String(snapshot.net-Math.floor(snapshot.net*snapshot.seller_commission_bps/10000));
  const oldRate=(await root.query("SELECT commission_bps FROM shop.seller_stores WHERE id=$1",[snapshot.store_id])).rows[0].commission_bps;
  await root.query("UPDATE shop.seller_stores SET commission_bps=$2 WHERE id=$1",[snapshot.store_id,oldRate===0?10000:0]);
  try{
   assert.equal((await req(finance+'admin',founder)).report.sellerDueMinor,assessed,'settlement uses the purchase-time commission snapshot');
  }finally{await root.query("UPDATE shop.seller_stores SET commission_bps=$2 WHERE id=$1",[snapshot.store_id,oldRate]);}

  const child=recovered.children[0].id;
  const estimate2=(await req(local,buyer,{action:'return_quote',id:child,lines})).quote;
  const pending2=(await req(local,buyer,{action:'return_lines',id:child,lines,expected:estimate2.token,reason:'Recover missing Stripe refund confirmation'})).order.returns[0];
  const decision2={action:'refund',id:child,returnId:pending2.id,decision:'approved',reason:'Approved recovery refund fixture'};
  await req(local,founder,decision2);
  const secondRefund=[...refunds.values()].find(x=>x.payment_intent===remote.payment_intent);
  secondRefund.status='succeeded';
  const afterCalls=refundCalls;
  await root.query("UPDATE shop.stripe_refund_jobs SET status='queued',provider_id=NULL,reconcile_after=now()-interval '1 minute' WHERE return_id=$1",[pending2.id]);
  await worker.once({limit:1});
  assert.equal(refundCalls,afterCalls,'worker never recreates a refund');
  assert.equal((await req(local+'?id='+child,buyer)).order.paymentStatus,'refunded');
  workerDisputeIntent=remote.payment_intent;disputeStatus='needs_response';
  await root.query("UPDATE shop.stripe_order_attempts SET dispute_after=now()-interval '1 minute' WHERE checkout_id=$1",[orphan.id]);
  assert.equal((await worker.once({limit:1})).checked,1);
  assert.equal((await req(local+'?id='+child,buyer)).order.stripeAftercare.cardDisputes[0].status,'needs_response');
  const {rows:[badLease]}=await providerPool.query("SELECT shop.stripe_finish_reconcile('checkout',$1,$2,'checked') AS ok",[orphan.id,randomUUID()]);
  assert.equal(badLease.ok,false);
  await assert.rejects(readStripeHealth(publicPool,'sandbox'),{code:'42501'});
  await assert.rejects(readStripeHealth(root,'mixed'),/mode must be explicit/);
  const empty={overdueHolds:0,repeatedPaymentChecks:0,refundsToCheck:0,disputesToReview:0,recentExceptions:0};
  assert.deepEqual(await readStripeHealth(root,'live'),empty);
  assert.ok((await readStripeHealth(root,'sandbox')).disputesToReview>=1);
  assert.equal((await req(finance+'admin',founder)).report.sellerDueMinor,'0','provider card dispute freezes calculated seller share');
  const isolatedLive=(await actorTxn(publicPool,founder.user.id,async c=>{
   await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[founder.user.id]);
   return c.query("SELECT shop.stripe_order_finance('live','admin') AS r");
  })).rows[0].r;
  assert.equal(isolatedLive.capturedMinor,'0');
  assert.equal(isolatedLive.sellerDueMinor,'0');
  console.log('PASS Stripe finance: actor/mode isolation, provider-confirmed capture and refund, pending refund, frozen seller rate, receipt and dispute gates.');
  console.log('PASS Stripe operator monitoring: internal counts only, scoped to one mode, no public access.');
  console.log('PASS missing Stripe callbacks: concurrent worker lease, hosted order discovery, refund recovery without retrying money movement, and provider dispute polling.');
  console.log('PASS Stripe refunds and disputes: scoped founder decision, pending is not paid back, verifiable one-time refund ledger, dispute blocking, and stock release.');
  console.log('PASS Stripe order checkout: exact persisted GEL quote, buyer/webhook ACL, two-store holds, forbidden local pay, Stripe cancellation, duplicate-safe capture, and terminal stock states.');
 }finally{await new Promise(r=>server.close(r));}
}
