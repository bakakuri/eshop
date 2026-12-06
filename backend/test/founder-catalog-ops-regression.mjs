import assert from 'node:assert/strict';
import {duplicateSignals} from '../cloud/founder-catalog-ops.mjs';
import {PNG} from 'pngjs';
import {randomUUID} from 'node:crypto';

export async function assertFounderCatalogOps({root,req,founder,buyer,publicPool}){
 const endpoint='/api/v1/admin/catalog-ops?userId='+founder.user.id;
 await req(endpoint,null,undefined,false,403);
 await req(endpoint,buyer,undefined,false,403);
 await req(endpoint.replace(founder.user.id,buyer.user.id),founder,undefined,false,409);
 await req(endpoint+'&filter=notvalid',founder,undefined,false,400);
 await assert.rejects(publicPool.query('SELECT * FROM shop.founder_private_media_references($1)',[founder.user.id]),{code:'42501'});
 const px=new PNG({width:3,height:2});px.data.fill(31);
 const uploaded=await req('/api/v1/admin',founder,{userId:founder.user.id,entity:'media',action:'upload',data:{filename:'Catalog ops unused fixture.png',base64:PNG.sync.write(px).toString('base64')}});
 const m=uploaded.media.find(x=>x.filename==='Catalog ops unused fixture.png');
 assert.ok(m.hash);
 const miss=await req(endpoint+'&view=media&filter=unused',founder);
 assert.ok(miss.stats.totalBytes>=miss.stats.staffBytes&&miss.stats.relationBytes>0&&miss.stats.dbBytes>0);
 assert.ok(miss.stats.unusedCount>=1);
 assert.ok(miss.rows.some(x=>x.hash===m.hash&&x.count===0));
 const category='qa-ops-cat',unusedCategory='qa-ops-unused',items=['qa-ops-1','qa-ops-2'];
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,NULL,$1,'Batch category',$3,0,true),($2,NULL,$2,'Empty fixture','missing-image.png',0,true)",[category,unusedCategory,m.path]);
 const {rows:[brand]}=await root.query("INSERT INTO shop.brands(name) VALUES('Batch mismatch brand') RETURNING id");
 for(const [i,p] of items.entries()){
  const data={id:p,category,title:'Duplicate QA Test',name:'Old display',brand:'Batch mismatch brand',price:13.33,
   stock:3,modelNumber:i?'AB 12':'ＡＢ-１２',currency:'GEL',status:'active',taxonomyPathIds:[category],taxonomyPath:['Batch category'],categoryLabel:'Batch category',image:i?'brand-bags.png':'fixture-does-not-exist.png'};
  await root.query("INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)",[p,data]);
  await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo) VALUES($1,$2,$2,$3,$4,false)",[p,category,brand.id,'Code-'+i]);
 }
 const allMedia=await req(endpoint+'&view=media',founder);
 const r=allMedia.rows.find(x=>x.hash===m.hash);
 // Ranked by size, so very small fixtures can be on a later page. Probe that page if necessary.
 let asset=r,current=allMedia;
 for(let n=0;!asset&&current.next!==null&&n<20;n++){
  current=await req(endpoint+'&view=media&offset='+current.next,founder);asset=current.rows.find(x=>x.hash===m.hash);
 }
 assert.equal(asset.references[0].kind,'category');assert.equal(asset.references[0].id,category);
 const dupe=await req(endpoint+'&view=duplicates&filter=name',founder);
 assert.ok(dupe.rows.some(x=>x.items.some(y=>y.id===items[0])&&x.items.some(y=>y.id===items[1])));
 assert.equal(duplicateSignals([{id:'a',title:'ABC',sku:'qa-1',image:'brand-bags.png'},{id:'b',title:'ＡＢＣ',sku:'QA 1',image:'brand-bags.png'}]).length,2);
 const model=await req(endpoint+'&view=duplicates&filter=model',founder);
 assert.ok(model.rows.some(g=>g.type==='model'&&g.value==='ab12'&&g.items.map(x=>x.id).join(',')===items.join(',')));
 await req(endpoint+'&view=health&filter=evidence',buyer,undefined,false,403);
 await assert.rejects(publicPool.query('SELECT * FROM shop.catalog_stock_evidence_times($1,NULL,$2)',[founder.user.id,items]),{code:'42501'});
 const health=await req(endpoint+'&view=health',founder);
 assert.ok(health.stats.images>=2&&health.stats.empty>=1&&health.stats.brands>=2);
 const brandResult=await req(endpoint+'&view=health&filter=brand',founder);
 assert.ok(brandResult.rows.some(x=>x.id===items[0]&&x.value==='Batch mismatch brand'));
 const imageResult=await req(endpoint+'&view=health&filter=image',founder);
 assert.ok(imageResult.rows.some(x=>x.id===items[0]&&x.value==='fixture-does-not-exist.png'));
 const salesPath=endpoint+'&view=readiness';
 await req(salesPath,buyer,undefined,false,403);
 await req(salesPath,founder,{action:'preview',entity:'product',edits:[{id:items[0],title:'Must not write'}]},false,405);
 const sales=await req(salesPath+'&filter=issues',founder);
 assert.equal(sales.readOnly,true);assert.equal(sales.supplierVerified,false);
 let salesPage=sales,missing=sales.rows.find(x=>x.id===items[0]);
 for(let i=0;!missing&&salesPage.next!==null&&i<50;i++){
  salesPage=await req(salesPath+'&filter=issues&offset='+salesPage.next,founder);
  missing=salesPage.rows.find(x=>x.id===items[0]);
 }
 assert.ok(missing&&['description','photo','store','stock','stock_evidence','warranty'].every(key=>missing.issues.includes(key)));
 await root.query("UPDATE shop.product_details SET is_demo=true WHERE product_id=$1",[items[0]]);
 const changedSales=await req(salesPath+'&filter=issues',founder);
 assert.equal(changedSales.stats.demoExcluded,sales.stats.demoExcluded+1);
 assert.equal(changedSales.stats.listed,sales.stats.listed-1);
 await root.query("UPDATE shop.product_details SET is_demo=false WHERE product_id=$1",[items[0]]);
 const {rows:[store]}=await root.query("SELECT id FROM shop.seller_stores WHERE owner_id=$1 AND status='approved'",[buyer.user.id]);
 assert.ok(store);
 const evidenceProduct='qa-stock-verification-evidence',evidenceCategory='qa-stock-evidence-category';
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,NULL,$1,'Evidence fixtures','brand-bags.png',0,true)",[evidenceCategory]);
 await root.query(`INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)`,[evidenceProduct,
  {id:evidenceProduct,title:'Evidence QA',category:evidenceCategory,brand:'',price:8,stock:10,currency:'GEL',status:'active',image:'brand-bags.png'}]);
 await root.query(`INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id)
   VALUES($1,$2,$2,'QA-EVIDENCE',false,$3)`,[evidenceProduct,evidenceCategory,store.id]);
 await root.query("INSERT INTO shop.product_inventory(product_id,on_hand,reserved,verified) VALUES($1,10,2,true)",[evidenceProduct]);
 await root.query("INSERT INTO shop.option_groups VALUES($1,'color','Color',0)",[evidenceProduct]);
 await root.query("INSERT INTO shop.option_values VALUES($1,'color','black',0,NULL,NULL,NULL)",[evidenceProduct]);
 const {rows:[variant]}=await root.query(`INSERT INTO shop.variants(product_id,options,price,old_price,image_paths,enabled)
  VALUES($1,'{"color":"black"}',8,8,ARRAY['brand-bags.png'],true) RETURNING id::text`,[evidenceProduct]);
 await root.query("INSERT INTO shop.variant_inventory(variant_id,product_id,on_hand,reserved,verified) VALUES($1,$2,8,2,true)",[variant.id,evidenceProduct]);
 const evidenceRoute=endpoint+'&view=health&filter=evidence';
 const getEvidence=async()=>{
  let page=await req(evidenceRoute,founder),row=page.rows.find(x=>x.id===evidenceProduct);
  for(let i=0;!row&&page.next!==null&&i<50;i++){
   page=await req(evidenceRoute+'&offset='+page.next,founder);
   row=page.rows.find(x=>x.id===evidenceProduct);
  }
  return row;
 };
 assert.equal((await getEvidence()).reason,'missing');
 await root.query(`INSERT INTO shop.founder_stock_verification_log(product_id,actor_id,store_id,sku,evidence,snapshot,verified_at)
  VALUES($1,$2,$3,'QA-EVIDENCE','PRIVATE count evidence',$4,now()-interval '31 days')`,[evidenceProduct,founder.user.id,store.id,
   {variants:[{id:variant.id,onHand:8,reserved:2}]}]);
 assert.equal((await getEvidence()).reason,'aged');
 const workspace=(await req('/api/v1/seller/operations?userId='+buyer.user.id,buyer)).workspace;
 const evidenceStock=workspace.products.find(x=>x.id===evidenceProduct);
 assert.ok(evidenceStock?.lastVerifiedAt&&evidenceStock.available===8&&evidenceStock.verified);
 assert.equal(evidenceStock.variants[0].available,6);
 assert.equal(evidenceStock.variants[0].lastVerifiedAt,evidenceStock.lastVerifiedAt);
 assert.ok(!JSON.stringify(workspace).includes('PRIVATE count evidence'));
 await root.query('UPDATE shop.variant_inventory SET on_hand=on_hand+1 WHERE variant_id=$1',[variant.id]);
 assert.equal((await getEvidence()).reason,'changed');
 await req(endpoint,founder,{action:'preview',entity:'price',edits:[{id:evidenceProduct,price:11}]},false,409);
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"archived\"') WHERE id=$1",[evidenceProduct]);
 const edit={action:'preview',entity:'category',edits:[{id:category,title:'Renamed category'}]};
 const preview=await req(endpoint,founder,edit);
 assert.equal(preview.changes[0].before,'Batch category');assert.equal(preview.impacts.length,2);
 assert.equal(preview.impacts[0].afterLabel,'Renamed category');
 assert.equal((await root.query('SELECT title FROM shop.categories WHERE id=$1',[category])).rows[0].title,'Batch category');
 const apply={...edit,action:'apply',confirm:true,token:preview.token};
 await req(endpoint,founder,apply,true,403);
 await root.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('categoryLabel','Concurrent edit') WHERE id=$1",[items[0]]);
 await req(endpoint,founder,apply,false,409);
 assert.equal((await root.query('SELECT title FROM shop.categories WHERE id=$1',[category])).rows[0].title,'Batch category');
 const preview2=await req(endpoint,founder,edit);
 assert.equal((await req(endpoint,founder,{...apply,token:preview2.token})).impacted,2);
 assert.deepEqual((await root.query("SELECT payload->>'categoryLabel' AS label,payload->'taxonomyPath' AS path,payload->>'price' AS price FROM shop.catalog_products WHERE id=$1",[items[0]])).rows[0],{label:'Renamed category',path:['Renamed category'],price:'13.33'});
 const candidates=await req(endpoint+'&view=batch&entity=product&term=qa-ops',founder);
 assert.deepEqual(candidates.items.map(x=>x.id),items);
 assert.deepEqual((await req(endpoint+'&view=batch&entity=product&term=%25',founder)).items,[]);
 const multi={action:'preview',entity:'product',edits:items.map((id,i)=>({id,title:'Renamed product '+i}))};
 const pm=await req(endpoint,founder,multi);
 assert.equal(pm.changes.length,2);
 assert.equal((await req(endpoint,founder,{...multi,action:'apply',confirm:true,token:pm.token})).changed,2);
 assert.equal((await root.query("SELECT count(*)::int AS count FROM shop.admin_audit WHERE action IN ('category.batch_title','product.batch_title')")).rows[0].count,3);
 const price={action:'preview',entity:'price',edits:[{id:items[0],price:17.75},{id:items[1],price:19}]};
 const pricePreview=await req(endpoint,founder,price);
 assert.deepEqual(pricePreview.changes.map(x=>[x.before,x.after,x.currency]),[[13.33,17.75,'GEL'],[13.33,19,'GEL']]);
 assert.equal((await root.query("SELECT price::text AS price FROM shop.catalog_products WHERE id=$1",[items[0]])).rows[0].price,'13.33');
 await req(endpoint,founder,{...price,action:'apply',confirm:true,token:pricePreview.token},true,403);
 await root.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('description','Independent edit') WHERE id=$1",[items[1]]);
 await req(endpoint,founder,{...price,action:'apply',confirm:true,token:pricePreview.token},false,409);
 const price2=await req(endpoint,founder,price);
 assert.equal((await req(endpoint,founder,{...price,action:'apply',confirm:true,token:price2.token})).changed,2);
 const finalPrices=await root.query("SELECT price::numeric AS price,(payload->>'stock')::int AS stock FROM shop.catalog_products WHERE id=ANY($1) ORDER BY id",[items]);
 assert.deepEqual(finalPrices.rows.map(x=>[Number(x.price),x.stock]),[[17.75,3],[19,3]]);
 const {rows:[banner]}=await root.query(`INSERT INTO shop.home_banners(id,image_asset,eyebrow,title,description,cta,badge,theme,action_type,action_target,enabled,position)
  VALUES(gen_random_uuid(),'brand-bags.png','','Batch banner original','','Go','','hero-sale','offers','',false,0) RETURNING id`);
 const bann={action:'preview',entity:'banner',edits:[{id:banner.id,title:'Batch banner changed'}]};
 const bp=await req(endpoint,founder,bann);
 assert.deepEqual(bp.changes,[{id:banner.id,before:'Batch banner original',after:'Batch banner changed',enabled:false}]);
 assert.ok((await req(endpoint+'&view=batch&entity=banner&term=Batch%20banner',founder)).items.some(x=>x.id===banner.id));
 assert.equal((await root.query('SELECT title FROM shop.home_banners WHERE id=$1',[banner.id])).rows[0].title,'Batch banner original');
 await root.query("UPDATE shop.home_banners SET description='Independent edit' WHERE id=$1",[banner.id]);
 await req(endpoint,founder,{...bann,action:'apply',confirm:true,token:bp.token},false,409);
 const bp2=await req(endpoint,founder,bann);
 assert.equal((await req(endpoint,founder,{...bann,action:'apply',confirm:true,token:bp2.token})).changed,1);
 assert.deepEqual((await root.query('SELECT title,description,enabled FROM shop.home_banners WHERE id=$1',[banner.id])).rows[0],
  {title:'Batch banner changed',description:'Independent edit',enabled:false});
 await assertProviderVerifiedTrust({root,req,publicPool,store:store.id,product:evidenceProduct});
 console.log('PASS founder catalog tools: bytes/reference usage, duplicates, health, exact preview, atomic stale rejection, and no unauthenticated writes.');
}

