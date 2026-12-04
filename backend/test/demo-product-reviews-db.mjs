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
async function call(actor,action,id=null,payload={},fn='demo_commerce_lines'){
 const c=await root.connect();
 try{
  await c.query('BEGIN');
  await c.query('SET LOCAL ROLE eshop_public_app');
  if(actor)await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor]);
  const {rows:[{data}]}=await c.query('SELECT shop.'+fn+'($1,$2,$3) AS data',[action,id,payload]);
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
 for(const name of ['115_demo_commerce','116_demo_commerce_disputes','117_demo_line_returns','119_demo_product_reviews'])await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));


 const {buyer,other,seller,founder,blocked}=actors;
 const invoke=(actor,action,product='p',data={})=>call(actor,action,product,data,'demo_product_reviews');
 const order=randomUUID();
 const cart={...quote(),items:[{id:'p',title:'Fixture product',quantity:1,unitMinor:3000},{id:'q',title:'Another item',quantity:1,unitMinor:1100}]};
 assert.equal((await invoke(null,'get')).error,'unauthorized');
 assert.equal((await invoke(blocked,'get')).error,'unauthorized');
 assert.equal((await invoke(buyer,'save','p',{rating:5,comment:'Pending only'})).error,'not_eligible');
 await call(buyer,'create',order,cart);
 assert.equal((await invoke(buyer,'get')).eligible,false);
 await call(buyer,'pay',order);
 assert.equal((await invoke(buyer,'get')).eligible,true);
 assert.equal((await invoke(other,'save','p',{rating:5,comment:'A stranger'})).error,'not_eligible');
 assert.equal((await invoke(seller,'get')).review,null);
 assert.equal((await invoke(buyer,'save','p',{rating:6,comment:'No'})).error,'invalid');
 assert.equal((await invoke(buyer,'save','p',{rating:5,comment:'Private test'})).review.comment,'Private test');
 assert.equal((await invoke(buyer,'save','p',{rating:3,comment:'Edited test'})).review.rating,3);
 assert.deepEqual(await invoke(founder,'get'),{mode:'demo',eligible:false,review:null});
 const lines=[{line:0,quantity:1}];
 const claim=(await call(buyer,'return_quote',order,{lines})).quote;
 const pending=(await call(buyer,'return_lines',order,{lines,expected:claim.token,reason:'Return fixture product'})).order.returns[0];
 await call(founder,'refund',order,{id:pending.id,decision:'approved',reason:'Approved calculated amount'});
 assert.equal((await invoke(buyer,'get')).eligible,false);
 assert.equal((await invoke(buyer,'get')).review.comment,'Edited test');
 assert.equal((await invoke(buyer,'get','q')).eligible,true);
 assert.equal((await invoke(buyer,'save','p',{rating:1,comment:'Returned'})).error,'not_eligible');
 assert.equal((await root.query("SELECT has_table_privilege('eshop_public_app','shop.demo_product_reviews_store','SELECT') AS read")).rows[0].read,false);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.demo_product_reviews_store')).rows[0].n,1);
 console.log('PASS private demo product reviews: verified test purchase, item-level returns, one review, actor isolation');
}finally{await root.end();}
