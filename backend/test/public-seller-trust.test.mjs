import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
import {storefrontSellerTrust} from '../cloud/public-seller-trust.mjs';

test('seller trust accepts only a validated public product key and normalizes Vercel forwarding',async()=>{
 const expected={approved:true};
 const pool={query:async(sql,params)=>{
  assert.match(sql,/SELECT shop\.storefront_seller_trust/);assert.deepEqual(params,['demo-id']);
  return {rows:[{trust:expected}]};
 }};
 assert.deepEqual(await storefrontSellerTrust(pool,new URLSearchParams('productId=demo-id&path=v1'),{productId:'demo-id'}),{trust:expected});
 await assert.rejects(storefrontSellerTrust(pool,new URLSearchParams('productId=demo-id'),{productId:'different'}),{status:400});
 await assert.rejects(storefrontSellerTrust(pool,new URLSearchParams('productId=demo-id&id=private')),{status:400});
});

test('PostgreSQL: public displays only factual approval and anonymous minimum-sized aggregates',{skip:!process.env.ESHOP_SELLER_TRUST_DB_URL},async()=>{
 const url=new URL(process.env.ESHOP_SELLER_TRUST_DB_URL);
 if(process.env.ESHOP_DISPOSABLE_DB!=='yes'||!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Requires disposable local PostgreSQL');
 const root=new pg.Pool({connectionString:url.href});
 const publicUrl=new URL(url.href),pwd=randomBytes(24).toString('hex');
 publicUrl.username='eshop_public_app';publicUrl.password=pwd;
 const publicPool=new pg.Pool({connectionString:publicUrl.href});
 let server;
 try{
  for(const name of ['001_runtime_role','003_public_auth_rate_limits','004_public_runtime_role','005_public_login_trigger','006_public_founder','007_owner_password_management','008_public_account_pages','009_public_profile','010_public_actor_scope','011_public_store_applications','012_catalog_popularity','013_private_purchase_chats','014_public_banners','015_seller_catalog_media','016_account_helpdesk','017_purchase_chat_read_and_close','018_optional_product_brand','019_taxonomy_requests','020_seller_offers','021_founder_taxonomy_inbox','022_managed_home_guides','023_category_brands','024_taxonomy_management','025_brand_category_inheritance','026_brand_photos','027_purchase_chat_milestones','028_purchase_chat_commerce','029_storefront_engagement','035_public_seller_trust']){
   await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
  }
  await root.query(`ALTER ROLE eshop_public_app LOGIN PASSWORD '${pwd}'`);
  async function account(key,founder=false){
   const id=randomUUID();
   await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash,role,is_founder) VALUES($1,$2,'PRIVATE NAME','fixture-only',$3,$4)",[id,key+'@example.invalid',founder?'admin':'customer',founder]);
   return id;
  }
  const [seller,founder,otherSeller]=await Promise.all([account('seller'),account('founder',true),account('otherseller')]);
  const store=randomUUID(),otherStore=randomUUID();
  await root.query("INSERT INTO shop.seller_stores (id,owner_id,name,status) VALUES($1,$2,'PRIVATE SHOP','approved'),($3,$4,'PRIVATE OTHER SHOP','approved')",[store,seller,otherStore,otherSeller]);
  await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('trust-root',NULL,'trust-root','Trust root','brand-bags.png',0)");
  async function item(id,owner,{test=false,status='active'}={}){
   const payload={id,status,category:'trust-root',brand:'',stock:20,title:'Real-looking item',price:15,currency:'GBP',...(test?{testBatch:'local-check'}:{})};
   await root.query("INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)",[id,payload]);
   await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id) VALUES($1,'trust-root','trust-root',$1,false,$2)",[id,owner]);
   await root.query("INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,20)",[id]);
  }
  await item('trust-item',store);await item('other-item',otherStore);await item('unassigned-item',null);
  await item('test-item',store,{test:true});await item('draft-item',store,{status:'draft'});
  async function thread(buyer,{product='trust-item',age=2,storeId=store,sellerId=seller,reply=true,delivery=true,returned=false}={}){
   const id=randomUUID();
   await root.query(`INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot,created_at,milestone,milestone_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,1,jsonb_build_object('id',$6::text,'title','Private item snapshot'),now()-$8::int*interval '1 day',$9,now()-$8::int*interval '1 day'+interval '1 hour')`,
     [id,buyer,sellerId,founder,storeId,product,randomBytes(32).toString('hex'),age,delivery?'delivered':'requested']);
   async function note(sender,minutes,milestone=null,commerce=null){
    await root.query(`INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,created_at,milestone,commerce_event)
      VALUES($1,$2,'PRIVATE MESSAGE',now()-$3::int*interval '1 day'+$4::int*interval '1 minute',$5,$6)`,[id,sender,age,minutes,milestone,commerce]);
   }
   await note(buyer,1);await note(founder,2);await note(sellerId,3,null,'hold_renewed');
   if(reply)await note(sellerId,41);
   if(delivery){
    await note(buyer,61,'delivered');
    await root.query(`INSERT INTO shop.purchase_chat_commerce(thread_id,quote,hold_state,shipment,return_request)
      VALUES($1,'{}','committed','{"trackingNumber":"PRIVATE TRACKING"}',$2)`,[id,returned?{status:'approved'}:null]);
   }
  }
  const handles=[];
  for(let i=0;i<8;i++)handles.push(await account('buyer'+i));
  for(let i=0;i<4;i++)await thread(handles[i]);
  async function get(id){return storefrontSellerTrust(publicPool,new URLSearchParams({productId:id}));}
  assert.deepEqual(await get('trust-item'),{trust:{approved:true,identityVerified:null,completedOrders:null,buyerConfirmedDeliveries:null,averageFirstReplyMinutes:null,windowDays:90}});
  await thread(handles[4]);await thread(handles[5],{product:'test-item'});await thread(handles[5],{product:'draft-item',delivery:false,reply:false});
  await thread(handles[6],{age:100});await thread(handles[7],{returned:true,reply:false});
  await thread(handles[0],{product:'other-item',storeId:otherStore,sellerId:otherSeller});
  server=createServer(async(req,res)=>{
   try{const data=await storefrontSellerTrust(publicPool,new URL(req.url,'http://127.0.0.1').searchParams);
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(data));
   }catch(e){res.writeHead(e.status||500);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const remote=await fetch('http://127.0.0.1:'+server.address().port+'/api/v1/storefront/seller-trust?productId=trust-item');
  assert.equal(remote.status,200);
  const proof=await remote.text();
  assert.ok(!/PRIVATE|example.invalid|tracking|owner|storeId|buyerId/.test(proof));
  assert.deepEqual(JSON.parse(proof),{trust:{approved:true,identityVerified:null,completedOrders:null,buyerConfirmedDeliveries:5,averageFirstReplyMinutes:40,windowDays:90}});
  for(const id of ['unassigned-item','test-item','draft-item','missing-item'])assert.deepEqual(await get(id),{trust:null});
  assert.equal((await get('other-item')).trust.buyerConfirmedDeliveries,null);
  assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.purchase_chat_messages')).rows[0].n,0);
  assert.equal((await publicPool.query("SELECT has_function_privilege('anon','shop.storefront_seller_trust(text)','EXECUTE') AS allowed")).rows[0].allowed,false);
  await root.query("UPDATE shop.local_users SET blocked=true WHERE id=$1",[seller]);
  assert.deepEqual(await get('trust-item'),{trust:null});
 }finally{if(server)await new Promise(r=>server.close(r));await Promise.all([root.end(),publicPool.end()]);}
});
