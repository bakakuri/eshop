import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function assertDemoMarketplaceCheckout({root,req,buyer,seller,founder,products,sellerStore}){
 const path='/api/v1/account/demo-commerce';
 const post=(actor,data,status=200)=>req(path,actor,data,false,status);
 const get=(actor,id,role='buyer',status=200)=>req(path+'?id='+id+'&role='+role,actor,undefined,false,status);
 const selection={items:products.map(productId=>({productId,quantity:1,options:[]})),
  delivery:'courier',city:'tbilisi',coupon:'DEMO5',useCredit:true};
 const before=async()=>(await root.query("SELECT product_id,on_hand,reserved FROM shop.product_inventory WHERE product_id=ANY($1) ORDER BY product_id",[products])).rows;
 const inventory=await before();
 const q=(await post(buyer,{action:'quote',...selection})).quote;
 assert.equal(q.kind,'marketplace_batch');assert.equal(q.groups.length,2);
 assert.equal(q.shippingMinor,1325);assert.equal(q.creditMinor,300);
 assert.deepEqual(q.groups.map(g=>g.shippingSource).sort(),['simulation','store_rate']);
 assert.equal(q.groups.reduce((n,g)=>n+g.totalMinor,0),q.totalMinor);
 assert.ok(q.groups.every(g=>g.stock===undefined&&g.storeName));
 const id=randomUUID();
 const create={...selection,action:'create',id,expected:q.token,outcome:'delay'};
 await post(buyer,{...create,expected:'0'.repeat(64)},409);
 const created=await Promise.all([post(buyer,create),post(buyer,create)]);
 const order=created[0].order;
 assert.equal(order.kind,'marketplace_batch');assert.equal(order.paymentStatus,'pending');
 assert.deepEqual(order.children,created[1].order.children);
 const own=order.children.find(x=>x.storeId===sellerStore),peer=order.children.find(x=>x.storeId!==sellerStore);
 assert.ok(own&&peer);
 await get(seller,id,'buyer',404);await get(seller,peer.id,'seller',404);
 await post(buyer,{action:'pay',id:own.id},409);
 await post(buyer,{action:'cancel',id:peer.id},409);
 const pay={action:'pay',id};
 assert.equal((await post(buyer,pay)).order.paymentStatus,'processing');
 assert.equal((await post(buyer,pay)).order.paymentStatus,'processing');
 await root.query("UPDATE shop.demo_commerce_orders SET check_after=clock_timestamp()-interval '1 second' WHERE id=ANY($1)",[order.children.map(x=>x.id)]);
 const paid=await Promise.all([post(buyer,pay),post(buyer,pay)]);
 assert.ok(paid.every(result=>result.order.paymentStatus==='paid'));
 assert.equal((await get(buyer,id)).order.paymentStatus,'paid');
 const child=(await get(seller,own.id,'seller')).order;
 assert.equal(child.paymentStatus,'paid');assert.equal(child.checkoutId,undefined);assert.equal(child.children,undefined);
 assert.equal((await get(buyer,own.id)).order.checkoutId,id);
 assert.equal((await get(buyer,peer.id)).order.paymentStatus,'paid');
 for(const status of ['preparing','shipped','delivered']){
  await post(seller,{action:'fulfill',id:own.id,status,role:'seller',...(status==='shipped'?{tracking:'BATCH-FIXTURE'}:{})});
 }
 await post(buyer,{action:'confirm_receipt',id:own.id});
 await post(buyer,{action:'dispute',id:peer.id,reason:'Problem with the second shop only'});
 const paidSeller=await post(founder,{action:'settle_seller',id:own.id});
 assert.equal(paidSeller.order.settlement.status,'released');
 assert.equal((await get(founder,peer.id,'admin')).order.settlement.status,'dispute_hold');
 await post(founder,{action:'settle_seller',id:peer.id},409);
 await post(founder,{action:'adjudicate_dispute',id:peer.id,decision:'full_refund',reason:'Refund only this shop'});
 const after=(await get(buyer,id)).order;
 assert.equal(after.paymentStatus,'paid');
 assert.equal(after.children.find(x=>x.id===peer.id).paymentStatus,'refunded');
 assert.equal(after.children.find(x=>x.id===own.id).paymentStatus,'paid');

 const newId=randomUUID();
 await post(buyer,{...create,id:newId,outcome:'decline'});
 const rejected=(await post(buyer,{action:'pay',id:newId})).order;
 assert.equal(rejected.paymentStatus,'declined');assert.ok(rejected.children.every(x=>x.paymentStatus==='declined'));

 const cancelId=randomUUID();
 await post(buyer,{...create,id:cancelId,outcome:'approve'});
 const cancelled=(await post(buyer,{action:'cancel',id:cancelId})).order;
 assert.equal(cancelled.paymentStatus,'expired');assert.ok(cancelled.children.every(x=>x.paymentStatus==='expired'));
 const shortageItem=selection.items.find(x=>x.productId===products[1]);
 const hold={items:[{...shortageItem,quantity:10}],delivery:'pickup',useCredit:false};
 const holdQuote=(await post(buyer,{action:'quote',...hold})).quote;
 const holdId=randomUUID();
 await post(buyer,{action:'create',...hold,id:holdId,expected:holdQuote.token,outcome:'approve'});
 const failId=randomUUID();
 const count=async()=>(await root.query("SELECT count(*)::int AS n FROM shop.demo_commerce_orders")).rows[0].n;
 const beforeFailure=await count();
 await post(buyer,{...create,id:failId,outcome:'approve'},409);
 assert.equal(await count(),beforeFailure,'failed reservation leaves neither child behind');
 await get(buyer,failId,'buyer',404);
 await post(buyer,{action:'cancel',id:holdId});
 const expiredId=randomUUID();
 const expiring=(await post(buyer,{...create,id:expiredId,outcome:'approve'})).order;
 await root.query("UPDATE shop.demo_commerce_orders SET held_until=clock_timestamp()-interval '1 second' WHERE id=ANY($1)",[expiring.children.map(x=>x.id)]);
 const expired=(await post(buyer,{action:'pay',id:expiredId})).order;
 assert.equal(expired.paymentStatus,'expired');assert.ok(expired.children.every(x=>x.paymentStatus==='expired'));
 assert.deepEqual(await before(),inventory,'batch orders do not change real inventory');
 assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.demo_commerce_events WHERE kind='payment_paid' AND order_id=ANY($1)",[order.children.map(x=>x.id)])).rows[0].n,2);
 console.log('PASS marketplace demo: stable single batch, exactly two isolated seller orders; concurrent pay, seller privacy, per-seller payout/refund, decline and cancel.');
}
