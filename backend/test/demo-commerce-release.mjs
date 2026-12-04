import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function assertDemoCommerce({root,req,buyer,seller,outsider,founder,productId}){
 const base='/api/v1/account/demo-commerce';
 const selection={items:[{productId,quantity:1,options:[]}],delivery:'courier',city:'tbilisi',coupon:'DEMO5',useCredit:true};
 const before=async()=>(await root.query(`SELECT
  (SELECT jsonb_agg(to_jsonb(i)) FROM shop.product_inventory i WHERE i.product_id=$1) AS inventory,
  (SELECT count(*)::int FROM shop.purchase_chat_threads) AS chats,
  (SELECT count(*)::int FROM shop.local_orders) AS orders,
  (SELECT count(*)::int FROM shop.store_reward_ledger) AS credits`,[productId])).rows[0];
 const snapshot=await before();
 const post=(actor,data,status=200)=>req(base,actor,data,false,status);
 const details=(actor,id,role='buyer',status=200)=>req(base+'?id='+id+'&role='+role,actor,undefined,false,status);
 const list=(actor,role,status=200)=>req(base+'?role='+role,actor,undefined,false,status);
 await req(base,null,undefined,false,401);await list(outsider,'admin',403);await list(outsider,'seller',403);
 await req(base,buyer,{action:'quote',...selection},true,403);
 await post(buyer,{action:'quote',...selection,number:'fake'},400);
 const q=(await post(buyer,{action:'quote',...selection})).quote;
 assert.deepEqual([q.currency,q.shippingMinor,q.discountMinor,q.creditMinor],['GEL',500,Math.floor(q.subtotalMinor*.05),300]);
 assert.equal(q.totalMinor,q.subtotalMinor+q.shippingMinor-q.discountMinor-q.creditMinor);
 assert.equal(q.stock,undefined);
 const id=randomUUID();
 const start={action:'create',...selection,id,expected:q.token,outcome:'delay'};
 await post(buyer,{...start,expected:'0'.repeat(64)},409);
 const pending=(await post(buyer,start)).order;assert.equal(pending.paymentStatus,'pending');
 assert.equal((await post(buyer,start)).order.id,id);
 await details(outsider,id,'buyer',404);await details(seller,id,'seller',404);
 assert.equal((await list(seller,'seller')).orders.length,0);
 const pay={action:'pay',id};
 await post(outsider,pay,404);
 assert.equal((await post(buyer,pay)).order.paymentStatus,'processing');
 assert.equal((await post(buyer,pay)).order.paymentStatus,'processing');
 // Simulate passage of time without sleeping against external services.
 await root.query("UPDATE shop.demo_commerce_orders SET check_after=clock_timestamp()-interval '1 second' WHERE id=$1",[id]);
 const paid=await Promise.all([post(buyer,pay),post(buyer,pay)]);
 assert.ok(paid.every(x=>x.order.paymentStatus==='paid'));
 assert.equal(paid[1].order.events.filter(x=>x.kind==='payment_paid').length,1);
 assert.equal((await list(seller,'seller')).orders.find(x=>x.id===id).role,'seller');
 assert.equal((await list(founder,'admin')).orders.find(x=>x.id===id).role,'admin');
 const message='Disposable chat fixture';
 await post(buyer,{action:'message',id,text:message,role:'buyer'});
 assert.equal((await details(seller,id,'seller')).order.events.at(-1).text,message);
 await post(outsider,{action:'message',id,text:'Denied',role:'seller'},404);
 await post(buyer,{action:'fulfill',id,status:'preparing',role:'buyer'},403);
 await post(seller,{action:'fulfill',id,status:'preparing',role:'seller'});
 await post(seller,{action:'fulfill',id,status:'shipped',role:'seller'},400);
 await post(seller,{action:'fulfill',id,status:'shipped',role:'seller',tracking:'DEMO-123'});
 const delivered=(await post(buyer,{action:'fulfill',id,status:'delivered',role:'buyer'})).order;
 assert.equal(delivered.fulfillmentStatus,'delivered');
 assert.equal(delivered.points,Math.floor((q.subtotalMinor-q.creditMinor-q.discountMinor)/100));
 const dispute={action:'dispute',id,reason:'Disposable test dispute'};
 await post(outsider,dispute,404);
 assert.equal((await post(buyer,dispute)).order.dispute.status,'open');
 assert.equal((await post(buyer,dispute)).order.events.filter(x=>x.kind==='dispute_opened').length,1);
 assert.equal((await list(founder,'admin')).orders.find(x=>x.id===id).disputeStatus,'open');
 const resolution={action:'resolve_dispute',id,reason:'Reviewed in sandbox'};
 await post(seller,resolution,404);
 assert.equal((await post(founder,resolution)).order.dispute.status,'resolved');
 assert.equal((await details(buyer,id)).order.dispute.resolution,'Reviewed in sandbox');
 const requested=(await post(buyer,{action:'return',id,amountMinor:400,reason:'Disposable partial refund'})).order.returns[0];
 const refund={action:'refund',id,returnId:requested.id,decision:'approved',reason:'Approved in sandbox'};
 await post(seller,refund,403);
 const partial=(await post(founder,refund)).order;
 assert.equal(partial.paymentStatus,'partially_refunded');assert.equal(partial.refundedMinor,400);
 assert.equal((await post(founder,refund)).order.refundedMinor,400);
 const remaining=(await post(buyer,{action:'return',id,amountMinor:q.totalMinor-400,reason:'Disposable full refund remainder'})).order.returns.find(x=>x.status==='pending');
 const done=(await post(founder,{...refund,returnId:remaining.id})).order;
 assert.equal(done.paymentStatus,'refunded');assert.equal(done.points,0);
 const pickup={...selection,delivery:'pickup',city:'',useCredit:false,coupon:''};
 const pq=(await post(buyer,{action:'quote',...pickup})).quote;
 assert.equal(pq.shippingMinor,0);
 const declineId=randomUUID();
 await post(buyer,{action:'create',...pickup,id:declineId,expected:pq.token,outcome:'decline'});
 assert.equal((await post(buyer,{action:'pay',id:declineId})).order.paymentStatus,'declined');
 assert.ok(!(await list(seller,'seller')).orders.some(x=>x.id===declineId));
 const expiredId=randomUUID();
 await post(buyer,{action:'create',...pickup,id:expiredId,expected:pq.token,outcome:'approve'});
 // Move the deadline back in the same disposable fixture.
 await root.query("UPDATE shop.demo_commerce_orders SET held_until=clock_timestamp()-interval '1 second' WHERE id=$1",[expiredId]);
 assert.equal((await post(buyer,{action:'pay',id:expiredId})).order.paymentStatus,'expired');
 assert.deepEqual(await before(),snapshot,'demo never touches actual inventory, orders, chats or credit');
 console.log('PASS order-first demo: verified prices, idempotent and delayed payments, role-scoped chat and controls, tracking, two-stage refund, decline, expiry, no live-ledger writes');
}
