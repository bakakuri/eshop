import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';

const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')
 throw Error('Requires explicitly disposable local PostgreSQL');
const root=new pg.Pool({connectionString:db.href});
const actors=Object.fromEntries(['buyer','other','seller','founder','blocked'].map(p=>[p,randomUUID()]));
const store= randomUUID(),differentStore=randomUUID();
async function call(actor,action,id=null,payload={}){
 const c=await root.connect();
 try{
  await c.query('BEGIN');
  await c.query('SET LOCAL ROLE eshop_public_app');
  if(actor)await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor]);
  const {rows:[{data}]}=await c.query('SELECT shop.demo_commerce_action($1,$2,$3) AS data',[action,id,payload]);
  await c.query('COMMIT');
  return data;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
const quote=(outcome='approve',key='A',delivery='courier')=>({
 items:[{id:'p',title:'Fixture product',sku:'P-10',quantity:1,unitMinor:4100,selected:[]}],storeId:store,
 subtotalMinor:4100,currency:'GEL',shippingMinor:delivery==='courier'?500:0,
 totalMinor:4100+(delivery==='courier'?500:0)-400-500,delivery,city:'თბილისი',
 stock:[{key,available:1,quantity:1},{key:key+'-variant',available:1,quantity:1}],
 discountMinor:400,creditMinor:500,coupon:'DEMO10',outcome
});
try{
 await root.query(`CREATE SCHEMA shop; CREATE ROLE eshop_public_app; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
  CREATE TABLE shop.local_users(id uuid primary key, blocked boolean NOT NULL DEFAULT false, is_founder boolean NOT NULL DEFAULT false, role text NOT NULL DEFAULT 'customer');
  CREATE TABLE shop.seller_stores(id uuid primary key, owner_id uuid NOT NULL, status text NOT NULL);
  CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE SET search_path=''
  AS $$ SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid $$;
  CREATE FUNCTION shop.storefront_founder(a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path=''
  AS $$ SELECT EXISTS (SELECT 1 FROM shop.local_users WHERE id=a AND NOT blocked AND is_founder AND role='admin') $$;
  CREATE TABLE shop.real_order_sentinel (stock integer, balance integer);
  INSERT INTO shop.real_order_sentinel VALUES (10,42000);`);
 await root.query('INSERT INTO shop.local_users(id,blocked,is_founder,role) VALUES($1,false,false,\'customer\'),($2,false,false,\'customer\'),($3,false,false,\'seller\'),($4,false,true,\'admin\'),($5,true,false,\'customer\')',Object.values(actors));
 await root.query("INSERT INTO shop.seller_stores VALUES($1,$2,'approved'),($3,$4,'approved')",[store,actors.seller,differentStore,actors.founder]);
 await root.query(await readFile(new URL('../cloud/115_demo_commerce.sql',import.meta.url),'utf8'));

 const {buyer,other,seller,founder,blocked}=actors;
 const id=randomUUID(),id2=randomUUID();
 assert.equal((await call(null,'list')).error,'unauthorized');
 assert.equal((await call(blocked,'create',id,quote())).error,'unauthorized');
 assert.equal((await call(other,'list',null,{role:'admin'})).error,'forbidden');
 assert.equal((await call(other,'list',null,{role:'seller'})).error,'forbidden');
 const [a,b]=await Promise.all([call(buyer,'create',id,quote()),call(buyer,'create',id,quote())]);
 for(const x of [a,b]){
  assert.equal(x.order.paymentStatus,'pending');
  assert.equal(x.order.totalMinor,3700);
  assert.equal(x.order.role,'buyer');
  assert.equal(x.order.stock,undefined);
  assert.equal(x.order.outcome,undefined);
 }
 assert.equal((await call(seller,'get',id)).error,'not_found');
 assert.equal((await call(other,'create',id2,quote())).error,'stock_unavailable');
 assert.equal((await call(other,'get',id)).error,'not_found');
 assert.equal((await call(other,'create',id,quote())).error,'conflict');
 assert.equal((await call(buyer,'get',id,{role:'seller'})).error,'not_found');
 const paid=await Promise.all([call(buyer,'pay',id),call(buyer,'pay',id)]);
 assert.deepEqual(paid.map(x=>x.order.paymentStatus),['paid','paid']);
 assert.deepEqual(paid[1].order.ledger.map(x=>[x.kind,x.delta]),[['capture',3700],['fee',160],['credit',500]]);
 assert.equal((await call(seller,'list',null,{role:'seller'})).orders[0].id,id);
 assert.equal((await call(founder,'list',null,{role:'seller'})).orders.length,0);
 assert.equal((await call(founder,'list',null,{role:'admin'})).orders[0].id,id);
 assert.equal((await call(other,'message',id,{text:'Not allowed'})).error,'not_found');
 assert.equal((await call(seller,'message',id,{text:'ყუთი მზადაა'})).order.events.at(-1).text,'ყუთი მზადაა');
 assert.equal((await call(buyer,'fulfill',id,{status:'preparing'})).error,'forbidden');
 assert.equal((await call(seller,'fulfill',id,{status:'shipped',tracking:'DEMO-NOTYET'})).error,'conflict');
 assert.equal((await call(seller,'fulfill',id,{status:'preparing'})).order.fulfillmentStatus,'preparing');
 assert.equal((await call(seller,'fulfill',id,{status:'shipped'})).error,'tracking_required');
 assert.equal((await call(seller,'fulfill',id,{status:'shipped',tracking:'DEMO-123'})).order.tracking,'DEMO-123');
 assert.equal((await call(buyer,'fulfill',id,{status:'delivered'})).order.points,32);
 assert.equal((await call(seller,'list',null,{role:'seller'})).finance.sellerBalanceMinor,3540);
 let rr=(await call(buyer,'return',id,{reason:'Part did not fit',amountMinor:1000})).order.returns[0];
 assert.equal((await call(buyer,'return',id,{reason:'Second duplicate',amountMinor:1000})).error,'return_pending');
 assert.equal((await call(seller,'refund',id,{id:rr.id,decision:'approved',reason:'Checked'})).error,'forbidden');
 const partial=await call(founder,'refund',id,{id:rr.id,decision:'approved',reason:'Checked'});
 assert.equal(partial.order.paymentStatus,'partially_refunded');assert.equal(partial.order.points,22);
 assert.equal(partial.order.refundedMinor,1000);assert.equal(partial.order.feeMinor,110);
 assert.equal((await call(founder,'refund',id,{id:rr.id,decision:'approved',reason:'Double callback'})).order.refundedMinor,1000);
 rr=(await call(buyer,'return',id,{reason:'Return remaining amount',amountMinor:2700})).order.returns[0];
 const all=await call(founder,'refund',id,{id:rr.id,decision:'approved',reason:'Returned'});
 assert.equal(all.order.paymentStatus,'refunded');assert.equal(all.order.points,0);assert.equal(all.order.creditUsedMinor,0);
 assert.equal((await call(other,'create',id2,quote('decline'))).order.paymentStatus,'pending');
 assert.equal((await call(other,'pay',id2)).order.paymentStatus,'declined');
 assert.equal((await call(other,'pay',id2)).order.paymentStatus,'declined');
 assert.equal((await call(seller,'get',id2)).error,'not_found');

 const delay=randomUUID();
 assert.equal((await call(other,'create',delay,quote('delay'))).order.paymentStatus,'pending');
 const waiting=await call(other,'pay',delay);
 assert.equal(waiting.order.paymentStatus,'processing');assert.ok(waiting.order.retryAfter);
 assert.equal((await call(other,'pay',delay)).order.paymentStatus,'processing');
 await root.query("UPDATE shop.demo_commerce_orders SET check_after=clock_timestamp()-interval '1 second' WHERE id=$1",[delay]);
 assert.equal((await call(other,'pay',delay)).order.paymentStatus,'paid');
 const exp=randomUUID(),next=randomUUID();
 await call(other,'create',exp,quote('approve','B'));
 await root.query("UPDATE shop.demo_commerce_orders SET held_until=clock_timestamp()-interval '1 second' WHERE id=$1",[exp]);
 assert.equal((await call(other,'get',exp)).order.paymentStatus,'expired');
 assert.equal((await call(other,'pay',exp)).order.paymentStatus,'expired');
 assert.ok((await call(other,'create',next,quote('approve','B'))).order);

 const self=randomUUID();
 assert.equal((await call(founder,'create',self,{...quote('approve','SELF','pickup'),city:'',storeId:differentStore})).order.role,'buyer');
 assert.equal((await call(founder,'pay',self,{role:'buyer'})).order.role,'buyer');
 assert.equal((await call(founder,'fulfill',self,{role:'seller',status:'preparing'})).order.role,'seller');
 assert.equal((await call(founder,'get',self,{role:'admin'})).order.role,'admin');
 assert.equal((await call(founder,'get',self,{role:'buyer'})).order.role,'buyer');

 const restricted=await root.connect();
 try{
  await restricted.query('SET ROLE eshop_public_app');
  await assert.rejects(restricted.query('SELECT * FROM shop.demo_commerce_events'),{code:'42501'});
  await assert.rejects(restricted.query('SELECT shop.demo_commerce_view(NULL::shop.demo_commerce_orders,true,\'admin\')'),{code:'42501'});
 }finally{restricted.release(true);}
 const pages=await root.query(
  "INSERT INTO shop.demo_commerce_orders(id,buyer_id,store_id,quote,test_outcome,payment_status,held_until,created_at,updated_at) SELECT pg_catalog.gen_random_uuid(),buyer_id,store_id,quote,test_outcome,'declined',held_until,created_at - g*interval '1 second',updated_at FROM shop.demo_commerce_orders CROSS JOIN generate_series(1,41) g WHERE id=$1",[id]);
 assert.equal(pages.rowCount,41);
 const first=await call(buyer,'list',null,{role:'buyer'});
 assert.equal(first.orders.length,40);
 assert.match(first.next.before,/Z$/);
 const rest=await call(buyer,'list',null,{role:'buyer',...first.next});
 assert.equal(rest.orders.length,2);
 assert.equal(new Set([...first.orders,...rest.orders].map(o=>o.id)).size,42);
 await root.query('DELETE FROM shop.local_users WHERE id=$1',[buyer]);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.demo_commerce_orders WHERE buyer_id=$1',[buyer])).rows[0].n,0);
 assert.deepEqual((await root.query('SELECT * FROM shop.real_order_sentinel')).rows,[{stock:10,balance:42000}]);
 console.log('Demo commerce PostgreSQL: role isolation, split reservation keys, retry, delay, expiry, failure, paid, fulfillment, messages, refunds, points/ledger, untouched real records passed.');
}finally{await root.end();}
