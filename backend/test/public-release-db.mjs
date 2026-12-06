import {assertStripeCheckoutDb} from './stripe-checkout-db.mjs';
import {assertLocalPhysicalInventory} from './local-physical-inventory-release.mjs';
import {assertLocalCheckoutReviews} from './local-checkout-review-release.mjs';
import {assertLocalCheckoutCourier} from './local-checkout-courier-release.mjs';
import {assertNewSellerTestCheckout} from './new-seller-test-checkout-release.mjs';
import {assertDemoMarketplaceCheckout} from './demo-marketplace-checkout-release.mjs';
import {assertDemoCommerce} from './demo-commerce-release.mjs';
import {applyCatalogDiscoveryMigrations,assertWishlistCollections,assertCatalogPickup} from './catalog-discovery-db.mjs';
import {assertFounderCatalogSafety} from './founder-catalog-safety-regression.mjs';
import {assertMarketplaceGrowth} from './marketplace-growth-regression.mjs';
import {assertSellerListingTools} from './seller-listing-tools-regression.mjs';
import {assertSellerRevisions} from './seller-live-revision-regression.mjs';
import {assertFounderCatalogOps} from './founder-catalog-ops-regression.mjs';
import {assertPrivateMediaObjects} from './private-media-objects-release.mjs';
import {assertFounderGrowthInsights} from './founder-growth-insights-regression.mjs';
import {assertStorefrontCommunity} from './storefront-community-regression.mjs';
import {assertFounderPromotions} from './founder-promotions-regression.mjs';
import assert from 'node:assert/strict';
import pg from 'pg';
import {PNG} from 'pngjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createLocalServer} from '../src/local-server.mjs';
import {assertSellerImport} from './seller-import-db.mjs';
import {assertChatRetention} from './chat-retention-regression.mjs';
import {assertShippingLifecycle} from './purchase-shipping-lifecycle-regression.mjs';
import {assertPurchasePickup} from './purchase-pickup-regression.mjs';
import {assertOrderNotifications} from './order-notifications-regression.mjs';
import {assertGroupedPurchase} from './group-purchase-regression.mjs';
import {assertOfferCoupons} from './purchase-offer-coupons-regression.mjs';
import {assertPurchaseStoreCredit} from './purchase-store-credit-regression.mjs';
import {assertProductGuides} from './product-guides-release.mjs';
import {assertAdminCatalogActions} from './admin-catalog-regression.mjs';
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
let server,strictServer;
try{
 for(const name of ['001_runtime_role','003_public_auth_rate_limits','004_public_runtime_role','005_public_login_trigger','006_public_founder','007_owner_password_management','008_public_account_pages','009_public_profile','010_public_actor_scope','011_public_store_applications','012_catalog_popularity','013_private_purchase_chats','014_public_banners','015_seller_catalog_media','016_account_helpdesk','017_purchase_chat_read_and_close','018_optional_product_brand','019_taxonomy_requests','020_seller_offers','021_founder_taxonomy_inbox','022_managed_home_guides','023_category_brands','024_taxonomy_management','025_brand_category_inheritance','026_brand_photos','027_purchase_chat_milestones','028_purchase_chat_commerce','029_storefront_engagement','032_store_city_delivery_quotes','033_storefront_signals','034_seller_editor_drafts','035_public_seller_trust','037_founder_operations','038_search_insights','039_purchase_chat_reorders','044_storefront_delivery_cities']){
  await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 }
 await root.query(`ALTER ROLE eshop_public_app LOGIN PASSWORD '${testRolePassword}'; ALTER ROLE eshop_owner_runtime LOGIN PASSWORD '${testRolePassword}';`);
 await root.query(await readFile(new URL('../cloud/041_catalog_read_indexes.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/042_purchase_chat_group_items.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/045_order_notifications.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/046_purchase_chat_tracking.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/047_founder_application_queue.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/048_variant_restock.sql',import.meta.url),'utf8'));
 for(const name of ['049_founder_search_periods', '051_product_guides', '053_purchase_terms_partial_returns', '054_purchase_order_complaints', '055_pickup_slots', '057_seller_publication_schedule', '059_founder_catalog_media_audit', '061_seller_order_pause', '064_storefront_community', '065_measured_store_dispatch', '066_founder_purchase_funnel', '067_founder_change_journal', '068_seller_live_revisions', '070_founder_campaign_calendar', '071_founder_public_collections', '077_purchase_shipping_lifecycle', '083_purchase_aftercare', '084_purchase_complaint_queue']) await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 await applyCatalogDiscoveryMigrations(root);

 for(const name of ['088_seller_stock_operations','089_seller_order_operations','090_seller_order_packing']) await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 for(const name of ['094_public_seo_history','095_founder_diagnostics','096_product_publication_review','097_founder_selective_rollback']) await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
 await root.query(await readFile(new URL('../cloud/100_marketplace_growth.sql',import.meta.url),'utf8'));
 for(const name of ['101_business_logistics','102_business_b2b','103_business_rewards','105_business_reporting','106_purchase_offer_coupons','107_business_warehouse_allocation','108_store_rewards','109_demo_payment','110_store_reward_checkout','111_public_stock_levels','112_review_votes','113_review_complaints','114_verified_review_catalog','115_demo_commerce','116_demo_commerce_disputes','117_demo_line_returns','118_demo_order_notices','119_demo_product_reviews','120_demo_seller_settlement','121_demo_marketplace_checkout','122_local_checkout_inventory','123_local_checkout_verified_reviews','124_founder_stock_verification','125_local_checkout_delivery','126_local_checkout_maintenance','127_stripe_checkout_orders','128_stripe_refunds_disputes','129_stripe_reconcile','130_stripe_order_finance','131_stripe_store_rewards','132_stripe_order_documents','133_stripe_order_delivery','134_stripe_paid_order_alerts','136_stripe_checkout_contact_retention','137_stripe_pickup_agreement','138_stripe_order_aftercare_evidence','139_seller_catalog_readiness','140_storefront_rehearsal','141_founder_commerce_health','142_storefront_rehearsal_handoff','143_provider_verified_seller_trust'])await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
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
 // This server covers historical clients; production's default is enforced by strictServer below.
 server=createLocalServer(publicPool,{cloud:true,publicCloud:true,ownerPool:owners,hosts:allow,requireOrderTerms:false,allowLegacyOrderCreation:true});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 allow.push('127.0.0.1:'+server.address().port);
 const strictHosts=[];
 strictServer=createLocalServer(publicPool,{cloud:true,publicCloud:true,ownerPool:owners,hosts:strictHosts,allowLegacyOrderCreation:true});
 await new Promise(resolve=>strictServer.listen(0,'127.0.0.1',resolve));
 strictHosts.push('127.0.0.1:'+strictServer.address().port);
 const strictReq=(path,actor=null,body,crossOrigin=false,status=200)=>req(path,actor,body,crossOrigin,status,strictHosts[0]);
 async function req(path,actor=null,body,crossOrigin=false,status=200,host=allow[0]){
  const r=await fetch('http://'+host+path,{method:body===undefined?'GET':'POST',headers:{'x-vercel-forwarded-for':'192.0.2.77',...(actor?{cookie:'eshop_local_session='+actor.token}:{}),...(body===undefined?{}:{'content-type':'application/json',origin:crossOrigin?'https://other.example.invalid':'https://'+host})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const payload=r.status===204?null:await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(payload));return payload;
 }
 // Hosted business routes use the session, protect founder-only views, and reject cross-origin mutations.
 for(const path of ['/api/v1/admin/business-logistics','/api/v1/admin/business-reporting','/api/v1/account/business-b2b','/api/v1/account/business-rewards','/api/v1/account/business-finance']){
  await strictReq(path,null,undefined,false,401);
 }
 for(const path of ['/api/v1/admin/business-logistics','/api/v1/admin/business-reporting','/api/v1/account/business-rewards?view=admin','/api/v1/account/business-finance?view=founder']){
  await strictReq(path,buyer,undefined,false,403);
  await strictReq(path,founder);
 }
 for(const path of ['/api/v1/account/business-b2b','/api/v1/account/business-rewards','/api/v1/account/business-finance?view=buyer'])await strictReq(path,buyer);
 for(const path of ['/api/v1/account/business-b2b','/api/v1/account/business-rewards','/api/v1/admin/business-logistics']){
  assert.equal((await strictReq(path,buyer,{action:'invalid'},true,403)).error,'same_origin_required');
 }
 // Simulated GEL payments use a separate per-account ledger and leave purchases untouched.
 const demoPay='/api/v1/account/demo-payment',newStoreRewards='/api/v1/account/store-rewards';
 for(const route of [demoPay,newStoreRewards])await strictReq(route,null,undefined,false,401);
 const scenarioId=randomUUID(),demoBody={action:'create',id:scenarioId,amountMinor:2500,outcome:'approve'};
 const beforeBusinessFixture=(await root.query("SELECT (SELECT count(*)::int FROM shop.purchase_chat_threads) AS orders,(SELECT count(*)::int FROM shop.store_reward_ledger) AS credits")).rows[0];
 await strictReq(demoPay,buyer,{...demoBody,cardNumber:'fake'},false,400);
 await strictReq(demoPay,buyer,demoBody,true,403);
 assert.equal((await strictReq(demoPay,buyer,demoBody)).state,'pending');
 await strictReq(demoPay,other,{action:'pay',id:scenarioId},false,404);
 await strictReq(demoPay,buyer,{action:'refund',id:scenarioId},false,409);
 assert.equal((await strictReq(demoPay,buyer,{action:'pay',id:scenarioId})).state,'paid');
 assert.equal((await strictReq(demoPay,buyer,{action:'refund',id:scenarioId})).state,'refunded');
 assert.equal((await strictReq(demoPay,buyer,{action:'refund',id:scenarioId})).state,'refunded');
 assert.equal((await strictReq(demoPay,other)).scenarios.length,0);
 assert.deepEqual((await strictReq(demoPay,buyer)).scenarios[0].events.map(x=>x.kind),['created','paid','refunded']);
 assert.deepEqual((await root.query("SELECT (SELECT count(*)::int FROM shop.purchase_chat_threads) AS orders,(SELECT count(*)::int FROM shop.store_reward_ledger) AS credits")).rows[0],beforeBusinessFixture);
 assert.ok(Array.isArray((await strictReq(newStoreRewards,buyer)).stores));
 // The public deployment gate exercises the real login HTTP path, including the cookie consumed by /me.
 const httpAuth='http://'+allow[0]+'/api/v1/auth/';
 const releaseLogin=await fetch(httpAuth+'login',{method:'POST',
  headers:{origin:'https://'+allow[0],'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.207'},
  body:JSON.stringify({email:other.user.email,password})});
 assert.equal(releaseLogin.status,200);
 assert.equal((await releaseLogin.json()).user.id,other.user.id);
 const releaseSession=releaseLogin.headers.get('set-cookie');
 assert.match(releaseSession,/^eshop_local_session=[^;]+; HttpOnly; SameSite=Strict; Path=\/; Max-Age=86400; Secure$/);
 const releaseMe=await fetch(httpAuth+'me',{headers:{cookie:releaseSession.split(';')[0]}});
 assert.equal(releaseMe.status,200);
 assert.equal((await releaseMe.json()).user.id,other.user.id);
 const releaseLogout=await fetch(httpAuth+'logout',{method:'POST',headers:{origin:'https://'+allow[0],cookie:releaseSession.split(';')[0],'content-type':'application/json'},body:'{}'});
 assert.equal(releaseLogout.status,200);
 assert.equal((await fetch(httpAuth+'me',{headers:{cookie:releaseSession.split(';')[0]}})).status,401);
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
 // Account helpdesk is separate from buyer/seller purchase chats.
 const support='/api/v1/account/support',desk='/api/v1/admin/support';
 await req(support,null,undefined,false,401);
 for(const who of [buyer,catalog,orders,other])await req(desk,who,undefined,false,403);
 await req(support,buyer,{userId:buyer.user.id,action:'create',subject:'Fixture',message:'Question'},true,403);
 const createdSupport=(await req(support,buyer,{userId:buyer.user.id,action:'create',subject:'Fixture support issue',message:'Isolated message'},false,201));
 const supportId=createdSupport.ticket.id;
 assert.equal(createdSupport.messages[0].author,'customer');
 assert.equal((await req(support,other)).tickets.length,0);
 await req(support+'?id='+supportId,other,undefined,false,404);
 await req(support,other,{userId:other.user.id,action:'reply',id:supportId,message:'Other'},false,404);
 assert.equal((await req(desk,founder)).unread,1);
 const replySupport=await req(desk,founder,{userId:founder.user.id,action:'reply',id:supportId,message:'Fixture founder answer'});
 assert.equal(replySupport.messages.at(-1).author,'founder');
 assert.equal((await req(support,buyer)).unread,1);
 await req(support,buyer,{userId:buyer.user.id,action:'read',id:supportId,through:replySupport.messages.at(-1).id});
 assert.equal((await req(support,buyer)).unread,0);
 await req(support,buyer,{userId:buyer.user.id,action:'archive',id:supportId,archived:true},false,409);
 await req(desk,founder,{userId:founder.user.id,action:'close',id:supportId});
 await req(support,buyer,{userId:buyer.user.id,action:'reply',id:supportId,message:'Already closed'},false,409);
 await req(support,buyer,{userId:buyer.user.id,action:'archive',id:supportId,archived:true});
 assert.equal((await req(support,buyer)).tickets.length,0);
 assert.equal((await req(support+'?archive=1',buyer)).tickets[0].id,supportId);
 assert.equal((await req(desk,founder)).tickets[0].id,supportId);

 await req(adm+'?userId='+founder.user.id,founder);
 await req(adm,founder,{userId:founder.user.id,entity:'user',action:'assign-role',data:{id:catalog.user.id,role:'customer'}},true,403);
 await req(adm+'?userId='+buyer.user.id,buyer,undefined,false,403);
 assert.deepEqual(Object.keys(await req(adm+'?userId='+catalog.user.id,catalog)).sort(),['brands','categories','media','products','role']);
 assert.deepEqual(Object.keys(await req(adm+'?userId='+orders.user.id,orders)).sort(),['orders','role']);
 await req(adm,catalog,{userId:catalog.user.id,entity:'user',action:'assign-role',data:{id:buyer.user.id,role:'order_manager'}},false,403);
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('qa-root',NULL,'qa-root','QA root','brand-bags.png',0)");
 const brand=await root.query("INSERT INTO shop.brands(name) VALUES('QA fixture') RETURNING id");
 const id='qa-product',data={id,title:'QA product',sku:'qa-sku',price:12.50,stock:5,categoryId:'qa-root',brandId:String(brand.rows[0].id),image:'brand-bags.png'};
 await req(adm,catalog,{userId:catalog.user.id,entity:'product',action:'save',data},false,409);
 await root.query("INSERT INTO shop.category_brands(category_id,brand_id) VALUES('qa-root',$1)",[data.brandId]);
 await req(adm,catalog,{userId:catalog.user.id,entity:'product',action:'save',data});
 await root.query("DELETE FROM shop.category_brands WHERE category_id='qa-root' AND brand_id=$1",[data.brandId]); // Legacy fixture stays editable.
 assert.equal((await root.query('SELECT is_demo FROM shop.product_details WHERE product_id=$1',[id])).rows[0].is_demo,false);
 assert.equal((await req('/data.json')).products[0].id,id);
 await assertWishlistCollections({req,root,publicPool,buyer,other,product:id,category:'qa-root'});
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
 const homeGuides=(await req(bannerRoute,founder)).banners;
 assert.equal(homeGuides.length,2);
 assert.deepEqual((await req(publicBannerRoute)).banners.map(b=>b.id),homeGuides.map(b=>b.id));
 assert.equal(homeGuides[1].actionType,'store-application');
 for(const b of homeGuides){
  await req(bannerRoute,founder,{userId:founder.user.id,action:'save',banner:{...b,enabled:false}});
 }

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
 const hist=adm+'/change-history',today=adm+'/today';
 for(const who of [null,buyer,catalog,orders]){await req(hist,who,undefined,false,403);await req(today,who,undefined,false,403);}
 await saveBanner({...banner,id:bannerId,discount:'Changed safe text',enabled:false});
 const h=(await req(hist,founder)).entries.find(e=>e.target===bannerId&&e.operation==='update');
 assert.equal(h.actorId,founder.user.id);assert.equal(h.before.title,'Fixture banner');assert.equal(h.after.title,'Changed safe text');assert.equal(h.canRollback,true);
 const restore={action:'rollback_banner_text',historyId:h.id,bannerVersion:h.bannerVersion};await req(hist,founder,restore,true,403);
 await req(hist,founder,restore);const restored=(await req(bannerRoute,founder)).banners.find(b=>b.id===bannerId);
 assert.equal(restored.discount,'Fixture banner');assert.equal(restored.enabled,false);assert.equal(restored.actionTarget,id);
 await req(hist,founder,restore,false,409);assert.ok((await req(hist,founder)).entries.some(e=>e.operation==='rollback'&&e.target===bannerId));

 await req(bannerRoute,founder,{userId:founder.user.id,action:'delete',id:bannerId});
 assert.deepEqual(await req(publicBannerRoute),{banners:[]});

 const buyerId=buyer.user.id,catalogId=catalog.user.id,staffId=orders.user.id,ownerId=founder.user.id;
 const form='/api/v1/account/store-application',market='/api/v1/marketplace/stores';
 const sellerStatus='/api/v1/seller/status';
 await req(sellerStatus,null,undefined,false,401);
 await req(sellerStatus,buyer,{},false,405);
 assert.equal((await req(sellerStatus,buyer)).store,null);
 await req(sellerStatus+'?userId='+ownerId,buyer,undefined,false,409);
 const storeCount=adm+'/store-applications/count';
 const storeInbox=adm+'/store-applications';
 for(const who of [null,buyer,catalog,orders])await req(storeInbox,who,undefined,false,403);
 assert.deepEqual((await req(storeInbox,founder)).applications,[]);
 await req(storeInbox+'?status=missing',founder,undefined,false,400);
 await req(storeInbox+'?limit=101',founder,undefined,false,400);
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
 assert.equal((await req(sellerStatus,buyer)).store.status,'pending');
 const pendingQueue=await req(storeInbox+'?status=pending&limit=1',founder);
 assert.equal(pendingQueue.total,1);
 assert.equal(pendingQueue.counts.pending,1);
 assert.equal(pendingQueue.applications[0].id,fresh.id);
 assert.equal(pendingQueue.applications[0].email,buyer.user.email);
 assert.equal(pendingQueue.applications[0].email_verification,'not_configured');
 assert.ok(pendingQueue.applications[0].applicant_created_at);
 assert.deepEqual((await req(storeInbox+'?status=approved',founder)).applications,[]);
 assert.deepEqual((await req(storeInbox+'?status=pending&offset=1',founder)).applications,[]);
 assert.deepEqual(await req(storeCount,founder),{pending:1});
 assert.equal((await req(form,buyer,details)).store.id,fresh.id);
 await req(form,buyer,{...details,name:'Different'},false,409);
 assert.equal((await req(form+'?userId='+other.user.id,other)).store,null);
 assert.equal((await req(market)).stores.length,0);
 const review={userId:ownerId,id:fresh.id,status:'approved'};
 await req(storeInbox,founder,review,true,403);
 await req(storeInbox,founder,{...review,userId:buyerId},false,409);
 await req(storeInbox,buyer,{...review,userId:buyerId},false,403);
 const reviewed=await req(storeInbox,founder,review);
 assert.equal(reviewed.application.status,'approved');
 assert.equal(reviewed.application.commission_bps,1000);
 assert.equal(reviewed.counts.pending,0);
 assert.equal((await req(storeInbox,founder,review)).application.status,'approved');
 assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.admin_audit WHERE action='seller.review' AND target=$1",[fresh.id])).rows[0].n,1);
 assert.equal((await req(storeInbox+'?status=approved',founder)).applications[0].id,fresh.id);
 assert.equal((await req(market)).stores[0].id,fresh.id);
 assert.equal((await req(form+'?userId='+buyerId,buyer)).store.status,'approved');
 assert.equal((await req(sellerStatus,buyer)).store.status,'approved');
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
 // Clear-cart leaves another buyer's basket and both wishlists untouched.
 const commercePath='/api/v1/account/commerce',otherId=other.user.id;
 await req(commercePath,buyer,{userId:buyerId,action:'add',key:id,quantity:1});
 await req(commercePath,other,{userId:otherId,action:'add',key:id,quantity:1});
 await req(commercePath,buyer,{userId:buyerId,action:'inc',key:id});
 const removed=await req(commercePath,buyer,{userId:buyerId,action:'remove',key:id});
 assert.equal(removed.removedQuantity,2);assert.deepEqual(removed.cart,{});
 const restoreCart={userId:buyerId,action:'restore-cart-line',key:id,quantity:2};
 await req(commercePath,other,restoreCart,false,409);
 assert.deepEqual((await req(commercePath,buyer,restoreCart)).cart,{[id]:2});
 const duplicateRestore=await req(commercePath,buyer,restoreCart,false,409);
 assert.equal(duplicateRestore.error,'cart_line_exists');
 assert.deepEqual((await req(commercePath,buyer)).cart,{[id]:2});
 const priorWishes=(await req(commercePath,buyer)).wishes;
 if(!priorWishes.includes(id))await req(commercePath,buyer,{userId:buyerId,action:'wish',key:id});
 await req(commercePath,buyer,{userId:otherId,action:'clear-cart'},false,409);
 await req(commercePath,buyer,{userId:buyerId,action:'clear-cart'},true,403);
 await req(commercePath,null,{userId:buyerId,action:'clear-cart'},false,401);
 const cleared=await req(commercePath,buyer,{userId:buyerId,action:'clear-cart'});
 assert.deepEqual(cleared.cart,{});assert.ok(cleared.wishes.includes(id));
 assert.deepEqual((await req(commercePath,buyer,{userId:buyerId,action:'clear-cart'})).cart,{});
 assert.deepEqual((await req(commercePath,other)).cart,{[id]:1});
 if(!priorWishes.includes(id))await req(commercePath,buyer,{userId:buyerId,action:'wish',key:id});
 await req(commercePath,other,{userId:otherId,action:'remove',key:id});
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
 await assertCatalogPickup({req,root,publicPool,product:id,store:fresh.id});
 await root.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('image',$2::text,'images',ARRAY[$2::text]) WHERE id=$1",[id,'media/'+imageHash+'.png']);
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
 const pausePath='/api/v1/seller/order-pause',availability='/api/v1/marketplace/order-availability?store='+fresh.id;
 assert.deepEqual(await req(availability),{acceptsOrders:true});
 await req(pausePath,null,undefined,false,401);
 await req(pausePath,other,{paused:true},false,403);
 await req(pausePath,buyer,{paused:true},true,403);
 assert.equal((await req(pausePath,buyer,{paused:true})).paused,true);
 assert.equal((await req(pausePath,buyer,{paused:true})).paused,true);
 assert.deepEqual(await req(availability),{acceptsOrders:false});
 assert.ok((await req('/api/v1/marketplace/stores')).stores.some(s=>s.id===fresh.id));
 const pauseEmail='pause-buyer@example.invalid';
 await ordinary.register({email:pauseEmail,name:'Pause buyer fixture',password});
 const pauseBuyer=await publicAuth.login({email:pauseEmail,password});
 assert.deepEqual(await req(chats,pauseBuyer,{...openChat,quantity:1},false,409),{error:'seller_orders_paused'});
 await req('/api/v1/account/commerce',buyer,{userId:buyerId,action:'add',key:id,quantity:1});
 const pausedQuote=await localOrder.quote(buyerId,request);
 const pausedStock=(await root.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0].reserved;
 await assert.rejects(localOrder.place(buyerId,{...request,expectedTotal:pausedQuote.total,requestId:randomUUID()}),{message:'seller_orders_paused',code:'P0001'});
 assert.equal((await root.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0].reserved,pausedStock);
 await req('/api/v1/account/commerce',buyer,{userId:buyerId,action:'remove',key:id});

 assert.equal((await req(chats+'?id='+inquiry.id,founder)).thread.canReply,true);
 assert.equal((await req(pausePath,buyer,{paused:false})).paused,false);
 assert.deepEqual(await req(availability),{acceptsOrders:true});
 await assert.rejects(publicPool.query('SELECT * FROM shop.seller_order_pauses'),{code:'42501'});

 const chatPhoto=async(who,hash=imageHash)=>fetch('http://'+allow[0]+chats+'/media?id='+inquiry.id+'&hash='+hash,{headers:who?{cookie:'eshop_local_session='+who.token}:{}});
 assert.equal((await chatPhoto(null)).status,401);
 assert.equal((await chatPhoto(other)).status,404);
 assert.equal((await chatPhoto(buyer,'f'.repeat(64))).status,404);
 const authorizedPhoto=await chatPhoto(founder);assert.equal(authorizedPhoto.status,200);
 assert.equal(authorizedPhoto.headers.get('content-type'),'image/png');
 assert.equal(authorizedPhoto.headers.get('cache-control'),'private, no-store');
 assert.ok((await authorizedPhoto.arrayBuffer()).byteLength>0);

 await req(chats,buyer,{action:'message',id:inquiry.id,text:'Fixture inquiry'});
 await req(chats,founder,{action:'message',id:inquiry.id,text:'Fixture reply'});
 assert.equal((await req(chats,buyer)).threads[0].latestMessage.text,'Fixture reply');
 assert.deepEqual((await req(chats+'?id='+inquiry.id,buyer)).messages.map(m=>[m.role,m.mine]),[['buyer',true],['founder',false]]);
 assert.equal((await root.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0].on_hand,4);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_orders')).rows[0].n,1);
 assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.purchase_chat_threads')).rows[0].n,0);
 const buyerPurchaseRoom=await req(chats+'?id='+inquiry.id,buyer);
 const summary=who=>req(chats+'?summary=1',who);
 assert.deepEqual(await summary(other),{unread:0});
 assert.deepEqual(await summary(buyer),{unread:1});
 assert.deepEqual(await summary(founder),{unread:1});
 await req(chats,other,{action:'read',id:inquiry.id,through:buyerPurchaseRoom.messages.at(-1).id},false,404);
 await req(chats,buyer,{action:'read',id:inquiry.id,through:'999999999'},false,400);
 await req(chats,buyer,{action:'read',id:inquiry.id,through:buyerPurchaseRoom.messages.at(-1).id},true,403);
 assert.deepEqual(await req(chats,buyer,{action:'read',id:inquiry.id,through:buyerPurchaseRoom.messages.at(-1).id}),{unread:0});
 assert.deepEqual(await summary(founder),{unread:1});
 assert.equal((await req(chats,buyer)).threads[0].unread,false);
 await req(chats,buyer,{action:'close',id:inquiry.id},false,404);
 assert.equal((await req(chats,founder,{action:'close',id:inquiry.id})).thread.canReply,false);
 await req(chats,buyer,{action:'message',id:inquiry.id,text:'Cannot reply after closure'},false,409);
 assert.equal((await req(chats+'?id='+inquiry.id,buyer)).messages.length,2);
 assert.deepEqual(await summary(founder),{unread:0});



 // Progress is persisted by the authorized actor and written atomically to the same chat.
 const quotePath=(city)=>'/api/v1/marketplace/delivery-quote?'+new URLSearchParams({productId:id,country:'GE',city});
 const citiesPath='/api/v1/marketplace/delivery-cities?productId=';
 const ratesPath='/api/v1/seller/delivery-rates?storeId='+fresh.id;
 assert.deepEqual(await req(citiesPath+'nonexistent-fixture'),{cities:[]});
 assert.deepEqual(await req(citiesPath+id),{cities:[]});
 await req(citiesPath+id+'&productId=nonexistent-fixture',null,undefined,false,400);
 const trustPath='/api/v1/storefront/seller-trust?productId=';
 assert.deepEqual(await req(trustPath+id),{trust:{approved:true,identityVerified:null,completedOrders:null,buyerConfirmedDeliveries:null,averageFirstReplyMinutes:null,windowDays:90}});
 assert.deepEqual(await req(trustPath+'nonexistent-fixture'),{trust:null});
 await req(trustPath+id+'&productId=nonexistent-fixture',null,undefined,false,400);

 assert.deepEqual(await req(quotePath('თბილისი')),{status:'not_configured',options:[]});
 await req(ratesPath,other,undefined,false,403);
 const cityRate={country:'GE',city:'თბილისი',method:'courier',currency:'GBP',feeMinor:325,minDays:2,maxDays:4,enabled:true};
 await req(ratesPath,buyer,cityRate,true,403);
 await req(ratesPath,buyer,cityRate);
 assert.deepEqual(await req(citiesPath+id),{cities:[{country:'GE',city:'თბილისი'}]});
 await req(ratesPath,buyer,{...cityRate,method:'post',city:'თბილისი'});
 await req(ratesPath,buyer,{...cityRate,city:'ბორჯომი',currency:'EUR'});
 assert.deepEqual(await req(citiesPath+id),{cities:[{country:'GE',city:'თბილისი'}]});
 await req(ratesPath,buyer,{...cityRate,method:'post',enabled:false});
 assert.deepEqual(await req(quotePath('თბილისი')),{status:'available',options:[{method:'courier',currency:'GBP',fee:3.25,minDays:2,maxDays:4}]});
 assert.equal((await req(quotePath('გორი'))).status,'unknown');
 await req(ratesPath,founder,{...cityRate,enabled:false});
 assert.deepEqual(await req(citiesPath+id),{cities:[]});
 assert.equal((await req(quotePath('თბილისი'))).status,'unavailable');
 await req(ratesPath,buyer,cityRate);
 const flow=(await req(chats,buyer,{...openChat,quantity:1})).thread;
 const step=(who,status,http=200,id=flow.id,details={})=>req(chats,who,{action:'milestone',id,status,...details},false,http);
 const work='/api/v1/account/purchase-worklists',inv=async()=> (await root.query('SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1',[id])).rows[0];
 await req(work,null,undefined,false,401);
 await req(work+'?userId='+other.user.id,buyer,undefined,false,409);
 assert.equal((await req(work,buyer)).buyer.active[0].id,flow.id);
 assert.equal(flow.milestone,'requested');assert.equal(flow.nextMilestone,null);
 assert.equal((await req(chats+'?id='+flow.id,founder)).thread.nextMilestone,'awaiting_payment');
 await step(other,'awaiting_payment',404);await step(buyer,'awaiting_payment',403);await step(founder,'paid',409);
 await req(chats,founder,{action:'milestone',id:flow.id,status:'awaiting_payment',text:'Caller-provided body'},false,400);
 await step(founder,'awaiting_payment',409,inquiry.id);
 const agreement={city:'თბილისი',country:'GE',method:'courier',conditions:'დარეკეთ მიღებამდე'};
 const accepted=await Promise.all([1,2].map(()=>step(founder,'awaiting_payment',200,flow.id,{quote:{shippingFee:3.25},agreement})));
 assert.deepEqual(accepted[0].thread.agreement,agreement);
 assert.deepEqual((await req(chats+'?id='+flow.id,buyer)).thread.agreement,agreement);
 await req(chats+'?id='+flow.id,other,undefined,false,404);
 await step(founder,'awaiting_payment',409,flow.id,{quote:{shippingFee:3.25},agreement:{...agreement,conditions:'Different terms'}});

 assert.deepEqual(accepted[0].thread.quote,{currency:'GBP',subtotal:12.5,shippingFee:3.25,total:15.75});
 assert.equal(accepted[0].thread.holdState,'active');
 assert.deepEqual(await inv(),{on_hand:4,reserved:1});
 await step(founder,'awaiting_payment',409,flow.id,{quote:{shippingFee:4}});
 await root.query("UPDATE shop.purchase_chat_commerce SET hold_expires_at=now()-interval '1 minute' WHERE thread_id=$1",[flow.id]);
 await step(founder,'paid',409);
 assert.deepEqual(await inv(),{on_hand:4,reserved:0});
 assert.equal((await req(chats+'?id='+flow.id,founder)).thread.canRenewHold,true);
 await req(chats,founder,{action:'renew_hold',id:flow.id});
 assert.deepEqual(await inv(),{on_hand:4,reserved:1});
 await req(chats,founder,{action:'close',id:flow.id},false,409);
 assert.deepEqual((await req(ship,buyer)).chatOrders,[]);
 await step(buyer,'paid',403);await step(founder,'paid');
 await root.query("UPDATE shop.purchase_chat_threads SET milestone_at=now()-interval '73 hours' WHERE id=$1",[flow.id]);
 const stalled=(await req(today,founder)).stalled.find(r=>r.id===flow.id);
 assert.equal(stalled.kind,'chat');assert.equal(stalled.stage,'paid');assert.deepEqual(Object.keys(stalled).sort(),['id','kind','lastProgressAt','stage']);
 await root.query("UPDATE shop.purchase_chat_threads SET milestone_at=now() WHERE id=$1",[flow.id]);

 assert.deepEqual(await inv(),{on_hand:3,reserved:0});
 await req(chats,buyer,{action:'cancel',id:flow.id,reason:'Disposable change of mind'});
 await step(founder,'preparing',409);
 await req(chats,founder,{action:'resolve',id:flow.id,request:'cancel',decision:'rejected'});
 await step(founder,'preparing');await step(founder,'shipped',400);
 const shipment={carrier:'Fixture Courier',tracking:'QA-123'};
 assert.equal((await step(founder,'shipped',200,flow.id,{shipment})).thread.shipment.tracking,shipment.tracking);
 await step(founder,'delivered',403);
 const complete=await step(buyer,'delivered');await step(buyer,'delivered');
 assert.equal(complete.thread.milestone,'delivered');assert.equal(complete.thread.nextMilestone,null);
 assert.deepEqual(complete.messages.filter(m=>m.milestone).map(m=>[m.role,m.mine,m.milestone]),['awaiting_payment','paid','preparing','shipped','delivered'].map(s=>['system',false,s]));
 assert.match(complete.messages.find(m=>m.milestone==='paid').text,/პლატფორმის გარეთ/);
 assert.equal(complete.messages.filter(m=>m.event==='hold_expired'&&m.role==='system').length,1);
 const {orders:oldOrders,chatOrders}=await req(ship,buyer);
 assert.equal(chatOrders.length,1);assert.equal(chatOrders[0].threadId,flow.id);assert.equal(chatOrders[0].items[0].quantity,1);
 assert.ok(Array.isArray(oldOrders));assert.equal((await req(ship,other)).chatOrders.length,0);assert.equal((await req(ship,founder)).chatOrders.length,0);
 assert.deepEqual(Object.keys(chatOrders[0]).sort(),['createdAt','deliveredAt','id','image','items','milestone','quantity','shipment','threadId','title']);
 await req(chats,founder,{action:'close',id:flow.id});
 assert.equal((await req(ship,buyer)).chatOrders.length,1);
 await req(chats,buyer,{action:'return',id:flow.id,reason:'Disposable return request'});
 await req(chats,other,{action:'resolve',id:flow.id,request:'return',decision:'approved'},false,404);
 await req(chats,founder,{action:'resolve',id:flow.id,request:'return',decision:'approved'});
 assert.deepEqual(await inv(),{on_hand:3,reserved:0}); // no automatic refund or restock
 const sellerFlow=(await req(chats,other,{...openChat,quantity:1})).thread;
 assert.equal((await req(chats+'?id='+sellerFlow.id,buyer)).thread.nextMilestone,'awaiting_payment');
 await step(buyer,'awaiting_payment',200,sellerFlow.id);
 assert.ok((await req(work,buyer)).seller.acceptPayment.some(x=>x.id===sellerFlow.id));
 await step(other,'paid',403,sellerFlow.id);await step(buyer,'paid',200,sellerFlow.id);
 assert.deepEqual((await req(ship,other)).chatOrders,[]);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_orders')).rows[0].n,1);
 assert.deepEqual(await inv(),{on_hand:2,reserved:0});
 assert.ok((await req(work,buyer)).seller.send.some(x=>x.id===sellerFlow.id));
 await assert.rejects(publicPool.query("UPDATE shop.purchase_chat_threads SET milestone='delivered' WHERE id=$1",[flow.id]),{code:'42501'});
 await assert.rejects(publicPool.query("INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,milestone) VALUES($1,$2,'Invalid fake','delivered')",[flow.id,buyer.user.id]),{code:'42501'});

 {
 // Engagement: only delivered buyers can review; approval is separate from RLS and media visibility.
 const engagement='/api/v1/storefront/engagement';
 const statusUrl=engagement+'?productId='+encodeURIComponent(id);
 assert.equal((await req(statusUrl)).total,0);
 assert.equal((await req(statusUrl+'&path=v1%2Fstorefront%2Fengagement&productId='+encodeURIComponent(id))).total,0);
 await req(statusUrl+'&productId=another-product',null,undefined,false,400);

 // The earlier synthetic order deliberately used one account on both sides.
 assert.equal((await req(statusUrl,buyer)).canReview,false);
 const recordedSeller=(await root.query('SELECT seller_id FROM shop.purchase_chat_threads WHERE id=$1',[flow.id])).rows[0].seller_id;
 await root.query('UPDATE shop.purchase_chat_threads SET seller_id=$2 WHERE id=$1',[flow.id,founder.user.id]);
 assert.equal((await req(statusUrl,buyer)).canReview,true);
 assert.equal((await req(statusUrl,other)).canReview,false);
 const review={action:'review',productId:id,rating:5,text:'Checked example'};
 await req(engagement,other,review,false,403);
 await req(engagement,buyer,review,true,403);
 const reviewPng=new PNG({width:24,height:24});reviewPng.data.fill(255);
 assert.equal((await req(engagement,buyer,{...review,photo:PNG.sync.write(reviewPng).toString('base64')})).review,'pending');
 assert.equal((await req(statusUrl)).reviews.length,0);
 await req(engagement+'?view=moderation',other,undefined,false,403);
 const moderation=await req(engagement+'?view=moderation',founder);
 const pending=moderation.reviews.find(r=>r.productId===id);
 assert.ok(pending?.hasPhoto);
 const photoPath=engagement+'?view=photo&id='+pending.id;
 const onlyPhotos=engagement+'?view=photo-reviews&productId='+encodeURIComponent(id);
 assert.deepEqual((await req(onlyPhotos)).reviews,[]);
 await req(photoPath,null,undefined,false,404);
 await req(engagement,founder,{action:'moderate',reviewId:pending.id,decision:'approve'});
 const publishedReview=(await req(statusUrl)).reviews[0];
 assert.deepEqual((await req(onlyPhotos)).reviews,[publishedReview]);
 await req(onlyPhotos+'&productId=another',null,undefined,false,400);
 assert.deepEqual(Object.keys(publishedReview).sort(),['createdAt','hasPhoto','id','rating','text']);
 assert.equal(publishedReview.text,review.text);
 const publishedPhoto=await fetch('http://'+allow[0]+photoPath);
 assert.equal(publishedPhoto.status,200);assert.equal(publishedPhoto.headers.get('content-type'),'image/png');
 assert.equal(PNG.sync.read(Buffer.from(await publishedPhoto.arrayBuffer())).width,24);
 await root.query('UPDATE shop.storefront_reviews SET photo=NULL WHERE id=$1',[pending.id]);
 assert.equal((await req(statusUrl)).reviews[0].hasPhoto,false);
 assert.deepEqual((await req(onlyPhotos)).reviews,[]);

 await root.query('UPDATE shop.product_inventory SET on_hand=0 WHERE product_id=$1',[id]);
 await req(engagement,null,{action:'subscribe',productId:id},false,401);
 await req(engagement,other,{action:'subscribe',productId:id});
 const inboxUrl=engagement+'?view=inbox';
 assert.equal((await req(inboxUrl,other)).waiting[0].productId,id);
 await root.query('UPDATE shop.product_inventory SET on_hand=2 WHERE product_id=$1',[id]);
 assert.equal((await req(inboxUrl,other)).unread,1);
 assert.equal((await req(inboxUrl,buyer)).unread,0);
 await req(engagement,other,{action:'read',productId:id});
 assert.equal((await req(inboxUrl,other)).unread,0);
 await req(engagement,other,{action:'unsubscribe',productId:id});
 assert.deepEqual((await req(inboxUrl,other)).notices,[]);
 // Exact-variant stock notice through the same endpoint, with two independently changed sizes.
 await root.query("INSERT INTO shop.option_groups(product_id,group_id,label,position) VALUES($1,'size','ზომა',0)",[id]);
 await root.query("INSERT INTO shop.option_values(product_id,group_id,value,position) VALUES($1,'size','M',0),($1,'size','L',1)",[id]);
 const variant=async size=>(await root.query("INSERT INTO shop.variants(product_id,options,price) VALUES($1,jsonb_build_object('size',$2::text),12.5) RETURNING id::text",[id,size])).rows[0].id;
 const m=await variant('M'),l=await variant('L');
 await root.query("INSERT INTO shop.variant_inventory(variant_id,product_id,on_hand) VALUES($1,$3,0),($2,$3,0)",[m,l,id]);
 const mSubscribe={action:'subscribe',productId:id,variantId:m};
 await req(engagement,other,mSubscribe);
 assert.ok((await req(inboxUrl,other)).waiting.some(x=>x.variantId===m));
 assert.ok(!(await req(inboxUrl,buyer)).waiting.some(x=>x.variantId===m));
 await root.query('UPDATE shop.variant_inventory SET on_hand=1 WHERE variant_id=$1',[l]);
 assert.equal((await req(inboxUrl,other)).unread,0);
 await root.query('UPDATE shop.variant_inventory SET on_hand=1 WHERE variant_id=$1',[m]);
 assert.equal((await req(inboxUrl,other)).unread,1);
 assert.equal((await req(inboxUrl,other)).notices[0].variantId,m);
 await req(engagement,other,{...mSubscribe,action:'read'});
 assert.equal((await req(inboxUrl,other)).unread,0);
 await req(engagement,other,{...mSubscribe,action:'unsubscribe'});
 await root.query('DELETE FROM shop.variants WHERE id=ANY($1::bigint[])',[[m,l]]);
 await root.query("DELETE FROM shop.option_groups WHERE product_id=$1 AND group_id='size'",[id]);
 await root.query('UPDATE shop.purchase_chat_threads SET seller_id=$2 WHERE id=$1',[flow.id,recordedSeller]);
 }
 // Hosted seller writes, media privacy in RLS, and founder moderation (before role cleanup).
 const sellerCatalog='/api/v1/seller/catalog',sellerBase64=PNG.sync.write(png).toString('base64');
 await req(sellerCatalog,null,undefined,false,401);
 await req(sellerCatalog,founder,undefined,false,403); // Founder is not an approved seller.
 await req('/api/v1/seller',buyer,undefined,false,403); // Legacy dashboard remains private.
 const second=(await req(form,other,{userId:other.user.id,name:'Second fixture store',description:''},false,201)).store;
 await req(adm,founder,{userId:ownerId,entity:'seller',action:'review',data:{id:second.id,status:'approved',commissionBps:1000}});
 const taxS='/api/v1/seller/taxonomy-requests',taxA=adm+'/taxonomy-requests';
 await req(taxS,null,undefined,false,401);await req(taxA,catalog,undefined,false,403);
 await req(adm,catalog,{userId:catalogId,entity:'category',action:'save',data:{title:'No owner permission',enabled:true}},false,403);
 await req(adm,catalog,{userId:catalogId,entity:'brand',action:'save',data:{name:'No owner permission',enabled:true}},false,403);
 // Save a device upload with its category in one founder-only transaction.
 const directPhoto=new PNG({width:2,height:2});
 directPhoto.data.set([17,55,26,255,41,20,71,0,85,49,237,255,70,25,61,0]);
 const photoUpload={filename:'Direct category PNG.png',base64:PNG.sync.write(directPhoto).toString('base64')};
 const photoCategory={id:'qa-upload-category',parentId:'qa-root',title:'Direct photo',enabled:true};
 await req(adm,catalog,{userId:catalogId,entity:'category',action:'save',data:{...photoCategory,photoUpload}},false,403);
 await req(adm,founder,{userId:ownerId,entity:'category',action:'save',data:{...photoCategory,parentId:'missing-parent',photoUpload}},false,400);
 assert.equal((await root.query("SELECT 1 FROM shop.local_media WHERE filename='Direct category PNG.png'")).rowCount,0);
 await req(adm,founder,{userId:ownerId,entity:'category',action:'save',data:{...photoCategory,photoUpload:{...photoUpload,base64:'eA=='}}},false,400);
 const savedPhoto=await req(adm,founder,{userId:ownerId,entity:'category',action:'save',data:{...photoCategory,photoUpload}});
 const categoryImage=savedPhoto.categories.find(c=>c.id===photoCategory.id).image;
 assert.match(categoryImage,/^media\/[a-f0-9]{64}\.png$/);
 assert.equal(savedPhoto.media.find(m=>m.filename===photoUpload.filename).path,categoryImage);
 const imageRead=await fetch('http://'+allow[0]+'/assets/img/'+categoryImage);
 assert.equal(imageRead.status,200);
 assert.equal(imageRead.headers.get('content-type'),'image/png');
 const renamedPhoto=await req(adm,founder,{userId:ownerId,entity:'category',action:'save',data:{...photoCategory,title:'Renamed direct photo'}});
 assert.equal(renamedPhoto.categories.find(c=>c.id===photoCategory.id).image,categoryImage);

 const taxBody={action:'create',parentId:'qa-root',segments:['QA boys','QA shoes','QA sports shoes'],brand:'QA New Taxonomy'};
 await req(taxS,buyer,taxBody,true,403);
 const createdTax=await req(taxS,buyer,taxBody);
 assert.equal(createdTax.pending,1);const taxId=createdTax.requests[0].id;
 assert.equal((await req(taxS,buyer,taxBody)).requests[0].id,taxId);
 assert.equal((await req(taxS,other)).requests.length,0);
 const taxReview={action:'review',id:taxId,status:'approved'};
 await req(taxA,other,taxReview,false,403);
 await req(taxS,buyer,taxReview,false,400);
 assert.equal((await req(taxA,founder)).pending,1);
 await req(taxA,founder,taxReview,false,409);
 const linkedBrand=(await root.query("INSERT INTO shop.brands(name) VALUES('QA New Taxonomy') RETURNING id::text")).rows[0].id;
 let leaf='qa-root';
 for(const [id,title] of [['qa-boys','QA boys'],['qa-shoes','QA shoes'],['qa-sport-shoes','QA sports shoes']]){
  await req(adm,founder,{userId:ownerId,entity:'category',action:'save',data:{id,parentId:leaf,title,enabled:true,image:'brand-bags.png'}});
  leaf=id;
 }
 await req(taxA,founder,{...taxReview,categoryId:'qa-shoes',brandId:linkedBrand},false,409);
 assert.equal((await req(taxA,founder,{...taxReview,categoryId:leaf,brandId:linkedBrand})).pending,0);
 const fulfilled=(await req(taxS,buyer)).requests[0];
 assert.equal(fulfilled.status,'approved');assert.equal(fulfilled.categoryId,leaf);assert.equal(fulfilled.brandId,linkedBrand);
 assert.deepEqual((await req('/data.json')).categoryBrands,[{categoryId:leaf,id:linkedBrand,name:'QA New Taxonomy',image:null}]);
 const saveBrand=(who,data,status=200)=>req(adm,who,{userId:who.user.id,entity:'brand',action:'save',data},false,status);
 const scopedBrand={name:' QA   NEW TAXONOMY ',enabled:true,categoryId:photoCategory.id};
 await saveBrand(catalog,scopedBrand,403);
 await saveBrand(founder,{...scopedBrand,categoryId:'missing-category'},409);
 await saveBrand(founder,{...scopedBrand,categoryId:'qa-shoes'},409);
 await saveBrand(founder,{...scopedBrand,enabled:false},409);
 const brandSaved=await saveBrand(founder,scopedBrand);
 assert.deepEqual(brandSaved.brands.find(b=>b.id===linkedBrand).categoryIds,[leaf,photoCategory.id].sort());
 await saveBrand(founder,scopedBrand); // Retry is idempotent.
 assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.brands WHERE lower(name) LIKE '%new%taxonomy%'")).rows[0].n,1);
 assert.ok((await req('/data.json')).categoryBrands.some(b=>b.categoryId===photoCategory.id&&b.id===linkedBrand));
 await root.query('UPDATE shop.categories SET enabled=false WHERE id=$1',[photoCategory.id]);
 await saveBrand(founder,scopedBrand,409);
 assert.ok(!(await req('/data.json')).categoryBrands.some(b=>b.categoryId===photoCategory.id));
 assert.equal((await publicPool.query('SELECT count(*)::int AS n FROM shop.category_brands WHERE category_id=$1',[photoCategory.id])).rows[0].n,0);
 await root.query('UPDATE shop.categories SET enabled=true WHERE id=$1',[photoCategory.id]);
 await assert.rejects(publicPool.query('INSERT INTO shop.category_brands(category_id,brand_id) VALUES($1,$2)',[leaf,linkedBrand]),{code:'42501'});

 await assert.rejects(publicPool.query('SELECT id FROM shop.taxonomy_requests'),{code:'42501'});
 const offersS='/api/v1/seller/offers',offersA=adm+'/seller-offers';
 await req(offersS,null,undefined,false,401);await req(offersS,founder,undefined,false,403);
 await req(offersA,buyer,undefined,false,403);
 const offerFixture={action:'save',offer:{title:'QA seller offer',body:'Internal demo only',cta:'Manage products',enabled:true,theme:'violet'}};
 await req(offersA,founder,offerFixture,true,403);
 const storedOffer=(await req(offersA,founder,offerFixture)).offers[0];
 assert.match(storedOffer.title,/QA seller offer/);
 assert.equal((await req(offersS,buyer)).offers[0].title,'QA seller offer');
 await req(offersA,founder,{action:'save',offer:{...offerFixture.offer,title:'Scheduled QA',startsAt:'2099-01-01T00:00:00.000Z'}});
 assert.deepEqual((await req(offersS,other)).offers.map(x=>x.title),['QA seller offer']);
 await req(offersA,founder,{action:'toggle',id:storedOffer.id,enabled:false});
 assert.deepEqual((await req(offersS,buyer)).offers,[]);
 await req(offersA,founder,{action:'delete',id:storedOffer.id});
 await assert.rejects(publicPool.query('SELECT id FROM shop.seller_offers'),{code:'42501'});
 const picture={entity:'media',action:'upload',data:{filename:'Seller fixture alpha.png',base64:sellerBase64}};
 const ownImage=(await req(sellerCatalog,buyer,picture)).uploadedMedia;
 const otherImage=(await req(sellerCatalog,other,picture)).uploadedMedia;
 assert.notEqual(ownImage.hash,otherImage.hash); // Identical PNGs, isolated namespaces.
 assert.equal((await req(sellerCatalog,buyer,picture)).uploadedMedia.hash,ownImage.hash);
 await assertSellerImport({req,root,sellerCatalog,buyer,other,firstStore:fresh,secondStore:second,leaf,ownImage,otherImage});
 const imgGet=async (url,who)=>fetch('http://'+allow[0]+url,{headers:who?{cookie:'eshop_local_session='+who.token}:{}});
 assert.equal((await imgGet('/assets/img/'+ownImage.path)).status,404);
 assert.equal((await publicPool.query('SELECT content FROM shop.local_media WHERE hash=$1',[ownImage.hash])).rowCount,0);
 assert.equal((await imgGet(ownImage.previewUrl,buyer)).status,200);
 assert.equal((await imgGet(ownImage.previewUrl,other)).status,404);
 assert.ok(!(await req(bannerRoute,founder)).media.some(m=>m.hash===ownImage.hash));
 const listing={title:'Scoped seller fixture',sellerReturnsPolicy:"Returns by arrangement",sellerWarrantyPolicy:"Seller fixture warranty",price:8,stock:5,categoryId:leaf,brandId:linkedBrand,images:[ownImage.path]};
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,images:[otherImage.path]}},false,400);
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,status:'active'}},false,400);
 const draftForm={title:'Unfinished',description:'description',price:'12.',oldPrice:'',stock:'0',weightGrams:'',brandId:'none',categoryId:'',specText:'',sellerReturnsPolicy:'',sellerWarrantyPolicy:'',images:[ownImage.path],groups:[],variants:[]};
 const editDraft=(form,revision=null)=>({entity:'draft',action:'save',data:{form,revision}});
 const {editorDraft}=await req(sellerCatalog+'?userId='+buyer.user.id,buyer,editDraft(draftForm));
 assert.ok(editorDraft.revision);
 assert.deepEqual((await req(sellerCatalog,buyer)).editorDraft.form,draftForm);
 assert.equal((await req(sellerCatalog,other)).editorDraft,null);
 await req(sellerCatalog+'?userId='+other.user.id,buyer,editDraft(draftForm),false,409);
 await req(sellerCatalog,buyer,editDraft(draftForm),false,409);
 await req(sellerCatalog,buyer,editDraft({...draftForm,images:[otherImage.path]},editorDraft.revision),false,400);
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,images:[otherImage.path],editorDraftRevision:editorDraft.revision}},false,400);
 assert.equal((await req(sellerCatalog,buyer)).editorDraft.revision,editorDraft.revision);
 const sellerDraft=await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,editorDraftRevision:editorDraft.revision}});
 assert.equal(sellerDraft.editorDraft,null);
 const sellerId=sellerDraft.productId;
 const testListing=sellerDraft.products.find(p=>p.id===sellerId);
 assert.equal(testListing.status,'draft');assert.match(testListing.sku,/^ES-[0-9A-F-]{36}$/);
 assert.equal(testListing.sellerReturnsPolicy,listing.sellerReturnsPolicy);
 assert.equal(testListing.sellerWarrantyPolicy,listing.sellerWarrantyPolicy);
 const bulkPeer=(await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Second fixture'}})).productId;
 const bulk=(rows)=>({entity:'bulk',action:'update',data:{rows}});
 const [bulkFirst,bulkSecond]=[sellerId,bulkPeer].sort();
 const bulkRow=(id,change)=>({id,expectedPrice:8,expectedOldPrice:8,expectedStock:5,...change});
 await root.query('UPDATE shop.product_inventory SET reserved=2 WHERE product_id=$1',[bulkSecond]);
 await req(sellerCatalog,buyer,bulk([bulkRow(bulkFirst,{price:7}),bulkRow(bulkSecond,{stock:0})]),false,409);
 assert.equal((await req(sellerCatalog,buyer)).products.find(x=>x.id===bulkFirst).price,8);
 await root.query('UPDATE shop.product_inventory SET reserved=0 WHERE product_id=$1',[bulkSecond]);
 const outcome=await req(sellerCatalog,buyer,bulk([bulkRow(sellerId,{stock:6}),bulkRow(bulkPeer,{price:7})]));
 assert.deepEqual(outcome.bulkUpdated,[bulkFirst,bulkSecond]);
 await req(sellerCatalog,other,bulk([bulkRow(sellerId,{price:4})]),false,404);
 await req(sellerCatalog,buyer,bulk([bulkRow(bulkPeer,{price:6}),bulkRow(sellerId,{stock:8})]),false,409);

 const moreImages=[ownImage.path];
 // A real seller may upload JPEG/WebP via browser transcoding. The backend accepts its opaque canonical PNG.
 for(let i=1;i<=5;i++){
  const opaque=new PNG({width:2,height:2});opaque.data.fill(255);opaque.data[0]=i;
  const extra=await req(sellerCatalog,buyer,{entity:'media',action:'upload',data:{filename:'Fixture '+i+'.png',base64:PNG.sync.write(opaque).toString('base64')}});
  moreImages.push(extra.uploadedMedia.path);
 }
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,id:sellerId,images:moreImages}},false,400);
 const savedFive=await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,id:sellerId,sku:'attempted-sku-change',images:moreImages.slice(0,5)}});
 assert.equal(savedFive.products.find(p=>p.id===sellerId).images.length,5);
 assert.equal(savedFive.products.find(p=>p.id===sellerId).sku,testListing.sku);
 await req(sellerCatalog,other,{entity:'product',action:'stock',data:{id:sellerId,stock:10}},false,404);
 assert.ok(!(await req('/data.json')).products.some(p=>p.id===sellerId));
 const searchTools='/api/v1/storefront/search-tools';
 const saveSearch={action:'save',query:'Scoped seller fixture',category:'all',discounted:false,alerts:true};
 await req(searchTools+'?view=saved',null,undefined,false,401);
 await req(searchTools+'?view=analytics',other,undefined,false,403);
 await req(searchTools+'?view=analytics',founder);
 await req(searchTools,other,saveSearch,true,403);
 await req(searchTools,other,saveSearch);
 assert.equal((await req(searchTools+'?view=saved',other)).saved.length,1);
 assert.equal((await req(searchTools+'?view=saved',buyer)).saved.length,0);
 await req(sellerCatalog,buyer,{entity:'product',action:'publish',data:{id:sellerId}});
 const searchAfter=(await req(searchTools+'?view=saved',other));
 assert.ok(searchAfter.notices.some(n=>n.productId===sellerId));
 assert.equal((await req(searchTools+'?view=saved',buyer)).notices.length,0);

 assert.equal((await req('/data.json')).products.find(p=>p.id===sellerId).sellerWarrantyPolicy,listing.sellerWarrantyPolicy);

 const signals='/api/v1/storefront/signals',favor='/api/v1/account/commerce';
 await req(signals+'?view=favorites',null,undefined,false,401);
 await req(signals+'?view=moderation',other,undefined,false,403);
 await req(signals,other,{action:'watch',productId:sellerId},true,403);
 await req(signals,other,{action:'watch',productId:sellerId},false,409);
 await req(favor,other,{userId:other.user.id,action:'wish',key:sellerId});
 await req(signals,other,{action:'watch',productId:sellerId});
 assert.deepEqual((await req(signals+'?view=favorites',other)).watched,[sellerId]);
 assert.deepEqual((await req(signals+'?view=favorites',buyer)).watched,[]);
 await req(signals,other,{action:'report',productId:sellerId,reason:'misleading',details:'Fixture report'});
 await req(signals,other,{action:'report',productId:sellerId,reason:'misleading',details:'Fixture report'},false,409);
 const pending=(await req(signals+'?view=moderation',founder)).pending;
 assert.equal(pending.length,1);assert.equal(pending[0].productId,sellerId);
 assert.equal((await req(today,founder)).pendingReports,1);
 await req(signals,founder,{action:'resolve',reportId:pending[0].id,outcome:'dismissed',note:'Isolated QA'});
 assert.equal((await req(signals+'?view=moderation',founder)).pending.length,0);
 assert.equal((await req(today,founder)).pendingReports,0);
 assert.ok((await req('/data.json')).products.some(p=>p.id===sellerId));
 assert.equal((await imgGet('/assets/img/'+ownImage.path)).status,200);
 assert.equal((await publicPool.query('SELECT content FROM shop.local_media WHERE hash=$1',[ownImage.hash])).rowCount,1);
 await req(adm,founder,{userId:ownerId,entity:'product',action:'save',data:{...listing,id:sellerId,sellerId:second.id}},false,409);
 await req(sellerCatalog,buyer,{entity:'product',action:'stock',data:{id:sellerId,stock:3}});
 assert.equal((await req(sellerCatalog,buyer)).products.find(p=>p.id===sellerId).stock,3);
 await req(sellerCatalog,buyer,{entity:'product',action:'archive',data:{id:sellerId}});
 assert.equal((await imgGet('/assets/img/'+ownImage.path)).status,404);
 await req(sellerCatalog,buyer,{entity:'product',action:'publish',data:{id:sellerId}},false,409);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.local_orders')).rows[0].n,1);
 // The founder may also own an approved shop, but still sees just its own seller products.
 await req(storeInbox,founder,{userId:ownerId,id:mine.id,status:'approved'});
 assert.equal((await req(sellerStatus,founder)).store.id,mine.id);
 assert.equal((await req(sellerStatus,founder)).store.status,'approved');
 assert.equal((await req(sellerCatalog,founder)).store.id,mine.id);
 assert.equal((await req(sellerCatalog,founder)).products.length,0);
 const selfTax=(await req(taxS,founder,{action:'create',parentId:'qa-root',segments:['Founder own shop request'],brand:''})).requests[0];
 const founderQueue=await req(taxA,founder);
 assert.equal(founderQueue.pending,1);
 assert.ok(founderQueue.requests.some(x=>x.id===selfTax.id));
 await req(taxA,founder,{action:'review',id:selfTax.id,status:'rejected',note:'Existing category should be used'});
 assert.equal((await req(taxS,founder)).requests.find(x=>x.id===selfTax.id).reviewNote,'Existing category should be used');
 await assert.rejects(publicPool.query('SELECT shop.founder_taxonomy_inbox($1)',[ownerId]),{code:'42501'});
 const founderImage=(await req(sellerCatalog,founder,picture)).uploadedMedia;
 const unbranded={...listing,sku:'founder-unbranded-qa',brandId:null,images:[founderImage.path]};
 const ownedDraft=await req(sellerCatalog,founder,{entity:'product',action:'save',data:unbranded});
 assert.equal(ownedDraft.products[0].brandId,null);
 assert.equal((await req(market+'/'+mine.id)).products.length,0);
 await req(sellerCatalog,founder,{entity:'product',action:'publish',data:{id:ownedDraft.productId}});
 assert.ok((await req(market+'/'+mine.id)).products.some(p=>p.id===ownedDraft.productId));
 const edited=await req(sellerCatalog,founder,{entity:'product',action:'save',data:{...unbranded,id:ownedDraft.productId,title:'Edited founder listing',stock:9}});
 assert.equal(edited.products[0].stock,9);
 assert.equal(edited.products[0].title,'Edited founder listing');
 await req(sellerCatalog,founder,{entity:'product',action:'archive',data:{id:ownedDraft.productId}});
 assert.equal((await req(market+'/'+mine.id)).products.length,0);

 // Founder taxonomy management: move a real subtree across roots and keep its active product and brand coherent.
 const taxonomyChange=(actor,entity,action,data,status=200,cross=false)=>req(adm,actor,{userId:actor.user.id,entity,action,data},cross,status);
 const tc=(action,data,status)=>taxonomyChange(founder,'category',action,data,status);
 const tb=(action,data,status)=>taxonomyChange(founder,'brand',action,data,status);
 for(const [moveId,parentId,title] of [
  ['qa-move-top',null,'Move Destination'],['qa-move-sub','qa-root','Moving Subtree'],
  ['qa-move-leaf','qa-move-sub','Moving Leaf'],['qa-move-brand','qa-move-top','Other Leaf'],
  ['qa-empty-delete','qa-move-top','Empty Leaf'],['qa-history-only',null,'Historic Root']
 ])await tc('save',{id:moveId,parentId,title,enabled:true,image:'brand-bags.png'});
 const moveData={id:'qa-move-sub',parentId:'qa-move-top'};
 await taxonomyChange(catalog,'category','move',moveData,403);
 await taxonomyChange(founder,'category','move',moveData,403,true);
 await tc('move',{id:'qa-root',parentId:'qa-move-top'},409);
 await tc('move',{id:'qa-move-sub',parentId:'qa-move-leaf'},409);
 await tc('move',{id:'qa-move-sub',parentId:'nonexistent'},409);
 await tc('save',{id:moveData.id,parentId:moveData.parentId,title:'Moving Subtree',enabled:true},409);
 await tb('save',{name:'QA New Taxonomy',enabled:true,categoryId:'qa-move-leaf'});
 const moveProduct='qa-move-product';
 await taxonomyChange(founder,'product','save',{...data,id:moveProduct,sku:moveProduct,title:'Move test product',categoryId:'qa-move-leaf',brandId:linkedBrand});
 const movedTaxonomy=await tc('move',moveData);
 assert.equal(movedTaxonomy.categories.find(x=>x.id===moveData.id).parent_id,moveData.parentId);
 const movedLeaf=movedTaxonomy.categories.find(x=>x.id==='qa-move-leaf');
 assert.equal(movedLeaf.root_id,moveData.parentId);
 assert.equal(movedLeaf.image,'brand-bags.png');
 const movedProduct=(await req('/data.json')).products.find(p=>p.id===moveProduct);
 assert.equal(movedProduct.category,moveData.parentId); assert.equal(movedProduct.categoryLabel,'Move Destination');
 assert.deepEqual(movedProduct.taxonomyPathIds,['qa-move-top','qa-move-sub','qa-move-leaf']);
 assert.deepEqual(movedProduct.taxonomyPath,['Move Destination','Moving Subtree','Moving Leaf']);
 await tc('delete',{id:'qa-move-sub'},409);
 await tc('delete',{id:'qa-move-leaf'},409);
 await root.query("INSERT INTO shop.catalog_category_view_days VALUES(current_date,'qa-history-only',1)");
 await tc('delete',{id:'qa-history-only'},409);
 assert.ok(!(await tc('delete',{id:'qa-empty-delete'})).categories.some(x=>x.id==='qa-empty-delete'));
 await tb('move',{id:linkedBrand,categoryId:'qa-move-leaf',targetCategoryId:'qa-move-top'},409);
 await tb('move',{id:linkedBrand,categoryId:'qa-move-leaf',targetCategoryId:'qa-move-brand'});
 const visibleAssignments=(await req('/data.json')).categoryBrands;
 assert.ok(visibleAssignments.some(x=>x.id===linkedBrand&&x.categoryId==='qa-move-brand'));
 assert.ok(!visibleAssignments.some(x=>x.id===linkedBrand&&x.categoryId==='qa-move-leaf'));
 await assert.rejects(publicPool.query("DELETE FROM shop.category_brands WHERE category_id='qa-move-brand'"),{code:'42501'});
 const unlinked=await tb('unlink',{id:linkedBrand,categoryId:'qa-move-brand'});
 assert.ok(unlinked.brands.some(x=>x.id===linkedBrand));
 assert.equal(unlinked.products.find(x=>x.id===moveProduct).brandId,linkedBrand);

 // One server-assigned brand ID can own multiple active memberships, including nonterminal branches.
 const scopedName='QA Inherited Label';
 const multiple={name:scopedName,enabled:true,categoryIds:['qa-move-top','qa-move-leaf',photoCategory.id]};
 await tb('save',{...multiple,categoryIds:['nonexistent']},409);
 await taxonomyChange(catalog,'brand','save',multiple,403);
 const multiBrand=(await tb('save',multiple)).brands.find(x=>x.name===scopedName);
 assert.match(multiBrand.id,/^[1-9]\d*$/);
 assert.deepEqual(multiBrand.categoryIds,[photoCategory.id,'qa-move-leaf','qa-move-top'].sort());
 await tb('save',{...multiple,name:' QA INHERITED LABEL '},409);
 const effective=(await req('/data.json')).categoryBrands.filter(x=>x.id===multiBrand.id);
 assert.deepEqual(effective.map(x=>x.categoryId),['qa-move-brand','qa-move-leaf',photoCategory.id].sort());
 const sellerScoped=await req(sellerCatalog,buyer);
 assert.deepEqual(sellerScoped.categoryBrands.filter(x=>x.id===multiBrand.id),effective);
 assert.deepEqual(sellerScoped.brands.find(x=>x.id===multiBrand.id).categoryIds,multiBrand.categoryIds);
 const oldProduct={...data,id:moveProduct,sku:moveProduct,title:'Legacy combo still editable',categoryId:'qa-move-leaf',brandId:linkedBrand};
 await taxonomyChange(founder,'product','save',oldProduct); // Unlinked legacy attachment remains editable only when unchanged.
 await taxonomyChange(founder,'product','save',{...oldProduct,id:'qa-outside-membership',sku:'qa-outside-membership',categoryId:'qa-history-only',brandId:multiBrand.id},409);
 await taxonomyChange(founder,'product','save',{...oldProduct,brandId:multiBrand.id});
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Wrong brand assignment',categoryId:'qa-history-only',brandId:multiBrand.id}},false,409);
 await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Nonterminal rejected',categoryId:'qa-move-top',brandId:multiBrand.id}},false,409);
 const matchingSeller=await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Inherited seller brand',categoryId:'qa-move-brand',brandId:multiBrand.id}});
 assert.equal(matchingSeller.products.find(p=>p.id===matchingSeller.productId).brandId,multiBrand.id);
 const replaced=(await tb('save',{id:multiBrand.id,name:scopedName,enabled:true,categoryIds:[photoCategory.id]})).brands.find(x=>x.id===multiBrand.id);
 assert.deepEqual(replaced.categoryIds,[photoCategory.id]);
 assert.deepEqual((await req('/data.json')).categoryBrands.filter(x=>x.id===multiBrand.id).map(x=>x.categoryId),[photoCategory.id]);
 await taxonomyChange(founder,'product','save',{...oldProduct,brandId:multiBrand.id}); // An unchanged formerly inherited association also survives.
 for(const who of [null,buyer,catalog]){
  await req(adm,who,{userId:who?.user.id,entity:'brand',action:'save',data:multiple},false,403);
 }

 // Optional brand photo: create separately from taxonomy, replace/remove without altering links, and protect active asset references.
 const makeBrandImage=(name,pixel)=>{
  const photo=new PNG({width:2,height:2});
  photo.data.set([pixel,111,214,170,199,61,83,0,9,38,77,255,31,77,61,20]);
  return {filename:name,base64:PNG.sync.write(photo).toString('base64')};
 };
 const brandLogo=makeBrandImage('Brand logo fixture.png',44);
 const brandWithPhoto={name:'QA Brand With Photo',enabled:true,categoryIds:[photoCategory.id],photoUpload:brandLogo};
 const photoBrand=(await tb('save',brandWithPhoto)).brands.find(x=>x.name===brandWithPhoto.name);
 const logoHash=photoBrand.image.match(/^media\/([a-f0-9]{64})\.png$/)?.[1];
 assert.ok(logoHash);
 const logoUrl='/assets/img/'+photoBrand.image;
 const logoResponse=await imgGet(logoUrl);
 assert.equal(logoResponse.status,200);assert.equal(logoResponse.headers.get('content-type'),'image/png');
 assert.equal(PNG.sync.read(Buffer.from(await logoResponse.arrayBuffer())).data[0],44);
 assert.equal((await req(sellerCatalog,buyer)).brands.find(x=>x.id===photoBrand.id).image,photoBrand.image);
 assert.equal((await req('/data.json')).categoryBrands.find(x=>x.id===photoBrand.id).image,photoBrand.image);
 const photoPayload={id:photoBrand.id,photoUpload:makeBrandImage('Replacement brand logo.png',93)};
 await taxonomyChange(catalog,'brand','photo',photoPayload,403);
 await taxonomyChange(founder,'brand','photo',photoPayload,403,true);
 await tb('photo',{...photoPayload,removePhoto:true},400);
 await tb('photo',{...photoPayload,photoUpload:{...photoPayload.photoUpload,base64:'eA=='}},400);
 await taxonomyChange(founder,'media','archive',{hash:logoHash,archived:true},409);
 const unchanged=(await req(adm+'?userId='+ownerId,founder)).brands.find(x=>x.id===photoBrand.id);
 assert.equal(unchanged.image,photoBrand.image);
 const replacedPhoto=(await tb('photo',photoPayload)).brands.find(x=>x.id===photoBrand.id);
 assert.notEqual(replacedPhoto.image,photoBrand.image);
 assert.equal(replacedPhoto.name,photoBrand.name);assert.deepEqual(replacedPhoto.categoryIds,photoBrand.categoryIds);
 await taxonomyChange(founder,'media','archive',{hash:logoHash,archived:true});
 assert.equal((await imgGet(logoUrl)).status,404);
 const removedPhoto=(await tb('photo',{id:photoBrand.id,removePhoto:true})).brands.find(x=>x.id===photoBrand.id);
 assert.equal(removedPhoto.image,null);
 assert.equal((await req('/data.json')).categoryBrands.find(x=>x.id===photoBrand.id).image,null);
 await taxonomyChange(founder,'media','archive',{hash:replacedPhoto.image.slice(6,-4),archived:true});
 assert.equal((await imgGet('/assets/img/'+replacedPhoto.image)).status,404);
 await assertAdminCatalogActions(req,founder,catalog,other);
 await assertProductGuides({root,req,owners,publicPool,founder,buyer,catalog,store:fresh.id});
 await req(adm,founder,{userId:ownerId,entity:'user',action:'assign-role',data:{id:catalogId,role:'customer'}});
 await req(adm+'?userId='+catalogId,catalog,undefined,false,403);
 await req(adm+'/unlock',founder,{},false,403);
 await assertOrderNotifications({req,root,chats,buyer,seller:buyer,founder,other,sellerFlow,flow,inquiry});
 await assertChatRetention({req,root,buyer,founder,orders,chats,id,flow,inquiry,openChat});
 // A real catalog larger than one page must retain exact membership, visibility and order.
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('qa-page-root',NULL,'qa-page-root','Cursor test','brand-bags.png',0)");
 await root.query(`WITH ids AS (SELECT 'qa-page-'||lpad(n::text,3,'0') AS id FROM generate_series(1,105) n),
  items AS (INSERT INTO shop.catalog_products(id,payload) SELECT id,jsonb_build_object('id',id,'title',id,'brand','Fixture',
   'category','qa-page-root','status','active','currency','GBP','price',12.25,'stock',5) FROM ids RETURNING id),
  details AS (INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo)
   SELECT id,'qa-page-root','qa-page-root',$1,id,id='qa-page-099' FROM items)
  INSERT INTO shop.product_inventory(product_id,on_hand) SELECT id,5 FROM items`,[data.brandId]);
 const fullCatalog=await req('/data.json'),firstPart=await req('/data.json?catalogPage=1');
 assert.equal(firstPart.products.length,50);assert.ok(firstPart.nextCatalogAfter);
 assert.deepEqual(firstPart.categories,fullCatalog.categories);assert.deepEqual(firstPart.categoryBrands,fullCatalog.categoryBrands);
 let pagedIds=firstPart.products.map(p=>p.id),pageCursor=firstPart.nextCatalogAfter;
 while(pageCursor){
  const next=await req('/data.json?catalogPage=1&catalogAfter='+encodeURIComponent(pageCursor));
  assert.equal(Object.hasOwn(next,'categories'),false);
  assert.ok(next.products.length<=50);
  pagedIds.push(...next.products.map(p=>p.id));pageCursor=next.nextCatalogAfter;
 }
 assert.deepEqual(pagedIds,fullCatalog.products.map(p=>p.id));
 assert.ok(!pagedIds.includes('qa-page-099'));
 await req('/data.json?catalogPage=2',null,undefined,false,400);
 await req('/data.json?catalogAfter=qa-page-010',null,undefined,false,400);
 await req('/data.json?catalogPage=1&catalogAfter=%00',null,undefined,false,400);
 {
 const gelFixture='qa-gel-listing';
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const eurFixture='qa-eur-listing';
 const insertListing=async(product,title)=>{
  await taxonomyChange(founder,'product','save',{...data,id:product,title,sku:product,status:'active',brandId:null,sellerId:fresh.id});
 };
 await insertListing(gelFixture,'Price currency fixture');
 await insertListing(eurFixture,'Untouched EUR fixture');
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{currency}','\"EUR\"') WHERE id=$1",[eurFixture]);
 const preOpen=(await req(chats,other,{action:'open',productId:gelFixture,quantity:1})).thread;
 assert.equal(preOpen.product.currency,'GBP');
 const preAgreement=await step(founder,'awaiting_payment',200,preOpen.id,{quote:{shippingFee:3.25},agreement});
 assert.equal(preAgreement.thread.quote.currency,'GBP');
 const preSqlOrders=(await root.query("SELECT id,currency,total_pence FROM shop.local_orders ORDER BY id")).rows;
 const preOtherQuotes=(await root.query("SELECT thread_id,quote FROM shop.purchase_chat_commerce ORDER BY thread_id")).rows;
 const ratesPath='/api/v1/seller/delivery-rates?userId='+buyer.user.id;
 const baseRate={country:'GE',city:'თბილისი',method:'post',currency:'GBP',feeMinor:427,minDays:2,maxDays:4,enabled:true};
 await req(ratesPath,buyer,baseRate);
 await req(ratesPath,buyer,{...baseRate,method:'courier',currency:'GBP'});
 await req(ratesPath,buyer,{...baseRate,method:'courier',currency:'GEL',feeMinor:825});
 const applyCurrency=async()=>await root.query(await readFile(new URL('../cloud/040_storefront_gel_currency.sql',import.meta.url),'utf8'));
 await applyCurrency();await applyCurrency();
 const gelCatalog=await req('/data.json?catalogPage=1');assert.equal(gelCatalog.currency,'GEL');
 const left=(await req('/data.json')).products;
 assert.deepEqual(left.filter(x=>[gelFixture,eurFixture].includes(x.id)).map(x=>[x.id,x.currency,x.price]),[[eurFixture,'EUR',12.5],[gelFixture,'GEL',12.5]]);
 assert.deepEqual((await root.query("SELECT id,currency,total_pence FROM shop.local_orders ORDER BY id")).rows,preSqlOrders);
 assert.deepEqual((await root.query("SELECT thread_id,quote FROM shop.purchase_chat_commerce ORDER BY thread_id")).rows,preOtherQuotes);
 const historic=(await req(chats+'?id='+preOpen.id,other)).thread;
 assert.equal(historic.quote.currency,'GBP');
 assert.equal(historic.product.currency,'GBP');
 assert.deepEqual((await req(ratesPath,buyer)).rates.filter(x=>x.currency==='GEL').map(x=>[x.method,x.feeMinor]),[['courier',825],['post',427]]);
 await insertListing('qa-gel-new-listing','Founder creates GEL listing');
 const freshSeller=await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Fresh seller listing in GEL',categoryId:'qa-move-brand',brandId:null}});
 assert.equal(freshSeller.products.find(x=>x.id===freshSeller.productId).currency,'GEL');
 const postOpen=(await req(chats,other,{action:'open',productId:'qa-gel-new-listing',quantity:1})).thread;
 assert.equal(postOpen.product.currency,'GEL');
 const freshAgreement=(await step(founder,'awaiting_payment',200,postOpen.id,{quote:{shippingFee:4.27},agreement})).thread;
 assert.deepEqual(freshAgreement.quote,{currency:'GEL',subtotal:12.5,shippingFee:4.27,total:16.77});
 await assertDemoCommerce({root,req:strictReq,buyer:other,seller:buyer,founder,outsider:await publicAuth.login({email:catalog.user.email,password}),productId:gelFixture});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const products=['qa-demo-batch-first','qa-demo-batch-second'];
 for(const [i,product] of products.entries()) await taxonomyChange(founder,'product','save',
  {...data,id:product,title:'Multi-store fixture '+(i+1),sku:product,status:'active',stock:10,brandId:null,sellerId:i?mine.id:fresh.id});
 await assertDemoMarketplaceCheckout({root,req:strictReq,buyer:other,seller:buyer,founder,products,sellerStore:fresh.id});
 await root.query('UPDATE shop.product_inventory SET verified=true WHERE product_id=ANY($1)',[products]);
 const localPath='/api/v1/account/local-commerce';
 const localSelect={items:products.map(productId=>({productId,quantity:1,options:[]})),delivery:'pickup',useCredit:false};
 await strictReq(localPath,null,undefined,false,401);
 await strictReq(localPath,other,{action:'quote',...localSelect},true,403);
 await strictReq(localPath,other,{action:'quote',...localSelect,coupon:'DEMO5'},false,400);
 await strictReq(localPath,other,{action:'quote',...localSelect,delivery:'courier',city:'tbilisi'},false,409);
 const {quote:localQuote,paymentProvider,moneyMoved}=await strictReq(localPath,other,{action:'quote',...localSelect});
 assert.equal(paymentProvider,'local');assert.equal(moneyMoved,false);assert.equal(localQuote.groups.length,2);
 const orderId=randomUUID(),localCreate={action:'create',...localSelect,id:orderId,expected:localQuote.token};
 await strictReq(localPath,other,{...localCreate,outcome:'approve'},false,400);
 await strictReq(localPath,other,{...localCreate,expected:'0'.repeat(64)},false,409);
 const localCreated=await strictReq(localPath,other,localCreate);
 const localReplay=await strictReq(localPath,other,localCreate);
 assert.deepEqual(localReplay.order.children,localCreated.order.children);
 const localPaid=await strictReq(localPath,other,{action:'pay',id:orderId});
 assert.equal(localPaid.order.paymentStatus,'paid');assert.equal(localPaid.moneyMoved,false);
 // This is the production cutover configuration: no provider is enabled.
 const cutoverHosts=[];
 const cutover=createLocalServer(publicPool,{cloud:true,publicCloud:true,ownerPool:owners,hosts:cutoverHosts,stripeOrdersOnly:true});
 await new Promise(resolve=>cutover.listen(0,'127.0.0.1',resolve));
 cutoverHosts.push('127.0.0.1:'+cutover.address().port);
 const cardsReq=(path,actor,body,code=200)=>req(path,actor,body,false,code,cutoverHosts[0]);
 try{
  assert.equal((await cardsReq('/api/v1/stripe/mode')).mode,'off');
  assert.equal((await cardsReq('/api/v1/account/stripe-order-finance?view=buyer',other)).mode,'off');
  await cardsReq('/api/v1/account/stripe-order-finance?view=admin',other,undefined,403);
  await cardsReq('/api/v1/account/stripe-order-document?orderId='+orderId,other,undefined,404);
  await cardsReq('/api/v1/account/stripe-store-rewards',other,undefined,404);

  for(const [path,actor,body] of [
   [chats,other,{action:'checkout_preview',items:localSelect.items}],
   [chats,other,{action:'open_group',items:localSelect.items}],
   [chats,founder,{action:'milestone',id:postOpen.id,status:'paid'}],
   [localPath,other,{...localCreate,id:randomUUID()}],
   [localPath,other,{action:'pay',id:orderId}]
  ])assert.equal((await cardsReq(path,actor,body,409)).error,'stripe_provider_required');
  for(const path of ['/api/v1/account/orders','/api/v1/account/finance'])
   await cardsReq(path,other,{userId:other.user.id,action:'pay'},403);
  for(const [role,actor] of [['buyer',other],['seller',buyer],['admin',founder]]){
   const current=await cardsReq(localPath+'?role='+role,actor);
   assert.deepEqual(current.orders,[]);assert.equal(current.finance,undefined);
   const archive=await cardsReq(localPath+'?role='+role+'&view=archive',actor);
   assert.ok(archive.orders.length>0,role+' legacy archive remains accessible');
  }
  assert.equal((await cardsReq(localPath+'?id='+orderId+'&role=buyer',other)).order.paymentStatus,'paid');
  assert.deepEqual((await cardsReq('/api/v1/account/demo-order-notices?view=queue',founder)).queue,[]);
  await cardsReq('/api/v1/account/demo-order-notices?view=queue',other,undefined,403);
 }finally{await new Promise(resolve=>cutover.close(resolve));}

 const ownLocal=localPaid.order.children.find(x=>x.storeId===fresh.id);
 const otherLocal=localPaid.order.children.find(x=>x.storeId!==fresh.id);
 await strictReq(localPath+'?id='+otherLocal.id+'&role=seller',buyer,undefined,false,404);
 for(const status of ['preparing','shipped','delivered'])
  await strictReq(localPath,buyer,{action:'fulfill',id:ownLocal.id,status,role:'seller',...(status==='shipped'?{tracking:'LOCAL-FIXTURE'}:{})});
 await strictReq(localPath,other,{action:'confirm_receipt',id:ownLocal.id});
 await strictReq(localPath,other,{action:'dispute',id:otherLocal.id,reason:'Wrong item'});
 await strictReq(localPath,founder,{action:'settle_seller',id:otherLocal.id},false,409);
 const resolution=await strictReq(localPath,founder,{action:'adjudicate_dispute',id:otherLocal.id,decision:'full_refund',reason:'Resolve in the local ledger'});
 assert.equal(resolution.moneyMoved,false);
 await root.query('UPDATE shop.product_inventory SET verified=false WHERE product_id=$1',[products[0]]);
 const unavailable=await strictReq(localPath,other,{action:'quote',...localSelect},false,409);
 assert.equal(unavailable.error,'local_commerce_stock_unverified');
 console.log('PASS local checkout: verified stock, store shipping, deterministic confirmation, replay, independent seller handling and no real money movement');

 await root.query('TRUNCATE shop.public_auth_rate_limits');
 await assertNewSellerTestCheckout({root,req:strictReq,buyer:other,seller:buyer,outsider:await publicAuth.login({email:catalog.user.email,password}),founder,catalogPath:sellerCatalog,
  listing:{...listing,categoryId:'qa-move-brand',brandId:null},storeId:fresh.id});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const physical=['qa-local-physical-first','qa-local-physical-second'];
 for(const [i,product] of physical.entries())await taxonomyChange(founder,'product','save',
  {...data,id:product,title:'Physical SKU fixture '+(i+1),sku:product,status:'active',stock:10,brandId:null,sellerId:i?mine.id:fresh.id});
 await assertLocalPhysicalInventory({root,req:strictReq,buyer:other,other:await publicAuth.login({email:catalog.user.email,password}),seller:buyer,founder,products:physical,sellerStore:fresh.id});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const received='qa-physical-review-item';
 await taxonomyChange(founder,'product','save',{...data,id:received,title:'Item with confirmed physical receipt',sku:received,status:'active',stock:4,brandId:null,sellerId:fresh.id});
 const stockURL='/api/v1/admin/stock-verification', adminStock=stockURL+'?userId='+founder.user.id;
 const readStock=adminStock+'&productId='+received;
 const check1=await strictReq(readStock,founder);
 assert.equal(check1.expected.onHand,4);
 await strictReq(readStock,buyer,undefined,false,403);
 await strictReq(adminStock,founder,{productId:received,expected:check1.expected,evidence:'Verified disposable-warehouse record 101'},true,403);
 await root.query('UPDATE shop.product_inventory SET on_hand=on_hand+1 WHERE product_id=$1',[received]);
 await strictReq(adminStock,founder,{productId:received,expected:check1.expected,evidence:'Verified disposable-warehouse record 101'},false,409);
 const check2=await strictReq(readStock,founder);
 assert.equal(check2.expected.onHand,5);
 const verify=await strictReq(adminStock,founder,{productId:received,expected:check2.expected,evidence:'Verified disposable-warehouse record 102'});
 assert.equal(verify.ok,true);
 assert.equal((await strictReq(readStock,founder)).verified,true);
 await assertLocalCheckoutReviews({root,req:strictReq,buyer:other,seller:buyer,founder,productId:received});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const courier=['qa-pilot-courier-first','qa-pilot-courier-second'];
 for(const [i,product] of courier.entries())await taxonomyChange(founder,'product','save',
  {...data,id:product,title:'Courier SKU fixture '+(i+1),sku:product,status:'active',stock:10,brandId:null,sellerId:i?mine.id:fresh.id});
 await assertLocalCheckoutCourier({root,req:strictReq,buyer:other,seller:buyer,founder,products:courier,sellerStore:fresh.id});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const stripeProducts=['qa-stripe-first','qa-stripe-second'];
 for(const [i,product] of stripeProducts.entries())await taxonomyChange(founder,'product','save',
  {...data,id:product,title:'Stripe reserved SKU '+(i+1),sku:product,status:'active',stock:10,brandId:null,sellerId:i?mine.id:fresh.id});
 await assertStripeCheckoutDb({root,publicPool,providerPool:owners,buyer:other,other:buyer,founder,products:stripeProducts});
 const {assertStorefrontRehearsal}=await import('./storefront-rehearsal-db.mjs');
 await assertStorefrontRehearsal({root,publicPool,providerPool:owners,buyer:other,seller:buyer,founder,productId:stripeProducts[0]});

 const {assertStripeOrderDocuments}=await import('./stripe-order-documents-db.mjs');
 await assertStripeOrderDocuments({root,publicPool,buyer:other,founder,other:buyer});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const deliveryProducts=['qa-stripe-delivery-courier','qa-stripe-delivery-pickup'];
 const independentOutsider=await publicAuth.login({email:catalog.user.email,password});
 for(const product of deliveryProducts)await taxonomyChange(founder,'product','save',
  {...data,id:product,title:'Verified Stripe delivery fixture',sku:product,status:'active',stock:10,brandId:null,sellerId:fresh.id});
 const {assertStripeOrderDeliveryDb}=await import('./stripe-order-delivery-release.mjs');
 await assertStripeOrderDeliveryDb({root,publicPool,providerPool:owners,buyer:other,seller:buyer,outsider:independentOutsider,founder,products:deliveryProducts});
 const {assertStripeContactRetention}=await import('./stripe-contact-retention-release.mjs');
 const retentionClient=await root.connect();
 try{
  await retentionClient.query('BEGIN');
  await assertStripeContactRetention(retentionClient,{buyerId:other.user.id,storeId:fresh.id});
 }finally{try{await retentionClient.query('ROLLBACK');}finally{retentionClient.release();}}
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const promotionProduct='qa-stripe-isolated-promotion';
 await taxonomyChange(founder,'product','save',
  {...data,id:promotionProduct,title:'Verified Stripe reward fixture',sku:promotionProduct,status:'active',stock:10,brandId:null,sellerId:fresh.id});
 await root.query("UPDATE shop.product_inventory SET verified=true WHERE product_id=$1",[promotionProduct]);
 const {assertStripeStoreRewards}=await import('./stripe-store-rewards-db.mjs');
 for(const name of ['stripe-promotion-buyer','stripe-promotion-outsider'])await publicAuth.register({email:name+'@example.invalid',name,password});
 const rewardBuyer=await publicAuth.login({email:'stripe-promotion-buyer@example.invalid',password});
 const rewardOutsider=await publicAuth.login({email:'stripe-promotion-outsider@example.invalid',password});
 await assertStripeStoreRewards({root,publicPool,providerPool:owners,buyer:rewardBuyer,seller:buyer,outsider:rewardOutsider,founder,productId:promotionProduct,storeId:fresh.id});



 if(process.env.ESHOP_TEST_STRIPE_REAL==='yes'){
  const realStripeProducts=['qa-real-stripe-refund','qa-real-stripe-dispute','qa-real-stripe-delivery','qa-real-stripe-declined'];
  for(const product of realStripeProducts)await taxonomyChange(founder,'product','save',
   {...data,id:product,title:'Dedicated real-provider sandbox fixture',sku:product,status:'active',stock:10,brandId:null,sellerId:fresh.id});
  const {assertRealStripeSandbox}=await import('./stripe-real-sandbox-qa.mjs');
  await assertRealStripeSandbox({root,publicPool,providerPool:owners,buyer:other,seller:buyer,
   outsider:await publicAuth.login({email:catalog.user.email,password}),founder,products:realStripeProducts});
 }


 console.log('PASS founder stock verification: private status, cross-origin rejection and stale offer guard.');

 console.log('PASS GEL cutover: unchanged amounts, untouched EUR, existing GBP snapshots & quotes, true GEL deliveries, new founder and seller listings/quotes');
 }
 {
 const rootId='qa-launch-root',leafId='qa-launch-leaf',stagedId='qa-hidden-listing';
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,NULL,$1,'Future catalog fixture','brand-bags.png',0,false),($2,$1,$1,'Future leaf','brand-bags.png',0,true)",[rootId,leafId]);
 const releasePath='/api/v1/admin/release-readiness?userId='+founder.user.id;
 await req(releasePath,null,undefined,false,403);
 await req(releasePath,buyer,undefined,false,403);
 await req('/api/v1/admin/release-readiness?userId='+buyer.user.id,founder,undefined,false,409);
 await req(releasePath,founder,{},false,400);
 const {assertFounderCommerceHealth}=await import('./founder-commerce-health-db.mjs');
 await assertFounderCommerceHealth({root,req,founder,buyer,publicPool,storeId:fresh.id});
 const release=await req(releasePath,founder);
 assert.equal(release.recovery,'production_backup_not_verified');
 assert.ok(Number.isInteger(release.catalog.availableListings));
 assert.equal(release.checkout.hasPickupAgreementSchema,true);
 assert.equal(release.checkout.hasReturnEvidenceSchema,true);
 const readyPath='/api/v1/admin/category-readiness?userId='+founder.user.id;
 await req(readyPath,null,undefined,false,403);
 await req(readyPath,catalog,undefined,false,403);
 await req('/api/v1/admin/category-readiness?userId='+buyer.user.id,founder,undefined,false,409);
 await req(adm,founder,{userId:founder.user.id,entity:'category',action:'save',data:{id:rootId,title:'Future catalog fixture',enabled:true}},false,409);
 const listingInput={id:stagedId,title:'Verified ready item',sku:'qa-hidden-listing',price:12.25,stock:5,categoryId:leafId,brandId:null,sellerId:fresh.id,image:'brand-bags.png',status:'active'};
 const changeListing=(actor,data,status=200)=>req(adm,actor,{userId:actor.user.id,entity:'product',action:'save',data},false,status);
 await changeListing(founder,listingInput,400);
 await changeListing(catalog,{...listingInput,stageHiddenRoot:true},403);
 await changeListing(founder,{...listingInput,stageHiddenRoot:true});
 assert.equal((await req('/data.json')).products.some(p=>p.id===stagedId),false);
 assert.deepEqual(await req('/api/v1/marketplace/delivery-cities?productId='+stagedId),{cities:[]});
 const preview=(await req(readyPath,founder)).categories.find(x=>x.id===rootId);
 assert.equal(preview.enabled,false);assert.equal(preview.count,1);
 const publish={categoryId:rootId,previewToken:preview.previewToken,confirm:true};
 await req(readyPath,founder,publish,true,403);
 await req(readyPath,founder,{...publish,confirm:false},false,400);
 assert.deepEqual((await req(readyPath,founder,publish)).category,{id:rootId,title:'Future catalog fixture',enabled:true,count:1});
 assert.ok((await req('/data.json')).products.some(p=>p.id===stagedId));
 console.log('PASS category readiness: founder stages hidden listing, no public leak and direct enable blocked; only confirmed ready root is published.');
 }
 await assertGroupedPurchase({root,req,strictReq,chats,buyer:other,seller:buyer,outsider:await publicAuth.login({email:catalog.user.email,password}),founder,storeId:fresh.id,orderRoute:ship,mediaHash:imageHash,baseUrl:'http://'+allow[0]});
 await assertOfferCoupons({root,req:strictReq,chats,buyer:other,seller:buyer,outsider:await publicAuth.login({email:catalog.user.email,password}),founder,storeId:fresh.id});
 await assertPurchaseStoreCredit({root,req:strictReq,chats,buyer:other,seller:buyer,outsider:await publicAuth.login({email:catalog.user.email,password}),founder,storeId:fresh.id});
 {
 const mailbox='application-queue-fixture@example.invalid';
 await publicAuth.register({email:mailbox,name:'Application Queue Fixture',password});
 const applying=await publicAuth.login({email:mailbox,password});
 const {store}=await req(form,applying,{userId:applying.user.id,name:'Application Queue Fixture'},false,201);
 const rejection={id:store.id,status:'rejected',userId:ownerId,rejectionReason:'Please add a description <literal>'};
 await req(storeInbox,founder,{...rejection,rejectionReason:'  '},false,400);
 await req(storeInbox,founder,rejection,true,403);
 await req(storeInbox,applying,{...rejection,userId:applying.user.id},false,403);
 assert.equal((await req(sellerStatus,applying)).store.status,'pending');
 assert.equal((await req(storeInbox,founder,rejection)).application.rejection_reason,rejection.rejectionReason);
 assert.equal((await req(storeInbox,founder,rejection)).application.rejection_reason,rejection.rejectionReason);
 await req(storeInbox,founder,{...rejection,rejectionReason:'Changed'},false,409);
 assert.equal((await req(storeInbox+'?status=rejected',founder)).applications.find(x=>x.id===store.id).rejection_reason,rejection.rejectionReason);
 assert.equal((await req(sellerStatus,applying)).store.rejectionReason,rejection.rejectionReason);
 assert.equal((await req(form+'?userId='+applying.user.id,applying)).store.rejectionReason,rejection.rejectionReason);
 assert.equal((await req(sellerStatus,buyer)).store.rejectionReason,undefined);
 assert.ok(!(await req(market)).stores.some(x=>x.id===store.id));
 assert.equal((await publicPool.query('SELECT rejection_reason FROM shop.store_application_decisions WHERE store_id=$1',[store.id])).rowCount,0);
 assert.equal((await owners.query('SELECT rejection_reason FROM shop.store_application_decisions WHERE store_id=$1',[store.id])).rowCount,0);
 const categoryOnly=(await req(taxS,buyer,{action:'create',parentId:'qa-root',segments:['Queue category fixture'],brand:''})).requests[0];
 const brandOnly=(await req(taxS,buyer,{action:'create',parentId:'qa-root',segments:[],brand:'Queue brand fixture'})).requests.find(x=>x.brand==='Queue brand fixture');
 const combined=(await req(taxS,buyer,{action:'create',parentId:'qa-root',segments:['Queue combined fixture'],brand:'Queue combined fixture'})).requests.find(x=>x.brand==='Queue combined fixture');
 const pagedTax=taxA+'?queueStatus=pending&queueKind=';
 assert.deepEqual((await req(pagedTax+'category',founder)).requests.map(x=>x.id).sort(),[categoryOnly.id,combined.id].sort());
 assert.deepEqual((await req(pagedTax+'brand',founder)).requests.map(x=>x.id).sort(),[brandOnly.id,combined.id].sort());
 assert.deepEqual((await req(pagedTax+'brand&queueOffset=2',founder)).requests,[]);
 assert.equal((await req(pagedTax+'brand&queueOffset=2',founder)).total,2);
 await req(pagedTax+'brand',buyer,undefined,false,403);
 await req(pagedTax+'invalid',founder,undefined,false,400);
 await assert.rejects(publicPool.query("SELECT shop.founder_taxonomy_queue($1,'pending','all',30,0)",[ownerId]),{code:'42501'});
 await req(taxA,founder,{action:'review',id:categoryOnly.id,status:'rejected'},false,400);
 const categoryReason='Please use the existing item <literal>';
 await req(taxA,founder,{action:'review',id:categoryOnly.id,status:'rejected',note:categoryReason});
 assert.equal((await req(taxA+'?queueStatus=rejected&queueKind=category',founder)).requests.find(x=>x.id===categoryOnly.id).reviewNote,categoryReason);
 assert.equal((await req(taxS,buyer)).requests.find(x=>x.id===categoryOnly.id).reviewNote,categoryReason);
 assert.ok(!(await req(taxS,founder)).requests.some(x=>x.id===categoryOnly.id));
 console.log('PASS founder application queue: private rejection reasons, store transitions, taxonomy kind/status pagination and applicant scope.');
 }
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 await assertSellerListingTools({root,req,sellerCatalog,buyer,other,publicPool,owners,listing,leaf:'qa-move-brand',media:ownImage});
 await assertPurchasePickup({req,root,pool:publicPool,chats,buyer:other,seller:buyer,founder,outsider:await publicAuth.login({email:catalog.user.email,password}),unapproved:await publicAuth.login({email:'application-queue-fixture@example.invalid',password}),thread:sellerFlow});
 await assertFounderCatalogOps({root,req,founder,buyer,publicPool});
 await assertFounderCatalogSafety({root,req,founder,buyer,publicPool});
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 await assertPrivateMediaObjects({root,req,founder,buyer,other,baseUrl:'http://'+allow[0]});
 await assertSellerRevisions({root,req,sellerCatalog,buyer,other,publicPool,listing,leaf:'qa-move-brand',photo:moreImages[5],foreign:otherImage.path,assetGet:imgGet});
 await assertFounderGrowthInsights({root,req,founder,buyer:other,seller:buyer,owners,publicPool,chats,storeId:fresh.id});
 await assertStorefrontCommunity({root,req,founder,buyer:other,seller:buyer,publicPool,store:fresh.id});
 await assertFounderPromotions({root,req,founder,buyer,publicPool,storeId:fresh.id});
 await assertShippingLifecycle({root,req,pool:publicPool,chats,buyer:other,seller:buyer,founder,thread:sellerFlow});
 {
 const endpoint='/api/v1/seller/operations';
 await req(endpoint,null,undefined,false,401);
 const desk=who=>req(endpoint+'?userId='+who.user.id,who);
 const put=(who,value,expected=200)=>req(endpoint,who,{userId:who.user.id,...value},false,expected);
 assert.ok((await desk(buyer)).workspace.products.length>0);
 const staffEmail='pack-staff-fixture@example.invalid';
 await ordinary.register({email:staffEmail,name:'Packing role QA',password});
 const routedStaff=await publicAuth.login({email:staffEmail,password});
 await put(buyer,{action:'add_staff',id:routedStaff.user.id});
 assert.equal((await desk(routedStaff)).workspace,null);
 assert.ok((await desk(routedStaff)).manifest.orders.some(x=>x.id===sellerFlow.id));
 await put(routedStaff,{action:'set_stock_settings',id,threshold:3,barcode:'TEST-2'},403);
 await put(routedStaff,{action:'mark_packed',id:sellerFlow.id,packed:true});
 assert.equal((await desk(routedStaff)).manifest.orders.find(x=>x.id===sellerFlow.id).packed,true);
 assert.equal((await root.query("SELECT milestone FROM shop.purchase_chat_threads WHERE id=$1",[sellerFlow.id])).rows[0].milestone,'paid');
 await put(buyer,{action:'remove_staff',id:routedStaff.user.id});
 assert.deepEqual((await desk(routedStaff)).manifest.orders,[]);
 console.log('PASS seller workspace scope, internal packing and staff revocation in the integrated release.');
 }
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const growthOutsiderEmail='marketplace-growth-outsider@example.invalid';
 await ordinary.register({email:growthOutsiderEmail,name:'Growth fixture outsider',password});
 const growthOutsider=await publicAuth.login({email:growthOutsiderEmail,password});
 await assertMarketplaceGrowth({root,req,founder,buyer:other,seller:buyer,outsider:growthOutsider,publicPool,store:fresh.id,baseUrl:'http://'+allow[0]});
 console.log('PASS: real PostgreSQL public role checks, profile isolation, catalog/demo filtering, session-only founder access and scoped role changes, and isolated quote → order → test payment → delivery → refund.');
} finally {
 if(server)await new Promise(r=>server.close(r));
 if(strictServer)await new Promise(r=>strictServer.close(r));
 await Promise.all([root.end(),publicPool.end(),owners.end()]);
}
