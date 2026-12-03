import assert from 'node:assert/strict';
import pg from 'pg';
import {PNG} from 'pngjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createLocalServer} from '../src/local-server.mjs';
import {localAuth} from '../src/local-auth.mjs';
import {localOrders} from '../src/local-orders.mjs';
import {localFinance} from '../src/local-finance.mjs';

const db=new URL(process.env.DATABASE_URL);
process.env.ESHOP_PUBLIC_AUTH_ENABLED='true';
process.env.ESHOP_PUBLIC_AUTH_RATE_KEY=randomBytes(32).toString('hex');
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')throw Error('Requires explicitly disposable local PostgreSQL');
const root=new pg.Pool({connectionString:db.href});
const testRolePassword=randomBytes(24).toString('hex');
const mk=role=>{const target=new URL(db);target.username=role;target.password=testRolePassword;return new pg.Pool({connectionString:target.href});};
const publicPool=mk('eshop_public_app'),owners=mk('eshop_owner_runtime');
let server;
try{
 for(const name of ['001_runtime_role','003_public_auth_rate_limits','004_public_runtime_role','005_public_login_trigger','006_public_founder','007_owner_password_management','008_public_account_pages','009_public_profile','010_public_actor_scope','011_public_store_applications','012_catalog_popularity','013_private_purchase_chats','014_public_banners']){
  await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 }
 await root.query(`ALTER ROLE eshop_public_app LOGIN PASSWORD '${testRolePassword}'; ALTER ROLE eshop_owner_runtime LOGIN PASSWORD '${testRolePassword}';`);
 const ordinary=localAuth(root),publicAuth=localAuth(publicPool,{publicCloud:true}),password='Local-test-only-45678';
 async function testAccount(role){
  const email=role+'@example.invalid';
  await ordinary.register({email,name:role,password});
  await root.query("UPDATE shop.local_users SET role=$2,is_founder=($2='admin') WHERE email=$1",[email,role]);
  const result=await publicAuth.login({email,password});return result;
 }
 const founder=await testAccount('admin'),catalog=await testAccount('catalog_manager'),orders=await testAccount('order_manager'),buyer=await testAccount('customer');
 await publicAuth.register({email:'other@example.invalid',name:'other',password});
 const other=await publicAuth.login({email:'other@example.invalid',password});
 const allow=[];
 server=createLocalServer(publicPool,{cloud:true,publicCloud:true,ownerPool:owners,hosts:allow});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 allow.push('127.0.0.1:'+server.address().port);
 async function req(path,actor=null,body,crossOrigin=false,status=200){
  const r=await fetch('http://'+allow[0]+path,{method:body===undefined?'GET':'POST',headers:{'x-vercel-forwarded-for':'192.0.2.77',...(actor?{cookie:'eshop_local_session='+actor.token}:{}),...(body===undefined?{}:{'content-type':'application/json',origin:crossOrigin?'https://other.example.invalid':'https://'+allow[0]})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const payload=r.status===204?null:await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(payload));return payload;
 }
 const profile='/api/v1/account/profile',adm='/api/v1/admin',ship='/api/v1/account/orders';
 for(const who of [founder,catalog,orders,buyer,other]){
  const userId=who.user.id;
  assert.equal((await req(profile,who,{userId,displayName:'განახლებული სახელი'})).profile.displayName,'განახლებული სახელი');
  assert.equal((await req(profile+'?userId='+userId,who)).profile.email,who.user.email);
  await req('/api/v1/account/commerce?userId='+userId,who);
  await req(ship+'?userId='+userId,who);
 }
 await req(profile,buyer,{userId:buyer.user.id,displayName:'changed',email:'other@example.invalid'},false,400);
 await req(profile+'?userId='+other.user.id,buyer,undefined,false,409);
 await req(adm+'?userId='+founder.user.id,founder);
 await req(adm,founder,{userId:founder.user.id,entity:'user',action:'assign-role',data:{id:catalog.user.id,role:'customer'}},true,403);
 await req(adm+'?userId='+buyer.user.id,buyer,undefined,false,403);
 assert.deepEqual(Object.keys(await req(adm+'?userId='+catalog.user.id,catalog)).sort(),['brands','categories','media','products','role']);
 assert.deepEqual(Object.keys(await req(adm+'?userId='+orders.user.id,orders)).sort(),['orders','role']);
 await req(adm,catalog,{userId:catalog.user.id,entity:'user',action:'assign-role',data:{id:buyer.user.id,role:'order_manager'}},false,403);
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('qa-root',NULL,'qa-root','QA root','brand-bags.png',0)");
 const brand=await root.query("INSERT INTO shop.brands(name) VALUES('QA fixture') RETURNING id");
 const id='qa-product',data={id,title:'QA product',sku:'qa-sku',price:12.50,stock:5,categoryId:'qa-root',brandId:String(brand.rows[0].id),image:'brand-bags.png'};
 await req(adm,catalog,{userId:catalog.user.id,entity:'product',action:'save',data});
 assert.equal((await root.query('SELECT is_demo FROM shop.product_details WHERE product_id=$1',[id])).rows[0].is_demo,false);
 assert.equal((await req('/data.json')).products[0].id,id);
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('qa-empty',NULL,'qa-empty','QA empty','brand-bags.png',1)");
 const popularity=async cid=>(await req('/data.json')).categories.find(c=>c.id===cid).popularity;
 assert.equal(await popularity('qa-root'),0);
 assert.equal(await popularity('qa-empty'),0);
 const view='/api/v1/catalog/view';
 await req(view,null,{categoryId:'qa-root'},true,403);
 await req(view,null,{categoryId:'qa-root',visitorKey:'invalid'},false,400);
 await req(view,null,undefined,false,405);
 await req(view,null,{categoryId:'qa-root'},false,204);
 await req(view,null,{categoryId:'qa-root'},false,204);
 await req(view,null,{categoryId:'qa-empty'},false,204);
 assert.equal(await popularity('qa-root'),1);
 assert.equal(await popularity('qa-empty'),1);
 await assert.rejects(publicPool.query('SELECT visitor_key FROM shop.catalog_category_view_seen'),{code:'42501'});

 assert.equal((await req('/api/v1/categories')).categories.find(c=>c.category==='qa-root').count,1);
 await root.query('UPDATE shop.product_details SET is_demo=true WHERE product_id=$1',[id]);
 assert.equal((await req('/data.json')).products.length,0);
 await root.query('UPDATE shop.product_details SET is_demo=false WHERE product_id=$1',[id]);
 await root.query("UPDATE shop.categories SET enabled=false WHERE id='qa-root'");
 assert.equal((await req('/data.json')).products.length,0);
 await root.query("UPDATE shop.categories SET enabled=true WHERE id='qa-root'");
 // Use an isolated transparent PNG through the real media route and exercise banner boundaries.
 const bannerRoute=adm+'/banners',publicBannerRoute='/api/v1/banners';
 for(const who of [null,buyer,catalog,orders])await req(bannerRoute,who,undefined,false,403);
 assert.deepEqual(await req(publicBannerRoute),{banners:[]});
 const png=new PNG({width:2,height:2});png.data.fill(255);png.data[3]=0;
 const uploaded=await req(adm,founder,{userId:founder.user.id,entity:'media',action:'upload',data:{filename:'Fixture banner alpha.png',base64:PNG.sync.write(png).toString('base64')}});
 const imageHash=uploaded.media.find(x=>x.filename==='Fixture banner alpha.png').hash;
 const banner={imageHash,eyebrow:'Fixture',discount:'Fixture banner',subline:'',cta:'Open',badge:'',theme:'hero-bags',actionType:'product',actionTarget:id,enabled:true};
 const saveBanner=async (b,isCross=false,status=200)=>await req(bannerRoute,founder,{userId:founder.user.id,action:'save',banner:b},isCross,status);
 await saveBanner(banner,true,403);
 await saveBanner({...banner,actionType:'external',actionTarget:'javascript:alert(1)'},false,400);
 await saveBanner({...banner,actionTarget:'missing-product'},false,400);
 await saveBanner({...banner,discount:'Hidden',enabled:false});
 await saveBanner({...banner,discount:'Future',startsAt:'2099-01-01T00:00:00.000Z'});
 await saveBanner({...banner,discount:'Expired',endsAt:'2000-01-01T00:00:00.000Z'});
 await saveBanner(banner);
 assert.deepEqual((await req(publicBannerRoute)).banners.map(b=>b.discount),['Fixture banner']);
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"draft\"') WHERE id=$1",[id]);
 assert.deepEqual(await req(publicBannerRoute),{banners:[]});
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"active\"') WHERE id=$1",[id]);
 await req(adm,founder,{userId:founder.user.id,entity:'media',action:'archive',data:{hash:imageHash,archived:true}},false,409);
 const bannerId=(await req(publicBannerRoute)).banners[0].id;
 await req(bannerRoute,founder,{userId:founder.user.id,action:'delete',id:bannerId});
 assert.deepEqual(await req(publicBannerRoute),{banners:[]});

 const buyerId=buyer.user.id,catalogId=catalog.user.id,staffId=orders.user.id,ownerId=founder.user.id;
 const form='/api/v1/account/store-application',market='/api/v1/marketplace/stores';
 const storeCount=adm+'/store-applications/count';
 assert.deepEqual(await req(storeCount,founder),{pending:0});
 for(const who of [null,buyer,catalog,orders])await req(storeCount,who,undefined,false,403);
 await req(storeCount,founder,{},false,405);
 await req(form+'?userId='+buyerId,null,undefined,false,401);
 assert.equal((await req(form+'?userId='+buyerId,buyer)).store,null);
 await req(form+'?userId='+buyerId,other,undefined,false,409);
 await req(form,buyer,{userId:buyerId,name:'Attempt',status:'approved'},false,400);
 const details={userId:buyerId,name:'QA Store',description:'Isolated test application'};
 const fresh=(await req(form,buyer,details,false,201)).store;
 assert.equal(fresh.status,'pending');
 assert.deepEqual(await req(storeCount,founder),{pending:1});
 assert.equal((await req(form,buyer,details)).store.id,fresh.id);
 await req(form,buyer,{...details,name:'Different'},false,409);
 assert.equal((await req(form+'?userId='+other.user.id,other)).store,null);
 assert.equal((await req(market)).stores.length,0);
 await req(adm,founder,{userId:ownerId,entity:'seller',action:'review',data:{id:fresh.id,status:'approved',commissionBps:1000}});
 assert.equal((await req(market)).stores[0].id,fresh.id);
 assert.equal((await req(form+'?userId='+buyerId,buyer)).store.status,'approved');
 assert.deepEqual(await req(storeCount,founder),{pending:0});
 const mine=(await req(form,founder,{userId:ownerId,name:'Founder store',description:''},false,201)).store;
 assert.equal(mine.status,'pending');
 assert.deepEqual(await req(storeCount,founder),{pending:1});

 await req('/api/v1/account/addresses',buyer,{userId:buyerId,action:'save',recipient:'Test only',street:'Sample 52',city:'Tbilisi',postal_code:'0100',country:'GE'});
 const address=(await req('/api/v1/account/addresses?userId='+buyerId,buyer)).addresses[0].id;
 await req('/api/v1/account/notifications?userId='+buyerId,buyer);
 await req(ship,buyer,{userId:buyerId,lines:[{key:id,quantity:1}],shipping:'express'},false,403);
 await req('/api/v1/account/finance',buyer,undefined,false,403);
 // Only isolated PostgreSQL services below: never external payment or carrier.
 const localOrder=localOrders(root),finance=localFinance(root);
 await req('/api/v1/account/commerce',buyer,{userId:buyerId,action:'add',key:id,quantity:1});
 assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.user_cart')).rows[0].n,0);
 const request={lines:[{key:id,quantity:1}],shipping:'express',addressId:address};
 const quote=await localOrder.quote(buyerId,request);
 assert.equal(quote.total,2250);
 const submit={...request,expectedTotal:quote.total,requestId:randomUUID()};
 const placed=await localOrder.place(buyerId,submit), orderId=placed.id;
 assert.equal((await localOrder.place(buyerId,submit)).id,orderId);
 assert.equal((await req(ship+'?userId='+buyerId,buyer)).orders[0].lines[0].title,data.title);
 assert.equal((await req(ship+'?userId='+other.user.id,other)).orders.length,0);
 assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.local_orders')).rows[0].n,0);
 await finance.change(buyerId,{action:'pay',orderId,outcome:'success',requestId:randomUUID()});
 assert.equal(await popularity('qa-root'),1); // Simulated checkout/payment is not a genuine purchase.
 await root.query("UPDATE shop.local_orders SET catalog_verified_paid_at=now() WHERE id=$1",[orderId]); // Simulate a future verified provider inside this disposable DB only.
 assert.equal(await popularity('qa-root'),6);
 await root.query("UPDATE shop.local_orders SET catalog_verified_paid_at=NULL WHERE id=$1",[orderId]);
 assert.equal(await popularity('qa-root'),1);

 await req(adm,orders,{userId:staffId,entity:'order',action:'status',data:{id:orderId,status:'cancelled'}},false,403);
 for(const status of ['prepared','shipped','delivered'])await req(adm,orders,{userId:staffId,entity:'order',action:'status',data:{id:orderId,status}});
 assert.equal((await req(adm+'?userId='+staffId,orders)).orders[0].email,'');
 await finance.change(buyerId,{action:'refund_request',orderId,reason:'Disposable test return'});
 const report=await finance.admin(ownerId);
 await finance.review(ownerId,{action:'review',requestId:report.refunds[0].id,status:'approved'});
 assert.equal((await finance.account(buyerId)).orders[0].payment_status,'refunded');
 assert.equal((await root.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0].on_hand,4);
 // Hosted purchase inquiry has private participants, not an actual checkout.
 const chats='/api/v1/account/purchase-chats', openChat={action:'open',productId:id,options:[],quantity:2};
 await req(chats,null,undefined,false,401);
 await req(chats,buyer,openChat,true,403);
 await req(chats,buyer,openChat,false,409); // Shop-owned product has no seller participant.
 await root.query('UPDATE shop.product_details SET seller_id=$2 WHERE product_id=$1',[id,fresh.id]);
 // The store belonging to buyer is approved; this role overlap must yield two participants, not two copies of the actor.
 const inquiry=(await req(chats,buyer,openChat)).thread;
 assert.deepEqual(inquiry.participants.map(p=>p.roles),[['buyer','seller'],['founder']]);
 assert.equal(inquiry.product.price,12.5);
 assert.equal(inquiry.product.quantity,2);
 assert.equal(inquiry.product.sku,'qa-sku');
 assert.equal(inquiry.canReply,true);
 assert.equal((await req(chats,buyer,openChat)).thread.id,inquiry.id);
 await req(chats,buyer,{...openChat,quantity:8},false,409);
 await req(chats+'?id='+inquiry.id,other,undefined,false,404);
 await req(chats,other,{action:'message',id:inquiry.id,text:'Denied outsider'},false,404);
 assert.deepEqual((await req(chats,other)).threads,[]);
 assert.equal((await req(chats+'?id='+inquiry.id,founder)).thread.id,inquiry.id);
 await req(chats,buyer,{action:'message',id:inquiry.id,text:'Fixture inquiry'});
 await req(chats,founder,{action:'message',id:inquiry.id,text:'Fixture reply'});
 assert.equal((await req(chats,buyer)).threads[0].latestMessage.text,'Fixture reply');
 assert.deepEqual((await req(chats+'?id='+inquiry.id,buyer)).messages.map(m=>[m.role,m.mine]),[['buyer',true],['founder',false]]);
 assert.equal((await root.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0].on_hand,4);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_orders')).rows[0].n,1);
 assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.purchase_chat_threads')).rows[0].n,0);

 await req(adm,founder,{userId:ownerId,entity:'user',action:'assign-role',data:{id:catalogId,role:'customer'}});
 await req(adm+'?userId='+catalogId,catalog,undefined,false,403);
 await req(adm+'/unlock',founder,{},false,403);
 console.log('PASS: real PostgreSQL public role checks, profile isolation, catalog/demo filtering, session-only founder access and scoped role changes, and isolated quote → order → test payment → delivery → refund.');
} finally {
 if(server)await new Promise(r=>server.close(r));
 await Promise.all([root.end(),publicPool.end(),owners.end()]);
}