async function assertProviderVerifiedTrust({root,req,publicPool,store,product}){

 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"active\"') WHERE id=$1",[product]);
 const schemaCheck=await root.connect();
 try{
  await schemaCheck.query('BEGIN');
  await schemaCheck.query('ALTER TABLE shop.stripe_order_items RENAME TO stripe_order_items_fixture_hidden');
  await schemaCheck.query('SET LOCAL ROLE eshop_public_app');
  const {rows:[result]}=await schemaCheck.query('SELECT shop.storefront_seller_trust($1) trust',[product]);
  assert.ok(result.trust,'seller trust remains available without the Stripe schema');
  await schemaCheck.query('RESET ROLE');
  const {rows:[baseline]}=await schemaCheck.query('SELECT shop.storefront_seller_trust_base($1) trust',[product]);
  assert.deepEqual(result.trust,baseline.trust);
 }finally{await schemaCheck.query('ROLLBACK');schemaCheck.release();}

 const path='/api/v1/storefront/seller-trust?productId='+product;
 const synthetic=[];
 const {rows:[owner]}=await root.query('SELECT owner_id AS id FROM shop.seller_stores WHERE id=$1',[store]);
 async function create(mode='live',delivered=true,hasCapture=true,aged=false){
  const actor=randomUUID(),id=randomUUID(),k=id.replace(/-/g,'');
  synthetic.push({actor,id});
  await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash,role,is_founder) VALUES($1,$2,'PRIVATE TRUST NAME','fixture-only','customer',false)",[actor,'trust-'+actor+'@example.invalid']);
  await root.query(`INSERT INTO shop.demo_commerce_orders(id,buyer_id,store_id,quote,test_outcome,payment_status,fulfillment_status,held_until,created_at,updated_at)
   VALUES($1,$2,$3,'{"discountMinor":0,"creditMinor":0}','approve','paid',$4,now(),now()-$5::int*interval '1 day',now())`,[id,actor,store,delivered?'delivered':'shipped',aged?100:1]);
  await root.query(`INSERT INTO shop.stripe_order_attempts(checkout_id,buyer_id,provider_mode,amount_minor,currency,expires_at,session_id,payment_intent_id,status)
   VALUES($1,$2,$3,1000,'GEL',now(),$4,$5,'paid')`,[id,actor,mode,'cs_'+(mode==='live'?'live':'test')+'_'+k,'pi_'+k]);
  await root.query("INSERT INTO shop.stripe_order_items(checkout_id,order_id) VALUES($1,$1)",[id]);
  if(hasCapture)await root.query("INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES($1,'capture','stripe_checkout',1000)",[id]);
  if(delivered)await root.query("INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,body) VALUES($1,'receipt_confirmed','buyer','PRIVATE RECEIPT')",[id]);
  return {actor,id};
 }
 try{
  const {rows:[grants]}=await publicPool.query(`SELECT has_function_privilege('shop.storefront_seller_trust_base(text)','EXECUTE') AS base,
    has_table_privilege('shop.stripe_order_attempts','SELECT') AS attempts`);
  assert.deepEqual(grants,{base:false,attempts:false});
  assert.equal((await req(path)).trust.completedOrders,null);
  for(let n=0;n<4;n++)await create();
  await create('sandbox');
  await create('live',true,false);
  await create('live',true,true,true);
  assert.equal((await req(path)).trust.completedOrders,null);
  const shipped=await create('live',false);
  let live=(await req(path)).trust;
  assert.equal(live.completedOrders,5);assert.equal(Object.hasOwn(live,'liveBuyerConfirmedDeliveries'),false);
  assert.ok(!JSON.stringify(live).includes('PRIVATE')&&!JSON.stringify(live).includes(owner.id));
  await root.query("UPDATE shop.demo_commerce_orders SET fulfillment_status='delivered' WHERE id=$1",[shipped.id]);
  await root.query("INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,body) VALUES($1,'receipt_confirmed','buyer','PRIVATE RECEIPT')",[shipped.id]);
  live=(await req(path)).trust;
  assert.equal(live.completedOrders,5);assert.equal(live.liveBuyerConfirmedDeliveries,5);
 }finally{
  const ids=synthetic.map(x=>x.id),accounts=synthetic.map(x=>x.actor);
  await root.query("DELETE FROM shop.stripe_order_items WHERE order_id=ANY($1::uuid[])",[ids]);
  await root.query("DELETE FROM shop.stripe_order_attempts WHERE checkout_id=ANY($1::uuid[])",[ids]);
  await root.query("DELETE FROM shop.demo_commerce_orders WHERE id=ANY($1::uuid[])",[ids]);
  await root.query("DELETE FROM shop.local_users WHERE id=ANY($1::uuid[])",[accounts]);
  await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"archived\"') WHERE id=$1",[product]);
 }
 console.log('PASS real seller trust: confirmed live-only counts, independently thresholded buyer receipts, no individual or monetary fields.');
}
