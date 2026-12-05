import test from 'node:test';
import assert from 'node:assert/strict';
import {createStripeOrderService} from '../cloud/stripe-order-service.mjs';

const orderId='order-fixture',attemptId='attempt-fixture',sessionId='session-fixture';
const make=()=>{
 let row={orderId,attemptId,providerMode:'sandbox',amountMinor:450000,currency:'GEL',state:'reserved',expiresAt:'2026-12-05T05:35:00Z'};
 const recorded=[],seen=new Set();let cleared=false;
 const provider={mode:'sandbox',
  start:async(q,{origin,expiresAt})=>{assert.equal(q.amountMinor,450000);assert.equal(q.currency,'GEL');assert.equal(origin,'https://sandbox.example');assert.ok(expiresAt);return {sessionId,url:'https://checkout.stripe.com/fixture',expiresAt};},
  status:async(q,id)=>{assert.equal(q.orderId,orderId);assert.equal(id,sessionId);return {sessionId,state:'paid',paymentIntentId:'intent-fixture'};},
  expire:async(q,id)=>{assert.equal(id,sessionId);assert.equal(q.attemptId,attemptId);cleared=true;return {sessionId,state:'expired'};},
  authenticatedEvent:(raw)=>raw===null?null:({eventId:'evt-fixture',orderId,attemptId,sessionId})
 };
 const store={
  readBuyerAttempt:async(user,id)=>user==='buyer'&&id===orderId?row:null,
  bindSession:async(p)=>{row={...row,sessionId:p.sessionId};},
  readWebhookAttempt:async()=>row,
  applyProviderResult:async(r)=>{
   if(r.eventId&&seen.has(r.eventId))return {duplicate:true};
   if(r.eventId)seen.add(r.eventId);
   if(r.state==='expired')assert.equal(cleared,true);
   recorded.push(r);return {state:r.state};
  }
 };
 return {svc:createStripeOrderService({provider,store,origin:'https://sandbox.example'}),recorded};
};
test('buyer acts only on own reserved checkout; no payment is recorded from start',async()=>{
 const {svc,recorded}=make();
 await assert.rejects(svc.start('other',orderId),{status:404});
 assert.equal(await svc.start('buyer',orderId).then(x=>x.url),'https://checkout.stripe.com/fixture');
 assert.deepEqual(recorded,[]);
 assert.equal((await svc.refresh('buyer',orderId)).state,'paid');
});
test('unrelated event ignored; early event retried; duplicate handling delegated to durable transaction',async()=>{
 const {svc,recorded}=make();
 assert.deepEqual(await svc.receive(null),{ignored:true});
 await assert.rejects(svc.receive(Buffer.from('event')),{status:503});
 await svc.start('buyer',orderId);
 assert.equal((await svc.receive(Buffer.from('event'))).state,'paid');
 assert.deepEqual(await svc.receive(Buffer.from('event')),{duplicate:true});
 assert.equal(recorded.length,1);
});
test('cancel refuses to release an unbound reservation and waits for Stripe expiration',async()=>{
 const {svc,recorded}=make();
 await assert.rejects(svc.cancel('buyer',orderId),{status:409});
 assert.deepEqual(recorded,[]);
 await svc.start('buyer',orderId);
 assert.equal((await svc.cancel('buyer',orderId)).state,'expired');
});
