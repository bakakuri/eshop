import test from 'node:test';
import assert from 'node:assert/strict';
import {createStripeReconciler} from '../cloud/stripe-reconciler.mjs';

test('waits for verified Terminal states, never creates a refund or charges, and isolates provider permission failures',async()=>{
 const done=[], applied=[], leases=[];
 const now=()=>Date.parse('2026-12-05T05:30:00Z');
 const pending=[
  {orderId:'recover',attemptId:'a1',sessionId:null,lease:'1',expiresAt:'2026-12-05T05:00:00Z'},
  {orderId:'no-match',attemptId:'a2',sessionId:null,lease:'2',expiresAt:'2026-12-05T05:00:00Z'},
  {orderId:'look',attemptId:'a3',sessionId:'cs_open',lease:'3',expiresAt:'2026-12-05T05:00:00Z'}
 ];
 const jobs=[{orderId:'p1',jobId:'missing-refund',lease:'4',createdAt:'2026-12-05T05:00:00Z'},
  {orderId:'p2',jobId:'verified-refund',providerId:'re_a',lease:'5'}];
 const provider={mode:'sandbox',
  findCheckout:async r=>r.orderId==='recover'?{sessionId:'cs_paid',expiresAt:Date.parse(r.expiresAt)}:null,
  status:async (r,id)=>id==='cs_paid'?{state:'paid',paymentIntentId:'pi_test'}:{state:'pending'},
  findRefund:async()=>null,readRefund:async()=>({providerId:'re_a',status:'succeeded',paymentIntentId:'pi_test',amountMinor:400,currency:'GEL'}),
  listDisputes:async()=>{throw Object.assign(Error('forbidden'),{code:'stripe_permission_denied'});}
 };
 const providerPool={query:async(sql,params)=>{
  if(sql.includes('claim_reconcile')){
   leases.push(params);
   const v={checkout:pending,refund:jobs,dispute:[{orderId:'paid',paymentIntentId:'pi_denied',lease:'6'}]}[params[0]];
   return {rows:v.map(result=>({result}))};
  }
  if(sql.includes('finish_reconcile')){done.push(params);return {rows:[{result:true}]};}
  if(sql.includes('bind_session'))return {rows:[{result:true}]};
  applied.push(params);
  return {rows:[{result:{state:sql.includes('apply_refund')?params[2]:params[3]}}]};
 }};
 const reconcile=createStripeReconciler({provider,providerPool,now});
 assert.deepEqual(await reconcile.once(),{checked:3,not_visible:2,provider_error:0,mismatch:0,permission_denied:1,lease_lost:0});
 assert.deepEqual(applied,[['recover','a1','cs_paid','paid','pi_test'],['verified-refund','re_a','succeeded','pi_test',400,'GEL']]);
 assert.equal(done.length,6);
 assert.ok(leases.every(args=>args[1]==='sandbox'&&args[2]===3));
 assert.throws(()=>createStripeReconciler({provider:{mode:'live'},providerPool}));
});
