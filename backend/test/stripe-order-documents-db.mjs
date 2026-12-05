import assert from 'node:assert/strict';
import {actorTxn} from '../cloud/purchase-chats.mjs';
import {stripeOrderDocument} from '../cloud/stripe-order-documents.mjs';

export async function assertStripeOrderDocuments({root,publicPool,buyer,founder,other}) {
 assert.ok(process.env.ESHOP_DISPOSABLE_DB==='yes');
 const idFor=async(condition)=>(await root.query("SELECT checkout_id,amount_minor FROM shop.stripe_order_attempts WHERE provider_mode='sandbox' AND buyer_id=$1 AND "+condition+" ORDER BY created_at LIMIT 1",[buyer.user.id])).rows[0];
 const paid=await idFor("payment_intent_id='pi_checkoutFixturePaidOnce'");
 const expired=await idFor("status='expired'");
 assert.ok(paid&&expired);
 const as=(actor,id)=>stripeOrderDocument(publicPool,actor.user,id);
 const doc=(actor,id)=>actorTxn(publicPool,actor.user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor.user.id]);
  return (await c.query('SELECT shop.stripe_order_document($1) AS doc',[id])).rows[0].doc;
 });
 assert.equal((await publicPool.query('SELECT shop.stripe_order_document($1) AS doc',[paid.checkout_id])).rows[0].doc,null);
 const record=await doc(buyer,paid.checkout_id);
 assert.equal(record.capturedMinor,paid.amount_minor);
 assert.equal(record.refundedMinor,paid.amount_minor,'the two separately provider-confirmed refunds add up');
 assert.equal(record.orders.length,2);
 assert.equal(record.scope,'checkout');
 assert.ok(record.orders.every(x=>x.items.length===1&&x.capturedMinor===x.refundedMinor));
 const html=await as(buyer,paid.checkout_id);
 assert.doesNotMatch(html,/pi_checkout|evt_fixture|customer fixture|Disposable Stripe refund fixture|example\.invalid|re_fixture/);
 const child=(await root.query('SELECT order_id FROM shop.stripe_order_items WHERE checkout_id=$1 LIMIT 1',[paid.checkout_id])).rows[0].order_id;
 assert.equal((await doc(buyer,child)).scope,'order');
 for(const actor of [other,founder]){
  await assert.rejects(()=>as(actor,paid.checkout_id),{status:404});
  await assert.rejects(()=>as(actor,child),{status:404});
 }
 await assert.rejects(()=>as(buyer,expired.checkout_id),{status:404});
 await assert.rejects(()=>stripeOrderDocument(publicPool,{},paid.checkout_id),{status:401});
 await assert.rejects(()=>as(buyer,'bogus'),{status:400});
 await assert.rejects(()=>publicPool.query('SELECT * FROM shop.stripe_refund_jobs'),{code:'42501'});
 console.log('PASS Stripe buyer document: grouped and individual verified capture/refunds; private, Sandbox-only, no PII, expired/outsider denied.');
}
