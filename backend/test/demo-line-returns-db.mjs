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
 for(const name of ['115_demo_commerce','116_demo_commerce_disputes','117_demo_line_returns'])await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));


 const {buyer,other,seller,founder}=actors;
 const id=randomUUID(),legacy=randomUUID();
 const template=(key)=>({...quote('approve',key),items:[
  {id:'p',title:'Fixture A',quantity:2,unitMinor:200,selected:[]},
  {id:'q',title:'Fixture B',quantity:3,unitMinor:101,selected:[]}],subtotalMinor:703,totalMinor:689,shippingMinor:123,discountMinor:61,creditMinor:76,
  minDays:2,maxDays:4,stock:[{key,available:5,quantity:5}]});
 const initial=await call(buyer,'create',id,template('LINES'));
 assert.equal(initial.order.minDays,2);assert.equal(initial.order.maxDays,4);
 assert.equal((await call(buyer,'create',id,{...template('LINES'),minDays:1,maxDays:1})).order.maxDays,4);
 const paid=await call(buyer,'pay',id);
 assert.deepEqual(paid.order.returnLineEligibility,{canRequest:true,available:[{line:0,quantity:2},{line:1,quantity:3}]});
 const partialLines=[{line:1,quantity:1}];
 assert.equal((await call(other,'return_quote',id,{lines:partialLines})).error,'not_found');
 assert.equal((await call(seller,'return_quote',id,{lines:partialLines})).error,'not_found');
 assert.equal((await call(buyer,'return_quote',id,{lines:[...partialLines,...partialLines]})).error,'invalid');
 assert.equal((await call(buyer,'return_quote',id,{lines:[{line:1,quantity:4}]})).error,'return_quantity');
 assert.equal((await call(buyer,'return_quote',id,{lines:[{line:2,quantity:1}]})).error,'invalid');
 const first=(await call(buyer,'return_quote',id,{lines:partialLines})).quote;
 assert.match(first.token,/^[a-f0-9]{32}$/);
 assert.equal(first.shippingMinor,0);assert.equal(first.amountMinor,81);
 const write={lines:partialLines,expected:first.token,reason:'First item from second line'};
 assert.equal((await call(buyer,'return_lines',id,{...write,expected:'0'.repeat(32)})).error,'return_quote_changed');
 assert.equal((await call(buyer,'return',id,{reason:'Arbitrary historical amount',amountMinor:400})).error,'invalid');
 const [started,duplicate]=await Promise.all([call(buyer,'return_lines',id,write),call(buyer,'return_lines',id,write)]);
 let pending=started.order||duplicate.order;
 const collision=started.error||duplicate.error;
 assert.equal(collision,'return_pending');
 assert.equal(pending.returnLineEligibility.canRequest,false);
 let open=pending.returns[0];
 assert.equal(open.lines[0].quantity,1);assert.equal(open.shippingMinor,0);
 const accepted=(await call(founder,'refund',id,{id:open.id,decision:'approved',reason:'Approved calculated amount'})).order;
 assert.equal(accepted.refundedMinor,81);
 assert.equal(accepted.returns[0].lines[0].amountMinor,81);
 assert.equal((await call(buyer,'return_lines',id,write)).error,'return_quote_changed');
 assert.equal((await call(buyer,'return_quote',id,{lines:[{line:1,quantity:3}]})).error,'return_quantity');
 const finalLines=[{line:1,quantity:2},{line:0,quantity:2}];
 const last=(await call(buyer,'return_quote',id,{lines:finalLines})).quote;
 assert.equal(last.shippingMinor,123);
 assert.equal(last.amountMinor,608);
 pending=(await call(buyer,'return_lines',id,{lines:finalLines,expected:last.token,reason:'Return all remaining items'})).order;
 open=pending.returns.find(r=>r.status==='pending');
 const done=(await call(founder,'refund',id,{id:open.id,decision:'approved',reason:'Approved rest of order'})).order;
 assert.equal(done.paymentStatus,'refunded');assert.equal(done.refundedMinor,689);
 const legacyStart=await call(buyer,'create',legacy,template('LEGACY'));
 assert.equal(legacyStart.order.paymentStatus,'pending');
 await call(buyer,'pay',legacy);
 const old=(await call(buyer,'return',legacy,{reason:'Historical partial amount',amountMinor:80},'demo_commerce_workflow')).order.returns[0];
 await call(founder,'refund',legacy,{id:old.id,decision:'approved',reason:'Reviewed historical order'});
 const historic=(await call(buyer,'get',legacy,{role:'buyer'})).order;
 assert.equal(historic.returns[0].amountMinor,80);assert.equal(historic.returns[0].lines,undefined);
 assert.equal(historic.returnLineEligibility.reason,'legacy_amount_refund');
 assert.equal((await call(buyer,'return_quote',legacy,{lines:partialLines})).error,'legacy_amount_refund');
 assert.deepEqual((await root.query('SELECT * FROM shop.real_order_sentinel')).rows,[{stock:10,balance:42000}]);
 console.log('PASS item/quantity refunds, stale quote, concurrent duplicate, exact cumulative rounding, shipping on full return, historical compatibility, delivery snapshot and private buyer scope.');
}finally{await root.end();}
