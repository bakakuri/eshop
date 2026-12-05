import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Tests only synthetic fixtures in the disposable release runner.
export async function assertStripeContactRetention(c,{buyerId,storeId}){
 const destination={recipient:'Synthetic recipient',street:'Fixture lane 42',phone:'+995555000000',postalCode:'0101'};
 const purge=async()=>(await c.query('SELECT shop.purge_delivered_checkout_contacts() AS n')).rows[0].n;
 const hasAddress=async id=>(await c.query('SELECT EXISTS(SELECT 1 FROM shop.local_checkout_delivery WHERE order_id=$1) AS present',[id])).rows[0].present;
 assert.equal((await c.query('SELECT retention_days FROM shop.local_checkout_contact_retention WHERE singleton')).rows[0].retention_days,null);
 async function fixture({dispute=null,refund=null,recent=false,provider=true}={}){
  const id=randomUUID(), suffix=id.replaceAll('-','');
  await c.query(`INSERT INTO shop.demo_commerce_orders
   (id,buyer_id,store_id,quote,test_outcome,payment_status,fulfillment_status,held_until,created_at,updated_at,tracking)
   VALUES($1,$2,$3,'{"inventoryMode":"physical-v1","delivery":"courier","items":[],"discountMinor":0,"creditMinor":0}','approve','paid','delivered',
    now(),now()-interval '90 days',now()-interval '80 days','PRESERVE-TRACKING')`,[id,buyerId,storeId]);
  await c.query('INSERT INTO shop.local_checkout_delivery(order_id,destination) VALUES($1,$2)',[id,destination]);
  await c.query(`INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,at)
   VALUES($1,'receipt_confirmed','buyer',now()-interval '75 days')`,[id]);
  if(provider){
   await c.query(`INSERT INTO shop.stripe_order_attempts
    (checkout_id,buyer_id,provider_mode,amount_minor,currency,expires_at,status,payment_intent_id)
    VALUES($1,$2,'sandbox',1234,'GEL',now(),'paid',$3)`,[id,buyerId,'pi_'+suffix]);
   await c.query('INSERT INTO shop.stripe_order_items(checkout_id,order_id) VALUES($1,$1)',[id]);
  }
  if(dispute)await c.query(`INSERT INTO shop.stripe_card_disputes(provider_id,checkout_id,status,updated_at)
   VALUES($1,$2,$3,now()-make_interval(days=>$4::int))`,['du_'+suffix,id,dispute,recent?1:45]);
  if(refund)await c.query(`INSERT INTO shop.stripe_refund_jobs(order_id,kind,requested_by,reason,amount_minor,provider_id,status,updated_at)
   VALUES($1,'dispute',$2,'Synthetic refund',1234,$3,$4,now()-make_interval(days=>$5::int))`,
   [id,buyerId,refund==='queued'?null:'re_'+suffix,refund,recent?1:45]);
  return id;
 }
 const safe=[await fixture(), await fixture({dispute:'won'}),await fixture({refund:'succeeded'}),await fixture({provider:false})];
 const kept=[
  await fixture({dispute:'needs_response'}),await fixture({dispute:'warning_under_review'}),
  await fixture({dispute:'lost',recent:true}),await fixture({refund:'requires_action'}),
  await fixture({refund:'queued'}),await fixture({refund:'succeeded',recent:true})
 ];
 assert.equal(await purge(),0);
 assert.ok((await Promise.all([...safe,...kept].map(hasAddress))).every(Boolean));
 await c.query('UPDATE shop.local_checkout_contact_retention SET retention_days=30 WHERE singleton');
 try{
  assert.equal(await purge(),safe.length);
  assert.ok((await Promise.all(safe.map(hasAddress))).every(v=>!v));
  assert.ok((await Promise.all(kept.map(hasAddress))).every(Boolean));
  assert.equal((await c.query(`SELECT tracking FROM shop.demo_commerce_orders WHERE id=$1`,[safe[0]])).rows[0].tracking,'PRESERVE-TRACKING');
  assert.equal((await c.query('SELECT count(*)::int AS n FROM shop.demo_commerce_events WHERE order_id=$1',[safe[0]])).rows[0].n,1);
  assert.equal(await purge(),0);
 }finally{await c.query('UPDATE shop.local_checkout_contact_retention SET retention_days=NULL WHERE singleton');}
 for(const role of ['eshop_public_app','eshop_owner_runtime']){
  assert.equal((await c.query(`SELECT has_function_privilege($1,'shop.purge_delivered_checkout_contacts()','EXECUTE') AS allowed`,[role])).rows[0].allowed,false);
 }
 console.log('PASS Stripe delivery contact retention: default off, expired eligible contacts removed, active/recent provider cases held, tracking and history retained.');
}
