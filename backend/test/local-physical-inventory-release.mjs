import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Caller must supply fresh products in two approved stores (products[0] in
// sellerStore); only run with the disposable release PostgreSQL fixture.
export async function assertLocalPhysicalInventory({root,req,buyer,other,seller,founder,products,sellerStore}){
 const db = new URL(process.env.DATABASE_URL);
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(db.hostname));
 assert.equal(products.length,2);
 assert.notEqual(buyer.user.id,other.user.id);
 const [last,peer] = products;
 const path='/api/v1/account/local-commerce';
 const post=(actor,data,status=200)=>req(path,actor,data,false,status);
 const choice=(ids)=>({items:ids.map(productId=>({productId,quantity:1,options:[]})),delivery:'pickup',useCredit:false});
 const split=choice(products),single=choice([last]);
 const quote=(actor,selection)=>post(actor,{action:'quote',...selection});
 const attempt=(selection,offer)=>({action:'create',...selection,id:randomUUID(),expected:offer.quote.token});
 const stock=async()=>Object.fromEntries((await root.query(
  'SELECT product_id,on_hand,reserved FROM shop.product_inventory WHERE product_id=ANY($1)',[products]
 )).rows.map(r=>[r.product_id,[r.on_hand,r.reserved]]));
 const expected=(a,b,c,d)=>({[last]:[a,b],[peer]:[c,d]});
 const orderCount=async()=>Number((await root.query(`SELECT count(*) n FROM shop.demo_commerce_orders o WHERE EXISTS (
  SELECT 1 FROM jsonb_array_elements(o.quote->'items') j WHERE j->>'id'=ANY($1)
 )`,[products])).rows[0].n);
 assert.equal(await orderCount(),0,'physical inventory fixture products must be unused');
 assert.equal((await root.query('UPDATE shop.product_inventory SET on_hand=1,reserved=0,verified=true WHERE product_id=$1',[last])).rowCount,1);
 assert.equal((await root.query('UPDATE shop.product_inventory SET on_hand=2,reserved=0,verified=true WHERE product_id=$1',[peer])).rowCount,1);
 assert.deepEqual(await stock(),expected(1,0,2,0));

 // Both valid quotes are obtained before racing; can't permit two checkouts
 // or leave a partial order/hold for the other store in the losing cart.
 const offers=await Promise.all([quote(buyer,split),quote(other,split)]);
 const attempts=offers.map(o=>attempt(split,o));
 const actors=[buyer,other];
 const result=await Promise.allSettled(attempts.map((order,i)=>post(actors[i],order)));
 const winner=result.findIndex(x=>x.status==='fulfilled'), loser=winner===0?1:0;
 assert.ok(winner>=0,'one concurrent checkout must succeed');
 assert.equal(result[loser].status,'rejected','two buyers cannot reserve the last physical unit');
 assert.equal(result[loser].reason.actual,409,'oversell responds as a conflict, not a server error');
 assert.equal(await orderCount(),2,'exactly the winning checkout’s two child orders exist');
 const winning=attempts[winner],actor=actors[winner];
 const order=result[winner].value.order;
 assert.equal(order.children.length,2);
 assert.equal(order.children.find(x=>x.storeId===sellerStore)?.paymentStatus,'pending');
 assert.deepEqual(await stock(),expected(1,1,2,1),'physical availability changes for both stores atomically');
 await assert.rejects(root.query('DELETE FROM shop.product_inventory WHERE product_id=$1',[last]),{code:'PT422'});
 assert.deepEqual((await post(actor,winning)).order.children,order.children,'retry returns the same children');
 assert.deepEqual(await stock(),expected(1,1,2,1),'retry cannot reserve twice');
 await req(path+'?id='+attempts[loser].id,actors[loser],undefined,false,404);
 await post(actor,{action:'cancel',id:winning.id});
 assert.deepEqual(await stock(),expected(1,0,2,0),'cancelling the split releases both reservations');
 await post(actor,{action:'cancel',id:winning.id});
 assert.deepEqual(await stock(),expected(1,0,2,0),'repeated cancellation cannot release twice');

 const placePaid=async (payer)=>{
  const local=attempt(single,await quote(payer,single));
  assert.equal((await post(payer,local)).order.paymentStatus,'pending');
  assert.deepEqual(await stock(),expected(1,1,2,0));
  const result=await post(payer,{action:'pay',id:local.id});
  assert.equal(result.order.paymentStatus,'paid');
  assert.equal(result.moneyMoved,false);
  assert.deepEqual(await stock(),expected(1,1,2,0),'confirmation keeps the reservation until goods leave');
  return local.id;
 };
 const refundOne=async (payer,id)=>{
  const lines=[{line:0,quantity:1}];
  const {quote:estimate}=await post(payer,{action:'return_quote',id,lines});
  const requested=(await post(payer,{action:'return_lines',id,lines,expected:estimate.token,reason:'Disposable inventory return fixture'})).order.returns.find(r=>r.status==='pending');
  assert.ok(requested?.id);
  const action={action:'refund',id,returnId:requested.id,decision:'approved',reason:'Approved disposable inventory return fixture'};
  await post(seller,action,403);
  const response=await post(founder,action);
  assert.equal(response.order.paymentStatus,'refunded');
  assert.equal(response.moneyMoved,false);
  return action;
 };

 const canceledBeforeDispatch=await placePaid(actors[loser]);
 const refundBeforeDispatch=await refundOne(actors[loser],canceledBeforeDispatch);
 assert.deepEqual(await stock(),expected(1,0,2,0),'approved full return before shipping releases without decrementing on-hand');
 await post(founder,refundBeforeDispatch);
 assert.deepEqual(await stock(),expected(1,0,2,0),'a repeated decision cannot release twice');

 const shipped=await placePaid(actor);
 await post(actor,{action:'fulfill',id:shipped,status:'preparing',role:'buyer'},403);
 await post(seller,{action:'fulfill',id:shipped,status:'preparing',role:'seller'});
 assert.deepEqual(await stock(),expected(1,1,2,0),'preparing does not consume stock');
 const dispatch={action:'fulfill',id:shipped,status:'shipped',role:'seller',tracking:'INVENTORY-LOCAL'};
 assert.equal((await post(seller,dispatch)).order.fulfillmentStatus,'shipped');
 assert.deepEqual(await stock(),expected(0,0,2,0),'dispatch consumes exactly one reserved physical unit');
 await post(seller,dispatch);
 assert.deepEqual(await stock(),expected(0,0,2,0),'repeated dispatch does not decrement twice');
 await post(actor,{action:'fulfill',id:shipped,status:'delivered',role:'buyer'});
 assert.deepEqual(await stock(),expected(0,0,2,0),'delivery cannot consume the already dispatched stock');
 const refundAfterDispatch=await refundOne(actor,shipped);
 assert.deepEqual(await stock(),expected(0,0,2,0),'financial refund after dispatch does not prove a physical return');
 await post(founder,refundAfterDispatch);
 assert.deepEqual(await stock(),expected(0,0,2,0),'no double mutation on refund retry');
 await post(actors[loser],{action:'quote',...single},409);
 // Exercise the scheduled command independently of the quote-triggered fallback.
 const peerChoice=choice([peer]);
 const catalogPeer=async()=>{
  const {products}=await req('/data.json',null);
  const row=products.find(product=>product.id===peer);
  assert.ok(row,'inventory fixture must be visible in the public catalog');
  return row.stock;
 };
 for(const release of ['scheduled','quote']){
  const expired=attempt(peerChoice,await quote(other,peerChoice));
  await post(other,expired);
  assert.deepEqual(await stock(),expected(0,0,2,1));
  assert.equal(await catalogPeer(),1);
  await root.query("UPDATE shop.demo_commerce_orders SET held_until=now()-interval '1 second' WHERE id=$1",[expired.id]);
  if(release==='scheduled'){
   await Promise.all([
    root.query('SELECT shop.expire_local_checkout_inventory()'),
    root.query('SELECT shop.expire_local_checkout_inventory()')
   ]);
  }else await quote(other,peerChoice);
  assert.deepEqual(await stock(),expected(0,0,2,0));
  assert.equal(await catalogPeer(),2,'catalog requests see recovered stock immediately after a sweep');
  const lost=(await req(path+'?id='+expired.id,other)).order;
  assert.equal(lost.paymentStatus,'expired');
  assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.demo_commerce_events WHERE order_id=$1 AND kind='payment_expired'",[expired.id])).rows[0].n,1);
 }

 // A partial cancellation before dispatch releases exactly the cancelled line quantity.
 const doublePeer={...peerChoice,items:[{...peerChoice.items[0],quantity:2}]};
 const partialOrder=attempt(doublePeer,await quote(other,doublePeer));
 await post(other,partialOrder);
 await post(other,{action:'pay',id:partialOrder.id});
 assert.deepEqual(await stock(),expected(0,0,2,2));
 const half=[{line:0,quantity:1}];
 const halfQuote=(await post(other,{action:'return_quote',id:partialOrder.id,lines:half})).quote;
 const pending=(await post(other,{action:'return_lines',id:partialOrder.id,lines:half,expected:halfQuote.token,reason:'Cancel one unit prior to shipment'})).order.returns.find(r=>r.status==='pending');
 const partial=(await post(founder,{action:'refund',id:partialOrder.id,returnId:pending.id,decision:'approved',reason:'Confirmed partial cancellation'})).order;
 assert.equal(partial.paymentStatus,'partially_refunded');
 assert.deepEqual(await stock(),expected(0,0,2,1),'one cancelled unit is immediately available');
 console.log('PASS physical inventory: concurrent last unit, atomic seller split, idempotency, expiry, partial cancellation, dispatch and refund boundaries.');
}
