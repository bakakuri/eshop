import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {purchaseWorklists} from '../cloud/purchase-worklists.mjs';

test('worklist rejects missing or invalid signed-in actor without connecting',async()=>{
 const pool={connect(){assert.fail('must not connect');}};
 for(const input of [null,undefined,'bad',{}])await assert.rejects(purchaseWorklists(pool,input),{status:401});
});

test('worklist uses read-only transaction and releases the connection on failure',async()=>{
 const commands=[];
 const client={async query(sql){commands.push(sql);if(sql.startsWith('\nWITH visible'))throw Error('fixture');},
  release(){commands.push('RELEASE');}};
 await assert.rejects(purchaseWorklists({connect:async()=>client},'10000000-0000-0000-0000-000000000001'),/fixture/);
 assert.equal(commands[0],'BEGIN READ ONLY');
 assert.match(commands[1],/set_config\('eshop.purchase_chat_actor'/);
 assert.deepEqual(commands.slice(-2),['ROLLBACK','RELEASE']);
});

test('disposable PG: private seller desk queues and variant inventory; buyer unread regression',{skip:!process.env.PGLITE_PACKAGE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_PACKAGE);
 const db=new PGlite();
 const user=i=>'10000000-0000-0000-0000-'+String(i).padStart(12,'0');
 const chat=i=>'20000000-0000-0000-0000-'+String(i).padStart(12,'0');
 const store='30000000-0000-0000-0000-000000000001';
 const otherStore='30000000-0000-0000-0000-000000000002';
 const [buyer,seller,founder,stranger]=[1,2,3,4].map(user);
 try{
  // Mirror the minimal pre-013 shop relations, then install real participant policies.
  await db.exec(`
   CREATE ROLE eshop_public_app; CREATE ROLE eshop_owner_runtime; CREATE SCHEMA shop; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
   CREATE TABLE shop.local_users(id uuid PRIMARY KEY,role text,is_founder boolean,blocked boolean);
   CREATE TABLE shop.seller_stores(id uuid PRIMARY KEY,owner_id uuid,status text);
   CREATE TABLE shop.product_details(product_id text,seller_id uuid,is_demo boolean,category_id uuid,sku text);
   CREATE TABLE shop.catalog_products(id text,status text,payload jsonb);
   CREATE TABLE shop.categories(id uuid,parent_id uuid,enabled boolean);
   CREATE TABLE shop.product_inventory(product_id text,on_hand integer,reserved integer,updated_at timestamptz);
   CREATE TABLE shop.variant_inventory(variant_id bigint,product_id text,on_hand integer,reserved integer);
   CREATE TABLE shop.variants(id bigint,product_id text,enabled boolean,options jsonb);
   CREATE TABLE shop.option_groups(product_id text,group_id text,label text,position integer);
   CREATE TABLE shop.option_values(product_id text,group_id text,value text,stock_limit integer);
   GRANT SELECT ON ALL TABLES IN SCHEMA shop TO eshop_public_app;
  `);
  for(const name of ['013_private_purchase_chats','017_purchase_chat_read_and_close','027_purchase_chat_milestones','028_purchase_chat_commerce']){
   await db.exec(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.query("INSERT INTO shop.local_users VALUES($1,'customer',false,false),($2,'customer',false,false),($3,'admin',true,false),($4,'customer',false,false)",[buyer,seller,founder,stranger]);
  await db.query("INSERT INTO shop.seller_stores VALUES($1,$2,'approved'),($3,$4,'approved')",[store,seller,otherStore,buyer]);
  await db.query(`INSERT INTO shop.product_details(product_id,seller_id,is_demo,sku) VALUES
   ('plain',$1,false,'PLAIN'),('variants',$1,false,'VAR'),('parent-limited',$1,false,'PARENT'),
   ('archived',$1,false,'ARCH'),('demo',$1,true,'DEMO'),('other-shop',$2,false,'PRIVATE')`,[store,otherStore]);
  await db.exec(`
   INSERT INTO shop.catalog_products SELECT product_id,CASE product_id WHEN 'archived' THEN 'archived' ELSE 'active' END,
    jsonb_build_object('title',product_id) FROM shop.product_details;
   INSERT INTO shop.product_inventory(product_id,on_hand,reserved) VALUES
    ('plain',6,1),('variants',14,3),('parent-limited',9,8),('archived',0,0),('demo',0,0),('other-shop',0,0);
   INSERT INTO shop.variants VALUES
    (1,'variants',true,'{"color":"Red"}'),(2,'variants',true,'{"color":"Blue"}'),(3,'variants',false,'{"color":"Disabled"}'),
    (4,'parent-limited',true,'{"color":"Black"}'),(5,'variants',true,'{"color":"No inventory yet"}');
   INSERT INTO shop.variant_inventory VALUES (1,'variants',2,2),(2,'variants',11,0),(3,'variants',0,0),(4,'parent-limited',9,0);
   INSERT INTO shop.option_groups VALUES ('variants','color','Colour',0),('parent-limited','color','Colour',0);
   INSERT INTO shop.option_values VALUES ('variants','color','Blue',3);
  `);
  const stages=['requested','awaiting_payment','paid','preparing','shipped','delivered','awaiting_payment','requested','requested','requested'];
  for(const [index,stage] of stages.entries()){
   const i=index+1;
   await db.query(`INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot,milestone)
    VALUES($1,$2,$3,$4,$5,'fixture',lpad($6,64,'a'),1,jsonb_build_object('id','fixture','title','Product '||$6,'private','secret'),$7)`,
    [chat(i),buyer,seller,founder,store,String(i),stage]);
  }
  await db.query(`INSERT INTO shop.purchase_chat_commerce(thread_id,hold_state,hold_expires_at,cancellation) VALUES
   ($1,'active',now()+interval '1 hour',null),($2,'active',now()-interval '1 hour',null),($3,'released',null,'{"status":"approved"}')`,
   [chat(2),chat(7),chat(8)]);
  await db.query("INSERT INTO shop.purchase_chat_closures(thread_id,founder_id) VALUES($1,$2)",[chat(9),founder]);
  const note=async(i,from,milestone=null,event=null)=>{
   const {rows:[row]}=await db.query("INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,milestone,commerce_event) VALUES($1,$2,'sensitive reply',$3,$4) RETURNING id",[chat(i),from,milestone,event]);
   return row.id;
  };
  await note(1,buyer);
  await note(2,seller);
  const marker=await note(2,seller,'awaiting_payment');
  await note(3,seller,'paid');
  await note(4,buyer);
  await note(4,founder);
  await note(6,buyer,'delivered');
  await note(7,founder,null,'hold_expired');
  await note(8,founder,null,'cancel_approved');
  await note(9,founder);
  await note(10,buyer);
  await note(10,seller);
  const access={connect:async()=>({query:async(sql,params)=>{
   const response=await db.query(sql,params);
   if(sql==='BEGIN READ ONLY')await db.query('SET LOCAL ROLE eshop_public_app');
   return response;
  },release(){}})};
  const buyerResult=await purchaseWorklists(access,buyer);
  assert.equal(buyerResult.buyer.total,7);
  assert.deepEqual(buyerResult.seller.totals,{needsReply:0,acceptPayment:0,send:0});
  assert.equal(buyerResult.buyer.active.find(item=>item.id===chat(7)).holdState,'expired');
  assert.deepEqual(buyerResult.unread,{stageUpdates:4,replies:2,total:6});
  assert.ok(!JSON.stringify(buyerResult).includes('secret')&&!JSON.stringify(buyerResult).includes('sensitive reply'));
  const sellerResult=await purchaseWorklists(access,seller);
  assert.deepEqual(sellerResult.seller.totals,{needsReply:3,acceptPayment:1,send:2});
  assert.deepEqual(new Set(sellerResult.seller.needsReply.map(row=>row.id)),new Set([chat(1),chat(4),chat(7)]));
  assert.deepEqual(sellerResult.seller.acceptPayment.map(row=>row.id),[chat(2)]);
  assert.deepEqual(sellerResult.seller.send.map(row=>[row.id,row.stage]),[[chat(4),'preparing'],[chat(3),'paid']]);
  assert.equal(sellerResult.buyer.total,0);
  assert.deepEqual(sellerResult.stock,{threshold:5,total:5,low:[
   {id:'variants',title:'variants',sku:'VAR',variantId:'1',variantLabel:'Colour: Red',available:0},
   {id:'variants',title:'variants',sku:'VAR',variantId:'5',variantLabel:'Colour: No inventory yet',available:0},
   {id:'parent-limited',title:'parent-limited',sku:'PARENT',variantId:'4',variantLabel:'Colour: Black',available:1},
   {id:'variants',title:'variants',sku:'VAR',variantId:'2',variantLabel:'Colour: Blue',available:3},
   {id:'plain',title:'plain',sku:'PLAIN',variantId:null,variantLabel:null,available:5}
  ]});
  assert.deepEqual(buyerResult.stock.low.map(row=>row.id),['other-shop']);
  const founderDesk=await purchaseWorklists(access,founder);
  assert.equal(founderDesk.seller.acceptPayment.length,0);
  assert.equal(founderDesk.stock.total,0);
  const outside=await purchaseWorklists(access,stranger);
  assert.equal(outside.unread.total+outside.buyer.total+outside.stock.total+Object.values(outside.seller.totals).reduce((a,b)=>a+b),0);
  await db.query("INSERT INTO shop.purchase_chat_reads VALUES($1,$2,$3)",[chat(2),buyer,marker]);
  assert.deepEqual((await purchaseWorklists(access,buyer)).unread,{stageUpdates:3,replies:2,total:5});
  await note(4,seller);
  assert.equal((await purchaseWorklists(access,seller)).seller.needsReply.some(row=>row.id===chat(4)),false);
  await db.query("UPDATE shop.seller_stores SET status='pending' WHERE id=$1",[store]);
  const unapprovedDesk=await purchaseWorklists(access,seller);
  assert.equal(unapprovedDesk.unread.total,0);
  assert.equal(unapprovedDesk.stock.total,0);
  assert.equal((await purchaseWorklists(access,buyer)).buyer.total,7);
 }finally{await db.close();}
});
