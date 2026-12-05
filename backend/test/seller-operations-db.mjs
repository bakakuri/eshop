import assert from 'node:assert/strict';
import pg from 'pg';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createLocalServer} from '../src/local-server.mjs';
import {localAuth} from '../src/local-auth.mjs';
import {localAdmin} from '../src/local-admin.mjs';

const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')throw Error('Requires explicitly disposable local PostgreSQL');
process.env.ESHOP_PUBLIC_AUTH_ENABLED='true';
process.env.ESHOP_PUBLIC_AUTH_RATE_KEY=randomBytes(32).toString('hex');
const root=new pg.Pool({connectionString:db.href});
const mk=role=>{const target=new URL(db);target.username=role;return new pg.Pool({connectionString:target.href});};
const publicPool=mk('eshop_public_app'),owners=mk('eshop_owner_runtime');
let server;
try{
 for(const name of ['001_runtime_role', '003_public_auth_rate_limits', '004_public_runtime_role', '005_public_login_trigger', '006_public_founder', '007_owner_password_management', '008_public_account_pages', '009_public_profile', '010_public_actor_scope', '011_public_store_applications', '012_catalog_popularity', '013_private_purchase_chats', '014_public_banners', '015_seller_catalog_media', '016_account_helpdesk', '017_purchase_chat_read_and_close', '018_optional_product_brand', '019_taxonomy_requests', '020_seller_offers', '021_founder_taxonomy_inbox', '022_managed_home_guides', '023_category_brands', '024_taxonomy_management', '025_brand_category_inheritance', '026_brand_photos', '027_purchase_chat_milestones', '028_purchase_chat_commerce', '029_storefront_engagement', '032_store_city_delivery_quotes', '033_storefront_signals', '034_seller_editor_drafts', '035_public_seller_trust', '037_founder_operations', '038_search_insights', '039_purchase_chat_reorders', '044_storefront_delivery_cities', '049_founder_search_periods', '051_product_guides', '053_purchase_terms_partial_returns', '054_purchase_order_complaints', '055_pickup_slots', '057_seller_publication_schedule', '059_founder_catalog_media_audit', '061_seller_order_pause', '064_storefront_community', '065_measured_store_dispatch', '066_founder_purchase_funnel', '067_founder_change_journal', '068_seller_live_revisions', '070_founder_campaign_calendar', '071_founder_public_collections', '088_seller_stock_operations', '089_seller_order_operations', '090_seller_order_packing']){
  await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 }
 await root.query("ALTER ROLE eshop_public_app LOGIN; ALTER ROLE eshop_owner_runtime LOGIN");
 const plain=localAuth(root),hosted=localAuth(publicPool,{publicCloud:true}),password='Local-test-only-97531';
 async function user(name,founder=false){
  const email=name+'@example.invalid';await plain.register({name,email,password});
  if(founder)await root.query("UPDATE shop.local_users SET role='admin',is_founder=true WHERE email=$1",[email]);
  return await hosted.login({email,password});
 }
 const founder=await user('founder',true),seller=await user('seller'),second=await user('second'),staff=await user('staff'),buyer=await user('buyer');
 const firstStore=randomUUID(),secondStore=randomUUID();
 const {id:ownerId}=seller.user,{id:secondId}=second.user,{id:employee}=staff.user;
 await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,status) VALUES($1,$2,'First store','approved'),($3,$4,'Second store','approved')",[firstStore,ownerId,secondStore,secondId]);
 const hosts=[];server=createLocalServer(publicPool,{cloud:true,publicCloud:true,ownerPool:owners,hosts});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));hosts.push('127.0.0.1:'+server.address().port);
 const base='http://'+hosts[0],endpoint='/api/v1/seller/operations';
 async function req(path,actor=null,body,expect=200,origin='https://'+hosts[0]){
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'x-vercel-forwarded-for':'192.0.2.177',...(actor?{cookie:'eshop_local_session='+actor.token}:{}),
   ...(body!==undefined?{'content-type':'application/json',origin}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=await r.json();assert.equal(r.status,expect,path+' '+JSON.stringify(data));return data;
 }
 const get=actor=>req(endpoint+'?userId='+actor.user.id,actor);
 const put=(actor,body,expect)=>req(endpoint,actor,{userId:actor.user.id,...body},expect);
 const product='seller-shoe-fixture',otherProduct='seller-other-fixture',snapshotItems=[{id:product,title:'Shoe',sku:'SHOE',quantity:2,price:30,buyerEmail:'DO NOT EXPOSE',selected:[{label:'Size',valueId:'42',private:'DO NOT EXPOSE'}]},
  {id:otherProduct,title:'Laces',sku:'LACES',quantity:1,private:'DO NOT EXPOSE'}];
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('seller-ops-root',NULL,'seller-ops-root','Fixture','brand-bags.png',0)");
 const variants=[{options:{size:'42',color:'purple'},stock:9,price:30}];
 const groups=[{id:'size',label:'Size',values:['42']},{id:'color',label:'Color',values:['purple']}];
 const adm=localAdmin(owners,{hostedSellerMedia:true});
 const input={entity:'product',action:'save',data:{id:product,title:'Shoe',sku:'SHOE',price:30,stock:10,categoryId:'seller-ops-root',brandId:null,images:['brand-bags.png'],status:'active',optionGroups:groups,variants,sellerId:firstStore}};
 await adm.change(founder.user.id,input,false,'admin');
 await adm.change(founder.user.id,{...input,data:{...input.data,id:otherProduct,sku:'OTHER',title:'Other fixture',sellerId:secondStore}},false,'admin');
 const order=randomUUID(),otherOrder=randomUUID(),request=randomUUID();
 for(const [id,s,sid,p,stage] of [[order,ownerId,firstStore,product,'paid'],[otherOrder,secondId,secondStore,otherProduct,'paid'],[request,ownerId,firstStore,product,'requested']]){
  await root.query(`INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot,milestone)
   VALUES($1,$2,$3,$4,$5,$6,$7,2,$8,$9)`,[id,buyer.user.id,s,founder.user.id,sid,p,randomBytes(32).toString('hex'),JSON.stringify({id:p,items:snapshotItems,buyerName:'PRIVATE BUYER'}),stage]);
 }
 await req(endpoint,null,undefined,401);
 await req(endpoint+'?userId='+buyer.user.id,seller,undefined,409);
 await req(endpoint,seller,{userId:ownerId,action:'set_hours'},403,'https://other.invalid');
 assert.equal((await get(seller)).manifest.orders.length,1);
 const manifest=(await get(seller)).manifest.orders[0];
 assert.equal(manifest.id,order);assert.equal(manifest.items[0].quantity,2);assert.equal(manifest.items[0].options[0].value,'42');
 assert(!JSON.stringify(manifest).includes('DO NOT EXPOSE'));assert(!JSON.stringify(manifest).includes('PRIVATE BUYER'));
 assert.equal((await get(staff)).manifest.orders.length,0);
 await put(seller,{action:'add_staff',id:employee});
 const staffData=await get(staff);assert.equal(staffData.workspace,null);assert.deepEqual(staffData.manifest.orders.map(x=>x.id),[order]);
 await put(staff,{action:'set_stock_settings',id:product,threshold:3,barcode:'SHOE-01'},403);
 await put(staff,{action:'remove_staff',id:employee},403);
 await put(staff,{action:'mark_packed',id:request,packed:true},404);
 await put(staff,{action:'mark_packed',id:otherOrder,packed:true},404);
 assert.equal((await put(staff,{action:'mark_packed',id:order,packed:true})).manifest.orders[0].packed,true);
 assert.equal((await get(seller)).manifest.orders[0].packed,true);
 assert.equal((await root.query("SELECT milestone FROM shop.purchase_chat_threads WHERE id=$1",[order])).rows[0].milestone,'paid');
 await req('/api/v1/admin?userId='+employee,staff,undefined,403);
 await put(seller,{action:'remove_staff',id:employee});
 assert.deepEqual((await get(staff)).manifest.orders,[]);
 await put(staff,{action:'mark_packed',id:order,packed:false},404);
 await put(seller,{action:'set_stock_settings',id:otherProduct,threshold:3,barcode:'SHOE-01'},404);
 let result=await put(seller,{action:'set_stock_settings',id:product,threshold:8,barcode:'SHOE-01'});
 assert.equal(result.workspace.products[0].threshold,8);assert.equal(result.workspace.products[0].barcode,'SHOE-01');
 result=await put(seller,{action:'queue',id:product,target:25});assert.equal(result.workspace.products[0].target,25);
 result=await put(seller,{action:'unqueue',id:product});assert.equal(result.workspace.products[0].target,null);
 const variant=result.workspace.products[0].variants[0];
 await root.query("UPDATE shop.variant_inventory SET reserved=4 WHERE variant_id=$1",[variant.id]);
 const matrix={action:'variant_matrix',id:product,rows:[{id:variant.id,stock:8,beforeStock:9,beforeReserved:4}]};
 await put(seller,{...matrix,rows:[{...matrix.rows[0],beforeReserved:0}]},409);
 await put(seller,{...matrix,rows:[{...matrix.rows[0],stock:3}]},409);
 result=await put(seller,matrix);
 assert.deepEqual(result.workspace.products[0].variants[0],{...variant,stock:8,reserved:4,available:4});
 assert(result.workspace.movements.some(x=>x.variant_id===variant.id&&x.from_stock===9&&x.to_stock===8&&x.to_reserved===4));
 await assert.rejects(owners.query("DELETE FROM shop.seller_stock_movements"),{code:'42501'});
 await assert.rejects(publicPool.query("SELECT shop.seller_order_manifest($1)",[ownerId]),{code:'42501'});
 const days=[['09:30','16:00'],null,null,null,null,null,null];
 await put(seller,{action:'set_hours',zone:'not-a-zone',days},400);
 await put(seller,{action:'set_hours',zone:'Asia/Tbilisi',days});
 assert.deepEqual((await req('/api/v1/storefront/seller-hours?storeId='+firstStore)).hours,{zone:'Asia/Tbilisi',days});
 await put(seller,{action:'save_reply',label:'Hello',text:'Hi there'});
 assert.equal((await req('/api/v1/seller/reply-templates?userId='+ownerId,seller)).templates[0].body,'Hi there');
 assert.deepEqual((await req('/api/v1/seller/reply-templates?userId='+secondId,second)).templates,[]);
 assert.deepEqual((await req('/api/v1/seller/reply-templates?userId='+employee,staff)).templates,[]);
 // The database-backed order manifest and inventory trigger run before and after restart independently of UI/localStorage.
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"archived\"') WHERE id=$1",[product]);
 await root.query("UPDATE shop.categories SET enabled=false WHERE id='seller-ops-root'");
 await put(seller,{action:'restore',id:product},409);
 await root.query("UPDATE shop.categories SET enabled=true WHERE id='seller-ops-root'");
 result=await put(seller,{action:'restore',id:product});
 assert.equal(result.workspace.products[0].id,product);assert.equal(result.workspace.products[0].status,'active');assert.equal(result.workspace.products[0].sku,'SHOE');
 assert.equal(result.workspace.products[0].variants[0].reserved,4);
 console.log('Seller operations: all isolated DB/HTTP assertions passed');
}finally{
 if(server)await new Promise(resolve=>server.close(resolve));
 await Promise.all([root.end(),publicPool.end(),owners.end()]);
}
