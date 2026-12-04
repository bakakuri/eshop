import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';

const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')
 throw Error('Requires explicitly disposable local PostgreSQL');
const root=new pg.Pool({connectionString:db.href});
const buyer=randomUUID(),seller=randomUUID(),admin=randomUUID(),outsider=randomUUID(),store=randomUUID();
async function call(actor,fn,params){
 const c=await root.connect();
 try{
  await c.query('BEGIN');
  await c.query('SET LOCAL ROLE eshop_public_app');
  if(actor)await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor]);
  const {rows:[{data}]}=await c.query(fn==='notice'?
   'SELECT shop.demo_order_notices($1,$2) AS data':'SELECT shop.demo_commerce_workflow($1,$2,$3) AS data',params);
  await c.query('COMMIT');
  return data;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
const notes=(a,act='notices',p={})=>call(a,'notice',[act,p]);
const flow=(a,act,id,p={})=>call(a,'flow',[act,id,p]);
const quote=(key,outcome='approve')=>({
 items:[{id:'p',title:'Fixture product',sku:'P-10',quantity:1,unitMinor:4100,selected:[]}],storeId:store,
 subtotalMinor:4100,currency:'GEL',shippingMinor:500,totalMinor:3700,delivery:'courier',city:'თბილისი',
 stock:[{key,available:1,quantity:1}],discountMinor:400,creditMinor:500,outcome
});
try{
 await root.query(`CREATE SCHEMA shop; CREATE ROLE eshop_public_app; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
  CREATE TABLE shop.local_users(id uuid primary key, blocked boolean NOT NULL DEFAULT false, is_founder boolean NOT NULL DEFAULT false);
  CREATE TABLE shop.seller_stores(id uuid primary key, owner_id uuid NOT NULL, status text NOT NULL);
  CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE SET search_path=''
  AS $$ SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid $$;
  CREATE FUNCTION shop.storefront_founder(a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path=''
  AS $$ SELECT EXISTS (SELECT 1 FROM shop.local_users WHERE id=a AND NOT blocked AND is_founder) $$;`);
 await root.query('INSERT INTO shop.local_users(id,is_founder) VALUES($1,false),($2,false),($3,true),($4,false)',[buyer,seller,admin,outsider]);
 await root.query("INSERT INTO shop.seller_stores VALUES($1,$2,'approved')",[store,seller]);
 for(const name of ['115_demo_commerce','116_demo_commerce_disputes','118_demo_order_notices'])
  await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));

 const id=randomUUID(),late=randomUUID(),pending=randomUUID();
 assert.equal((await notes(null)).error,'unauthorized');
 assert.equal((await notes(seller,'queue')).error,'forbidden');
 assert.equal((await flow(buyer,'create',id,quote('A'))).order.paymentStatus,'pending');
 assert.equal((await flow(buyer,'pay',id)).order.paymentStatus,'paid');
 const sellerNew=await notes(seller);
 assert.deepEqual(sellerNew.notices.map(x=>[x.kind,x.role]),[['payment_paid','seller']]);
 assert.equal(sellerNew.unreadReplies,0);
 assert.deepEqual((await notes(buyer)).notices,[]);
 assert.equal((await notes(outsider,'read',{eventId:sellerNew.notices[0].eventId})).error,'not_found');

 await flow(seller,'message',id,{text:'Private message content'});
 const b=await notes(buyer);
 assert.equal(b.unreadReplies,1);
 assert.equal(b.notices[0].kind,'message');
 assert.equal(b.notices[0].role,'buyer');
 assert.doesNotMatch(JSON.stringify(b),/Private message/);
 assert.equal((await notes(seller)).unreadReplies,0);
 assert.equal((await notes(admin)).unreadReplies,1);
 assert.equal((await notes(buyer,'summary')).unreadReplies,1);
 assert.equal((await notes(buyer,'summary')).notices.length,0);
 assert.equal((await notes(buyer,'read',{eventId:b.notices[0].eventId})).read,true);
 assert.equal((await notes(buyer)).unreadReplies,0);
 assert.equal((await notes(admin)).unreadReplies,1);

 await flow(seller,'fulfill',id,{status:'preparing'});
 await flow(seller,'fulfill',id,{status:'shipped',tracking:'DEMO-SHIPPED'});
 await flow(buyer,'fulfill',id,{status:'delivered'});
 const buyerSeen=await notes(buyer);
 assert.deepEqual(buyerSeen.notices.map(x=>x.kind),['fulfillment_delivered','fulfillment_shipped','message']);
 await flow(seller,'message',id,{text:'New after receipt'});
 assert.equal((await notes(buyer,'read_all',{seenThrough:buyerSeen.seenThrough})).read,true);
 assert.equal((await notes(buyer)).unreadReplies,1);
 assert.equal((await notes(buyer)).notices.filter(x=>!x.read).length,1);
 assert.equal((await notes(seller,'read_all',{seenThrough:buyerSeen.seenThrough})).error,'not_found');

 await flow(buyer,'return',id,{reason:'Return requested',amountMinor:250});
 await flow(buyer,'dispute',id,{reason:'Delivery concerns'});
 assert.deepEqual((await notes(admin)).notices.slice(0,2).map(x=>x.kind),['dispute_opened','return_requested']);
 await flow(buyer,'create',pending,quote('B','delay'));await flow(buyer,'pay',pending);
 await flow(buyer,'create',late,quote('C'));await flow(buyer,'pay',late);
 await root.query("UPDATE shop.demo_commerce_events SET at=clock_timestamp()-interval '10 days' WHERE kind='payment_paid' AND order_id=$1",[late]);
 const q=await notes(admin,'queue');
 assert.deepEqual(q.counts,{payment:1,dispute:1,return:1,shipping:1});
 assert.deepEqual(Object.fromEntries(q.queue.map(x=>[x.kind,x.orderId])),{payment:pending,dispute:id,return:id,shipping:late});
 assert.doesNotMatch(JSON.stringify(q),/Delivery concerns|Return requested/);
 await flow(admin,'resolve_dispute',id,{reason:'Handled'});
 assert.equal((await notes(admin,'queue')).counts.dispute,undefined);
 assert.ok((await notes(buyer)).notices.some(x=>x.kind==='dispute_resolved'));
 console.log('Demo order notices: role scopes, private body isolation, read cursors, unread replies, lifecycle and founder queues PASS');
}finally{await root.end();}
