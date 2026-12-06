import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createLocalServer} from '../src/local-server.mjs';
export async function assertStorefrontRehearsal({root,publicPool,providerPool,buyer,seller,founder,productId}){
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.equal(founder.user.role,'customer');
 assert.equal(founder.user.founder,true);
 assert.ok(['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
 const session='cs_test_ProofFixtureOrder487532',proof='b'.repeat(64),path='/api/v1/account/storefront-rehearsal',
  list='/api/v1/account/local-commerce',notices='/api/v1/account/demo-order-notices';
 const stock=async()=>((await root.query("SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1",[productId])).rows[0]);
 const inventory=await stock();
 const {rows:[pr]}=await root.query("SELECT payload->>'price' AS price FROM shop.catalog_products WHERE id=$1",[productId]);
 const amount=Math.round(Number(pr.price)*100);
 assert.ok(amount>=100);
 let state='pending',checks=0;
 const hosts=[];const config={origin:'',provider:async body=>{
  if(body.action==='start'){assert.equal(body.items[0].productId,productId);return {url:'https://checkout.stripe.com/c/pay/'+session};}
  assert.equal(body.session,session);assert.equal(body.proof,proof);checks++;
  return {state,amount};
 }};
 const server=createLocalServer(publicPool,{cloud:true,publicCloud:true,hosts,ownerPool:providerPool,stripeOrdersOnly:true,trialConfiguration:config});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 hosts.push('127.0.0.1:'+server.address().port);config.origin='https://'+hosts[0];
 async function req(url,actor,data,status=200,origin=config.origin){
  const res=await fetch('http://'+hosts[0]+url,{method:data?'POST':'GET',headers:{
   ...(actor?{cookie:'eshop_local_session='+actor.token}:{}),...(data?{origin,'content-type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
  const payload=await res.json();assert.equal(res.status,status,JSON.stringify(payload));return payload;
 }
 try{
  assert.deepEqual(await req('/api/v1/stripe/mode'),{mode:'off',rehearsal:true});
  assert.equal((await publicPool.query("SELECT has_table_privilege('shop.storefront_rehearsal_attempts','SELECT') AS read")).rows[0].read,false);
  const items=[{productId,quantity:1,options:[]}], start={action:'start',nonce:randomUUID(),items}, finish={action:'status',session,proof};
  await req(path,null,start,401);
  await req(path,buyer,start,403,'https://different.invalid');
  await req(path,buyer,start);
  await req(path,buyer,start,409);
  await req(path,seller,finish,404);
  assert.equal(checks,0);
  assert.equal((await req(path,buyer,finish)).state,'pending');
  assert.equal((await req(list+'?role=buyer',buyer)).orders.length,0);
  state='paid';
  const one=await req(path,buyer,finish);
  assert.equal(one.orders.length,1);const [id]=one.orders;
  assert.deepEqual((await req(path,buyer,finish)).orders,[id]);
  assert.equal(checks,2);
  for(const [role,actor] of [['buyer',buyer],['seller',seller],['admin',founder]]){
   assert.equal((await req(list+'?role='+role,actor)).orders[0].id,id);
   const detail=(await req(list+'?role='+role+'&id='+id,actor)).order;
   assert.equal(detail.rehearsal,true);assert.equal(detail.paymentStatus,'paid');
  }
  await req(list+'?role=admin',buyer,undefined,403);
  assert.equal((await req(list+'?role=seller',buyer)).orders.length,0);
  for(const [role,actor] of [['seller',seller],['admin',founder]]){
   const mail=await req(notices,actor);
   const event=mail.notices[0];assert.equal(mail.unreadPayments,1);assert.equal(event.role,role);assert.equal(event.orderId,id);
   await req(notices,actor,{action:'read',eventId:event.eventId});
   assert.equal((await req(notices+'?view=summary',actor)).unreadPayments,0);
  }
  await req(list,buyer,{action:'confirm_receipt',id},409);
  await req(list,seller,{action:'fulfill',role:'seller',id,status:'shipped'},409);
  await req(list,seller,{action:'fulfill',role:'seller',id,status:'preparing'});
  await req(list,seller,{action:'fulfill',role:'seller',id,status:'shipped'});
  assert.equal((await req(notices,buyer)).notices[0].kind,'fulfillment_shipped');
  await req(list,buyer,{action:'confirm_receipt',id});
  assert.equal((await req(list+'?role=admin&id='+id,founder)).order.fulfillmentStatus,'delivered');
  assert.deepEqual(await stock(),inventory);
  const lockedHosts=[],lockedConfig={...config,readOnly:true,provider:async()=>assert.fail('provider called in archive mode')};
  const locked=createLocalServer(publicPool,{cloud:true,publicCloud:true,hosts:lockedHosts,ownerPool:providerPool,stripeOrdersOnly:true,trialConfiguration:lockedConfig});
  await new Promise(resolve=>locked.listen(0,'127.0.0.1',resolve));
  lockedHosts.push('127.0.0.1:'+locked.address().port);lockedConfig.origin='https://'+lockedHosts[0];
  const lockedReq=async (url,actor,data,status=200)=>{
   const response=await fetch('http://'+lockedHosts[0]+url,{method:data?'POST':'GET',headers:{
    ...(actor?{cookie:'eshop_local_session='+actor.token}:{}),...(data?{origin:lockedConfig.origin,'content-type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
   const result=await response.json();assert.equal(response.status,status,JSON.stringify(result));return result;
  };
  try{
   assert.deepEqual(await lockedReq('/api/v1/stripe/mode'),{mode:'off'});
   await lockedReq(path,buyer,start,410);
   await lockedReq(path,buyer,finish,410);
   assert.ok(!(await lockedReq(list+'?role=buyer',buyer)).orders.some(order=>order.id===id));
   assert.ok((await lockedReq(list+'?role=buyer&view=trial-history',buyer)).orders.some(order=>order.id===id));
   const archived=(await lockedReq(list+'?role=buyer&id='+id,buyer)).order;
   assert.equal(archived.rehearsalReadOnly,true);
   assert.equal(archived.fulfillmentStatus,'delivered');
   await lockedReq(list+'?role=buyer&view=trial-history',null,undefined,401);
   await lockedReq(list,seller,{action:'fulfill',role:'seller',id,status:'shipped'},409);
   await lockedReq(list,buyer,{action:'confirm_receipt',id},409);
   assert.equal((await lockedReq(notices+'?view=summary',seller)).unreadPayments,0);
   assert.deepEqual(await stock(),inventory);
  }finally{await new Promise(r=>{locked.close(r);locked.closeAllConnections();});}
  console.log('Main storefront rehearsal: provider proof, exact actor, idempotent shared order, notifications, shipping/receipt; inventory unchanged.');
 }finally{await new Promise(r=>{server.close(r);server.closeAllConnections();});}
}
