import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function assertFounderCommerceHealth({root,req,founder,buyer,publicPool,storeId}){
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
 const actor=founder.user.id;
 const path='/api/v1/admin/release-readiness?userId='+actor;
 const row=async()=>((await req(path,founder)).operations?.launch?.stores||[]).find(x=>x.id===storeId);
 await req(path,null,undefined,false,403);
 await req(path,buyer,undefined,false,403);
 await req(path,founder,{storeId,kind:'contact',confirmed:true},true,403);
 await req(path,founder,{storeId,kind:'contact',confirmed:true,details:'must not accept arbitrary text'},false,400);
 await req(path,founder,{storeId:randomUUID(),kind:'contact',confirmed:true},false,404);
 assert.equal((await row()).contactConfirmed,false);
 assert.deepEqual(await req(path,founder,{storeId,kind:'contact',confirmed:true}),{ok:true});
 assert.equal((await row()).contactConfirmed,true);
 assert.deepEqual(await req(path,founder,{storeId,kind:'contact',confirmed:false}),{ok:true});
 assert.equal((await row()).contactConfirmed,false);
 assert.equal((await row()).returnsConfirmed,false);
 const scope=(await req(path,founder)).operations;
 assert.ok(Number.isInteger(scope.simulationOrderCount)&&scope.simulationOrderCount>0);
 assert.ok(Number.isInteger(scope.brokenPhotoReferences));
 assert.ok(scope.reconciliations.live&&scope.reconciliations.sandbox);
 await assert.rejects(publicPool.query('SELECT shop.founder_commerce_health($1)',[actor]),{code:'42501'});
 const c=await root.connect();
 try{
  await c.query('BEGIN');
  const get=async id=>(await c.query('SELECT shop.founder_commerce_health($1) AS report',[id])).rows[0].report;
  assert.deepEqual(await get(buyer.user.id),{error:'founder_required'});
  const snapshot=await get(actor);
  const marker='pi_fixture'+randomUUID().replaceAll('-','');
  await c.query(`INSERT INTO shop.stripe_order_attempts(checkout_id,buyer_id,provider_mode,amount_minor,currency,expires_at,status,payment_intent_id)
   VALUES($1,$2,'sandbox',1234,'GEL',now()+interval '1 hour','paid',$3)`,[randomUUID(),buyer.user.id,marker]);
  const changed=await get(actor);
  assert.equal(changed.reconciliation.sandbox.paidWithoutOrder,snapshot.reconciliation.sandbox.paidWithoutOrder+1);
  assert.deepEqual(changed.reconciliation.live,snapshot.reconciliation.live);
  assert.equal(changed.simulationOrderCount,snapshot.simulationOrderCount);
  assert.ok(!JSON.stringify(changed).includes(marker));
 }finally{await c.query('ROLLBACK');c.release();}
 console.log('PASS founder commerce health: checklist writes/RBAC, tagged reconciliation, provider-state privacy, diagnostics without disclosure.');
}
