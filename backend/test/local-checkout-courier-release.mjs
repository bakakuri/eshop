import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function assertLocalCheckoutCourier({root,req,buyer,seller,founder,products,sellerStore}){
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(db.hostname));
 const endpoint='/api/v1/account/local-commerce';
 const submit=(actor,body,status=200)=>req(endpoint,actor,body,false,status);
 const details=(actor,id,role='buyer',status=200)=>req(endpoint+'?id='+id+'&role='+role,actor,undefined,false,status);
 const address={recipient:'Courier fixture',street:'Fixture Street 27',phone:'+995555123456',postalCode:'0101'};
 const items=products.map(productId=>({productId,quantity:1,options:[]}));
 const selection={items,delivery:'courier',city:'tbilisi',useCredit:false};
 await root.query("UPDATE shop.product_inventory SET verified=true WHERE product_id=ANY($1)",[products]);
 await root.query(`INSERT INTO shop.store_city_delivery_rates(store_id,country,city_key,city,method,currency,fee_minor,min_days,max_days,enabled)
  SELECT distinct seller_id,'GE','თბილისი','თბილისი','courier','GEL',600,1,2,true FROM shop.product_details WHERE product_id=ANY($1)
  ON CONFLICT(store_id,country,city_key,method,currency) DO NOTHING`,[products]);
 assert.equal((await submit(buyer,{action:'quote',...selection,deliveryAddress:address},400)).error,'local_commerce_address_invalid');
 const estimate=await submit(buyer,{action:'quote',...selection});
 assert.equal(estimate.quote.groups.length,2);
 assert.ok(estimate.quote.groups.every(x=>x.shippingSource==='store_rate'));
 assert.ok(!JSON.stringify(estimate).includes(address.phone));
 const create={action:'create',...selection,id:randomUUID(),expected:estimate.quote.token};
 assert.equal((await submit(buyer,create,400)).error,'local_commerce_address_required');
 assert.equal((await submit(buyer,{...create,deliveryAddress:{...address,phone:'<script>'}},400)).error,'local_commerce_address_invalid');
 const allowed={...create,deliveryAddress:address};
 const group=(await submit(buyer,allowed)).order;
 assert.deepEqual(group.deliveryAddress,address);
 const side=group.children.find(c=>c.storeId===sellerStore), other=group.children.find(c=>c.storeId!==sellerStore);
 assert.ok(side&&other);
 const records=(await root.query("SELECT o.quote,d.destination FROM shop.demo_commerce_orders o JOIN shop.local_checkout_delivery d ON d.order_id=o.id WHERE o.id=ANY($1)",[group.children.map(x=>x.id)])).rows;
 assert.equal(records.length,2);
 for(const r of records){assert.deepEqual(r.destination,address);assert.ok(!JSON.stringify(r.quote).includes(address.phone));}
 assert.deepEqual((await submit(buyer,allowed)).order.children,group.children);
 assert.equal((await submit(buyer,{...allowed,deliveryAddress:{...address,street:'A different destination 14'}},409)).error,'local_commerce_address_conflict');
 await details(seller,side.id,'seller',404);
 assert.equal((await details(founder,side.id,'admin')).order.deliveryAddress,undefined);
 const completed=await submit(buyer,{action:'pay',id:group.id});
 assert.equal(completed.moneyMoved,false);
 assert.deepEqual((await details(buyer,group.id)).order.deliveryAddress,address);
 assert.deepEqual((await details(seller,side.id,'seller')).order.deliveryAddress,address);
 await details(seller,other.id,'seller',404);
 await details(seller,side.id,'buyer',404);
 assert.equal((await details(founder,side.id,'admin')).order.deliveryAddress,undefined);
 for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
  const list=await req(endpoint+'?role='+role,actor);
  assert.ok(!JSON.stringify(list).includes(address.phone),'order lists must never expose shipping contact');
 }
 await submit(seller,{action:'fulfill',id:side.id,status:'preparing',role:'seller'});
 assert.deepEqual((await submit(seller,{action:'fulfill',id:side.id,status:'shipped',role:'seller',tracking:'COURIER-FIXTURE'})).order.deliveryAddress,address);

 const separate={...selection,items:[items[0]]};
 const nextQuote=(await submit(buyer,{action:'quote',...separate})).quote;
 const pending=await submit(buyer,{action:'create',...separate,id:randomUUID(),expected:nextQuote.token,deliveryAddress:address});
 await submit(buyer,{action:'cancel',id:pending.order.id});
 assert.equal((await details(buyer,pending.order.id)).order.deliveryAddress,undefined);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_checkout_delivery WHERE order_id=$1',[pending.order.id])).rows[0].n,0);
 const expires=(await submit(buyer,{action:'quote',...separate})).quote;
 const abandoned=await submit(buyer,{action:'create',...separate,id:randomUUID(),expected:expires.token,deliveryAddress:address});
 await root.query("UPDATE shop.demo_commerce_orders SET held_until=now()-interval '1 second' WHERE id=$1",[abandoned.order.id]);
 assert.equal((await details(buyer,abandoned.order.id)).order.deliveryAddress,undefined);
 await submit(buyer,{action:'quote',...separate});
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_checkout_delivery WHERE order_id=$1',[abandoned.order.id])).rows[0].n,0);
 console.log('PASS local courier: scoped address, atomic multi-store create, quote and list privacy, immutable replay and canceled-contact cleanup.');
}
