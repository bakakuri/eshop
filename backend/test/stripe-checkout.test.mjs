import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {stripeCheckoutConfig,createStripeCheckout} from '../cloud/stripe-checkout.mjs';
const sandbox={
 ESHOP_STRIPE_MODE:'sandbox',ESHOP_STRIPE_SECRET_KEY:'rkcs_test_unitExampleOnlyDoNotUse',
 ESHOP_STRIPE_WEBHOOK_SECRET:'whsec_unitExampleOnlyDoNotUse',ESHOP_STRIPE_API_VERSION:'2026-03-25.dahlia'
};
const snapshot={orderId:'fa111111-1111-4111-8111-111111111111',attemptId:'fa222222-2222-4222-8222-222222222222',amountMinor:450000,currency:'GEL'};
const id='cs_test_checkoutUnitFixture', pi='pi_intentUnitFixture';
const base={id,object:'checkout.session',status:'open',payment_status:'unpaid',mode:'payment',livemode:false,
 amount_total:450000,currency:'gel',client_reference_id:snapshot.orderId,
 metadata:{easyshop_attempt:snapshot.attemptId,easyshop_kind:'checkout_v1'}};
const now=()=>Date.parse('2026-12-05T05:00:00Z');
const expiresAt='2026-12-05T05:35:00Z';
const noCall=()=>assert.fail('provider must not be called');
test('disabled by default; refuses live keys in sandbox and sandbox in production',()=>{
 assert.equal(createStripeCheckout({}, {fetchImpl:noCall}),null);
 assert.throws(()=>stripeCheckoutConfig({...sandbox,VERCEL_ENV:'production'}),/sandbox_in_production/);
 assert.throws(()=>stripeCheckoutConfig({...sandbox,ESHOP_STRIPE_SECRET_KEY:'sk_live_unitExampleOnlyDoNotUse'}),/config_invalid/);
 assert.throws(()=>stripeCheckoutConfig({...sandbox,ESHOP_STRIPE_MODE:'live',ESHOP_STRIPE_SECRET_KEY:'sk_live_unitExampleOnlyDoNotUse',VERCEL_ENV:'production'}),/live_not_enabled/);
 assert.throws(()=>stripeCheckoutConfig({...sandbox,ESHOP_STRIPE_API_VERSION:undefined}),/config_invalid/);
});
test('session carries the trusted GEL quote, order and attempt; origin and hold are validated', async ()=>{
 let count=0;
 const provider=createStripeCheckout(sandbox,{now,fetchImpl:async(url,options)=>{
  count++;assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(options.headers['Idempotency-Key'],'easyshop-checkout-v1-'+snapshot.attemptId);
  assert.equal(options.body.get('line_items[0][price_data][unit_amount]'),'450000');
  assert.equal(options.body.get('line_items[0][price_data][currency]'),'gel');
  assert.equal(options.body.get('client_reference_id'),snapshot.orderId);
  assert.equal(options.body.get('success_url'),'https://preview.example/#/stripe-return?order='+snapshot.orderId);
  assert.equal(options.redirect,'error');
  return Response.json({...base,url:'https://checkout.stripe.com/c/pay/'+id+'#fragment'});
 }});
 await assert.rejects(provider.start(snapshot,{origin:'https://preview.example@other.example/path',expiresAt}),/origin_invalid/);
 await assert.rejects(provider.start(snapshot,{origin:'https://preview.example',expiresAt:'2026-12-05T05:20:00Z'}),/hold_deadline_invalid/);
 assert.equal((await provider.start(snapshot,{origin:'https://preview.example',expiresAt})).sessionId,id);
 assert.equal(count,1);
});
test('return does not pay an order; retrieval distinguishes paid, unpaid, expiry and mismatches',async()=>{
 let s={...base};
 const p=createStripeCheckout(sandbox,{now,fetchImpl:async()=>Response.json(s)});
 assert.equal((await p.status(snapshot,id)).state,'pending');
 s={...base,status:'complete',payment_status:'paid',payment_intent:pi};
 assert.deepEqual(await p.status(snapshot,id),{state:'paid',sessionId:id,paymentIntentId:pi});
 for(const change of [{amount_total:1},{currency:'eur'},{livemode:true},{client_reference_id:snapshot.attemptId},{metadata:{}}]){
  s={...base,...change};await assert.rejects(p.status(snapshot,id),/session_mismatch/);
 }
 s={...base,status:'expired'};
 assert.equal((await p.status(snapshot,id)).state,'expired');
});
test('webhook validates raw bytes, timestamp, Stripe mode and routing only; no order is marked paid by payload',()=>{
 const p=createStripeCheckout(sandbox,{now,fetchImpl:noCall});
 const event={id:'evt_fixtureValid',livemode:false,type:'checkout.session.completed',data:{object:{...base,status:'complete',payment_status:'paid'}}};
 const raw=Buffer.from(JSON.stringify(event));
 const sign=(payload,t=Math.floor(now()/1000))=>'t='+t+',v1='+createHmac('sha256',sandbox.ESHOP_STRIPE_WEBHOOK_SECRET).update(t+'.').update(payload).digest('hex');
 assert.deepEqual(p.authenticatedEvent(raw,sign(raw)),{eventId:event.id,type:event.type,orderId:snapshot.orderId,attemptId:snapshot.attemptId,sessionId:id});
 assert.throws(()=>p.authenticatedEvent(Buffer.concat([raw,Buffer.from(' ')]),sign(raw)),/signature_invalid/);
 assert.throws(()=>p.authenticatedEvent(raw,sign(raw,Math.floor(now()/1000)-301)),/signature_invalid/);
 const external=Buffer.from(JSON.stringify({...event,data:{object:{...base,metadata:{}}}}));
 assert.equal(p.authenticatedEvent(external,sign(external)),null);
});

