import test from 'node:test';
import assert from 'node:assert/strict';
import {founderCategoryReadiness,isOrderable} from '../cloud/category-readiness.mjs';

const founder='10000000-0000-4000-8000-000000000001',seller='10000000-0000-4000-8000-000000000002',store='10000000-0000-4000-8000-000000000003';
const payload={title:'Camera',currency:'GEL',price:15};
const group={id:'color',label:'Color',values:['black','white'],unavailableValues:['white']};
const variant=(color='black',stock=1,enabled=true)=>({id:color,enabled,stock,options:{color},price:25});
const row={id:'camera',payload,available_stock:1,has_variants:false};
test('orderability uses exact stored stock for products with options, base stock for plain products',()=>{
 assert.equal(isOrderable(row,[]),true);
 assert.equal(isOrderable({...row,available_stock:0},[]),false);
 const p={...row,payload:{...payload,optionGroups:[group]},has_variants:true};
 for(const options of [[],[variant('black',0)],[variant('black',1,false)],[variant('white')],[variant('wrong')],[{...variant(),options:null}]]){
  assert.equal(isOrderable(p,options),false);
 }
 assert.equal(isOrderable(p,[variant(),variant('white')]),true);
 assert.equal(isOrderable({...row,has_variants:true},[]),false);
 assert.equal(isOrderable({...row,payload:{...payload,optionGroups:[null]}},[variant()]),false);
});
test('confirmation and actor shape are required before connecting',async()=>{
 const never={connect(){assert.fail('should have rejected before connecting');}};
 for(const input of [null,undefined,'bad'])await assert.rejects(founderCategoryReadiness(never,input),{status:403});
 for(const input of [[],{},false,{categoryId:'camera',previewToken:'a'.repeat(64),confirm:false},{categoryId:'camera',previewToken:'bad',confirm:true}]){
  await assert.rejects(founderCategoryReadiness(never,founder,input),{status:400});
 }
});
test('PostgreSQL: disabled ancestry, drafts/test/seller/variant exclusions, guarded root publication', {skip:!process.env.ESHOP_READINESS_PGLITE},async()=>{
 const {PGlite}=await import(process.env.ESHOP_READINESS_PGLITE);
 const db=new PGlite();
 const pool={connect:async()=>({query:async(sql,params)=>db.query(sql,params),release(){}})};
 const verify=body=>founderCategoryReadiness(pool,founder,body);
 const confirm=(categoryId,previewToken)=>verify({categoryId,previewToken,confirm:true});
 try {
  await db.exec(`
   CREATE SCHEMA shop;
   CREATE TABLE shop.local_users(id uuid PRIMARY KEY,role text,is_founder bool,blocked bool);
   CREATE TABLE shop.seller_stores(id uuid PRIMARY KEY,owner_id uuid,status text);
   CREATE TABLE shop.categories(id text PRIMARY KEY,root_id text,parent_id text,title text,enabled bool,position int);
   CREATE TABLE shop.catalog_products(id text PRIMARY KEY,payload jsonb,status text,title text);
   CREATE TABLE shop.product_details(product_id text,root_id text,category_id text,sku text,seller_id uuid,is_demo bool);
   CREATE TABLE shop.product_inventory(product_id text,on_hand int,reserved int);
   CREATE TABLE shop.variants(id int PRIMARY KEY,product_id text,enabled bool,options jsonb,price numeric,old_price numeric,image_paths text[]);
   CREATE TABLE shop.variant_inventory(variant_id int,product_id text,on_hand int,reserved int);
   CREATE TABLE shop.admin_audit(actor_id uuid,action text,target text);
   INSERT INTO shop.local_users VALUES ('${founder}','admin',true,false),('${seller}','customer',false,false);
   INSERT INTO shop.seller_stores VALUES ('${store}','${seller}','approved');
   INSERT INTO shop.categories VALUES ('main','main',NULL,'Main',false,1),('open','main','main','Open',true,1),
    ('hidden','main','open','Hidden',false,2),('deep','main','hidden','Deep',true,3),('live','live',NULL,'Live',true,2),
    ('empty','empty',NULL,'Empty',false,3);
  `);
  async function add(id,{categoryId='open',root='main',sellerId=store,stock=4,reserved=0,status='active',demo=false,title=id,options={}}={}){
   await db.query('INSERT INTO shop.catalog_products VALUES($1,$2,$3,$4)',[id,JSON.stringify({...payload,...options,title}),status,title]);
   await db.query('INSERT INTO shop.product_details VALUES($1,$2,$3,$1,$4,$5)',[id,root,categoryId,sellerId,demo]);
   await db.query('INSERT INTO shop.product_inventory VALUES($1,$2,$3)',[id,stock,reserved]);
  }
  await add('camera');
  await add('hiddenleaf',{categoryId:'deep'});
  await add('draft',{status:'draft'});
  await add('detached',{sellerId:null});
  await add('reserved',{stock:1,reserved:1});
  await add('descriptor-test',{title:'[სატესტო] Camera'});
  await add('demo',{demo:true});
  await add('payload-flag',{options:{testBatch:'catalog-demo'}});
  await add('exact',{categoryId:'live',root:'live',options:{optionGroups:[group]}});
  await db.query("INSERT INTO shop.variants VALUES(1,'exact',true,'{\"color\":\"black\"}',25,25,NULL),(2,'exact',true,'{\"color\":\"white\"}',25,25,NULL)");
  await db.exec("INSERT INTO shop.variant_inventory VALUES(1,'exact',3,2),(2,'exact',8,0)");
  await assert.rejects(founderCategoryReadiness(pool,seller),{status:403});
  const first=(await verify()).categories;
  assert.deepEqual(first.map(x=>[x.id,x.enabled,x.count]),[['main',false,1],['live',true,1],['empty',false,0]]);
  await assert.rejects(confirm('empty',first[2].previewToken),{status:409,message:'category_readiness_empty'});
  await assert.rejects(confirm('open',first[0].previewToken),{status:404});
  await db.exec("UPDATE shop.local_users SET blocked=true WHERE role='customer'");
  await assert.rejects(confirm('main',first[0].previewToken),{status:409,message:'category_readiness_empty'});
  await db.exec("UPDATE shop.local_users SET blocked=false WHERE role='customer'; UPDATE shop.seller_stores SET status='suspended'");
  await assert.rejects(confirm('main',first[0].previewToken),{status:409,message:'category_readiness_empty'});
  await db.exec("UPDATE shop.seller_stores SET status='approved'; UPDATE shop.variant_inventory SET reserved=3 WHERE variant_id=1; UPDATE shop.product_inventory SET reserved=4 WHERE product_id='camera'");
  await assert.rejects(confirm('main',first[0].previewToken),{status:409,message:'category_readiness_empty'});
  assert.equal((await verify()).categories[1].count,0);
  await add('camera2');
  await assert.rejects(confirm('main',first[0].previewToken),{status:409,message:'category_readiness_changed'});
  const [fresh]=(await verify()).categories;
  assert.deepEqual(await confirm('main',fresh.previewToken),{category:{id:'main',title:'Main',enabled:true,count:1}});
  await assert.rejects(confirm('main',fresh.previewToken),{status:409,message:'category_readiness_already_enabled'});
  assert.deepEqual((await db.query('SELECT action,target FROM shop.admin_audit')).rows,[{action:'category.publish',target:'main'}]);
  assert.equal((await db.query("SELECT enabled FROM shop.categories WHERE id='hidden'")).rows[0].enabled,false);
 }finally {await db.close();}
});
