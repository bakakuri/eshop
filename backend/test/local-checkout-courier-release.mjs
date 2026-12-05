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
 // Invoke the same standalone SQL the scheduler will, without another quote.
 const stockBefore=(await root.query('SELECT on_hand-reserved AS available FROM shop.product_inventory WHERE product_id=$1',[items[0].productId])).rows[0].available;
 assert.ok((await root.query('SELECT shop.expire_local_checkout_inventory() AS expired')).rows[0].expired>=1);
 assert.equal((await root.query('SELECT payment_status FROM shop.demo_commerce_orders WHERE id=$1',[abandoned.order.id])).rows[0].payment_status,'expired');
 assert.equal((await root.query('SELECT on_hand-reserved AS available FROM shop.product_inventory WHERE product_id=$1',[items[0].productId])).rows[0].available,stockBefore+1);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_checkout_delivery WHERE order_id=$1',[abandoned.order.id])).rows[0].n,0);
 assert.equal((await req('/data.json')).products.find(p=>p.id===items[0].productId).stock,stockBefore+1);
 const refreshed=(await submit(buyer,{action:'quote',...separate})).quote;
 assert.ok(refreshed.token);

 // A disposable fixture models old and recent completion plus unfinished cases.
 const createRetentionFixture=async ({days=45,caseType='',state='delivered',event=true,recentEvent=false,recentActivity=false}={})=>{
  const id=randomUUID();
  await root.query(`INSERT INTO shop.demo_commerce_orders
   (id,buyer_id,store_id,quote,test_outcome,payment_status,fulfillment_status,held_until,created_at,updated_at,tracking)
   VALUES($1,$2,$3,'{"inventoryMode":"physical-v1","delivery":"courier","items":[]}','approve','paid',$4,
         now(),now()-interval '90 days',now()-make_interval(days=>$5::int),'KEPT-FIXTURE')`,
   [id,buyer.user.id,sellerStore,state,recentActivity?1:days]);
  await root.query('INSERT INTO shop.local_checkout_delivery(order_id,destination) VALUES($1,$2)',[id,address]);
  if(event)await root.query(`INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,at)
   VALUES($1,'receipt_confirmed','buyer',now()-make_interval(days=>$2::int))`,[id,recentEvent?1:days]);
  if(caseType==='dispute')await root.query(`INSERT INTO shop.demo_commerce_disputes(order_id,reason)
   VALUES($1,'Disposable retention dispute')`,[id]);
  if(caseType==='return')await root.query(`INSERT INTO shop.demo_commerce_returns(order_id,amount_minor,reason)
   VALUES($1,1,'Disposable retention return')`,[id]);
  return id;
 };
 const target=await createRetentionFixture();
 const keep=await Promise.all([
  createRetentionFixture({days:1}),createRetentionFixture({caseType:'dispute'}),
  createRetentionFixture({caseType:'return'}),createRetentionFixture({state:'shipped',event:false}),
  createRetentionFixture({event:false}),createRetentionFixture({recentEvent:true}),
  createRetentionFixture({recentActivity:true})
 ]);
 const purge=async()=>(await root.query('SELECT shop.purge_delivered_checkout_contacts() AS removed')).rows[0].removed;
 const countAddresses=async ids=>(await root.query('SELECT count(*)::int AS n FROM shop.local_checkout_delivery WHERE order_id=ANY($1)',[ids])).rows[0].n;
 for(const role of ['eshop_public_app','eshop_owner_runtime']){
  const {rows:[privileges]}=await root.query(`SELECT has_function_privilege($1,'shop.purge_delivered_checkout_contacts()','EXECUTE') AS can_purge,
    has_table_privilege($1,'shop.local_checkout_contact_retention','UPDATE') AS can_configure`,[role]);
  assert.deepEqual(privileges,{can_purge:false,can_configure:false});
 }
 assert.equal(await purge(),0);
 assert.equal(await countAddresses([target,...keep]),1+keep.length);
 await root.query('UPDATE shop.local_checkout_contact_retention SET retention_days=30 WHERE singleton');
 try{
  assert.equal(await purge(),1);
  assert.equal(await countAddresses([target]),0);
  assert.equal(await countAddresses(keep),keep.length);
  assert.equal((await root.query('SELECT tracking FROM shop.demo_commerce_orders WHERE id=$1',[target])).rows[0].tracking,'KEPT-FIXTURE');
  assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.demo_commerce_events WHERE order_id=$1',[target])).rows[0].n,1);
  assert.equal(await purge(),0);
 }finally{await root.query('UPDATE shop.local_checkout_contact_retention SET retention_days=NULL WHERE singleton');}
 console.log('PASS local courier maintenance: scheduler-compatible expiry releases stock without checkout; retention is off by default, owner-only, and preserves recent, open-case and historical records.');
 console.log('PASS local courier: scoped address, atomic multi-store create, quote and list privacy, immutable replay and canceled-contact cleanup.');
}
