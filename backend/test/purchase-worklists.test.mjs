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

test('disposable PG: private queue, status, read cursor and single unread category',{skip:!process.env.PGLITE_PACKAGE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_PACKAGE);
 const db=new PGlite();
 const user=i=>'10000000-0000-0000-0000-'+String(i).padStart(12,'0');
 const chat=i=>'20000000-0000-0000-0000-'+String(i).padStart(12,'0');
 const store='30000000-0000-0000-0000-000000000001';
 const [buyer,seller,founder,stranger]=[1,2,3,4].map(user);
 try{
  // Mirror the minimal pre-013 shop relations, then install real participant policies.
  await db.exec(`
   CREATE ROLE eshop_public_app; CREATE ROLE eshop_owner_runtime; CREATE SCHEMA shop; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
   CREATE TABLE shop.local_users(id uuid PRIMARY KEY,role text,is_founder boolean,blocked boolean);
   CREATE TABLE shop.seller_stores(id uuid PRIMARY KEY,owner_id uuid,status text);
   CREATE TABLE shop.product_details(product_id text,seller_id uuid,is_demo boolean,category_id uuid);
   CREATE TABLE shop.catalog_products(id text,status text,payload jsonb);
   CREATE TABLE shop.categories(id uuid,parent_id uuid,enabled boolean);
   CREATE TABLE shop.product_inventory(product_id text,on_hand integer,reserved integer,updated_at timestamptz);
   CREATE TABLE shop.variant_inventory(variant_id bigint,product_id text,on_hand integer,reserved integer);
   CREATE TABLE shop.variants(id bigint,product_id text,enabled boolean);
   GRANT SELECT ON ALL TABLES IN SCHEMA shop TO eshop_public_app;
  `);
  for(const name of ['013_private_purchase_chats','017_purchase_chat_read_and_close','027_purchase_chat_milestones','028_purchase_chat_commerce']){
   await db.exec(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.query("INSERT INTO shop.local_users VALUES($1,'customer',false,false),($2,'customer',false,false),($3,'admin',true,false),($4,'customer',false,false)",[buyer,seller,founder,stranger]);
  await db.query("INSERT INTO shop.seller_stores VALUES($1,$2,'approved')",[store,seller]);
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
  await note(4,seller);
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
  assert.deepEqual(sellerResult.seller.totals,{needsReply:2,acceptPayment:1,send:2});
  assert.deepEqual(new Set(sellerResult.seller.needsReply.map(row=>row.id)),new Set([chat(1),chat(7)]));
  assert.deepEqual(sellerResult.seller.acceptPayment.map(row=>row.id),[chat(2)]);
  assert.equal(sellerResult.buyer.total,0);
  assert.equal((await purchaseWorklists(access,founder)).seller.acceptPayment.length,0);
  const outside=await purchaseWorklists(access,stranger);
  assert.equal(outside.unread.total+outside.buyer.total+Object.values(outside.seller.totals).reduce((a,b)=>a+b),0);
  await db.query("INSERT INTO shop.purchase_chat_reads VALUES($1,$2,$3)",[chat(2),buyer,marker]);
  assert.deepEqual((await purchaseWorklists(access,buyer)).unread,{stageUpdates:3,replies:2,total:5});
  await db.query("UPDATE shop.seller_stores SET status='pending' WHERE id=$1",[store]);
  assert.equal((await purchaseWorklists(access,seller)).unread.total,0);
  assert.equal((await purchaseWorklists(access,buyer)).buyer.total,7);
 }finally{await db.close();}
});