test('cancel uses Stripe before releasing and gives priority to a concurrent confirmed payment',async()=>{
 const p=createStripeCheckout(sandbox,{now,fetchImpl:async(url,{method,headers})=>{
  if(method==='POST'){
   assert.match(url,/\/expire$/);
   assert.equal(headers['Idempotency-Key'],'easyshop-expire-v1-'+snapshot.attemptId);
   reads=2;
   return Response.json({error:'already_complete'},{status:409});
  }
  return Response.json(reads===2?{...base,status:'complete',payment_status:'paid',payment_intent:pi}:base);
 }});
 let reads=0;
 assert.equal((await p.expire(snapshot,id)).state,'paid');
});

test('accepts currently used Stripe regional hosted Checkout path; not arbitrary redirects',async()=>{
 const make=(url)=>createStripeCheckout(sandbox,{now,fetchImpl:async()=>Response.json({...base,url})});
 assert.equal((await make('https://checkout.stripe.com/g/pay/'+id).start(snapshot,{origin:'https://preview.example',expiresAt})).sessionId,id);
 await assert.rejects(make('https://checkout.stripe.com.evil.example/g/pay/'+id).start(snapshot,{origin:'https://preview.example',expiresAt}),/redirect_invalid/);
});

test('Stripe du_ dispute IDs work for webhook, direct reads and reconciliation',async()=>{
 const du='du_1QAExampleOnlyDisputeID',d={id:du,object:'dispute',livemode:false,payment_intent:pi,status:'needs_response'};
 const p=createStripeCheckout(sandbox,{now,fetchImpl:async(url)=>{
  const u=new URL(url);
  if(u.pathname==='/v1/disputes'){
   assert.equal(u.searchParams.get('payment_intent'),pi);
   return Response.json({object:'list',has_more:false,data:[d]});
  }
  assert.equal(u.pathname,'/v1/disputes/'+du);
  return Response.json(d);
 }});
 const expected={disputeId:du,paymentIntentId:pi,status:'needs_response'};
 assert.deepEqual(await p.readDispute(du),expected);
 assert.deepEqual(await p.listDisputes(pi),[expected]);
 await assert.rejects(p.readDispute(du.replace(/^du_/,'dp_')),/stripe_dispute_id_invalid/);
 const event=Buffer.from(JSON.stringify({id:'evt_fixtureDisputeUnit',type:'charge.dispute.created',livemode:false,data:{object:d}}));
 const t=Math.floor(now()/1000);
 const sig='t='+t+',v1='+createHmac('sha256',sandbox.ESHOP_STRIPE_WEBHOOK_SECRET).update(t+'.').update(event).digest('hex');
 assert.deepEqual(p.authenticatedAftercareEvent(event,sig),{type:"dispute",id:du});
});
