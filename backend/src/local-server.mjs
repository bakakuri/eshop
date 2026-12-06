import {storefrontRehearsal,rehearsalOrigin} from '../cloud/storefront-rehearsal.mjs';
import {businessLogistics} from '../cloud/business-logistics.mjs';
import {businessB2B} from '../cloud/business-b2b.mjs';
import {businessRewards} from '../cloud/business-rewards.mjs';
import {businessFinance} from '../cloud/business-finance.mjs';
import {businessReporting} from '../cloud/business-reporting.mjs';
import {storeRewards} from '../cloud/store-rewards.mjs';
import {demoPayment} from '../cloud/demo-payment.mjs';
import {demoCommerce} from '../cloud/demo-commerce.mjs';
import {localCommerce} from '../cloud/local-commerce.mjs';
import {stripeStoreRewards} from '../cloud/stripe-store-rewards.mjs';
import {stripeOrderFinance} from '../cloud/stripe-order-finance.mjs';
import {stripeOrderDocument,stripeOrderDocumentHeaders} from '../cloud/stripe-order-documents.mjs';
import {createStripeCheckout} from '../cloud/stripe-checkout.mjs';
import {createStripeOrderStore} from '../cloud/stripe-order-store.mjs';
import {createStripeOrderService} from '../cloud/stripe-order-service.mjs';
import {createStripeAftercare} from '../cloud/stripe-aftercare.mjs';
import {createStripeReconciler} from '../cloud/stripe-reconciler.mjs';
import {demoOrderNotices} from '../cloud/demo-order-notices.mjs';
import {demoProductReviews} from '../cloud/demo-product-reviews.mjs';
import {safeFailureEvent} from '../cloud/safe-failure-events.mjs';
import {sellerHours,sellerOperations,sellerReplies} from '../cloud/seller-operations.mjs';
import {mediaObjectAdapter,mediaObjectColumns,readMediaObject} from '../cloud/private-media-objects.mjs';
import {isStorefrontRendition,storefrontMediaRendition} from '../cloud/storefront-media-renditions.mjs';
import {founderCatalogOps} from '../cloud/founder-catalog-ops.mjs';
import {founderStockVerification,founderStockVerificationSnapshot} from '../cloud/founder-stock-verification.mjs';
import {founderCategoryReadiness} from '../cloud/category-readiness.mjs';
import {founderReleaseReadiness} from '../cloud/founder-release-readiness.mjs';
import {searchToolsQuery,storefrontSearchTools} from '../cloud/storefront-search.mjs';
import {founderToday,founderChangeHistory,founderRollbackBanner} from '../cloud/admin-today-history.mjs';
import {signalsQuery,storefrontSignals} from '../cloud/storefront-signals.mjs';
import {storefrontSellerTrust} from '../cloud/public-seller-trust.mjs';
import {cityDeliveryQuote,cityDeliveryDestinations,storeDeliveryRates} from '../cloud/city-delivery.mjs';
import {readCatalogTaxonomy} from '../cloud/catalog-taxonomy.mjs';
import {taxonomyRequests} from '../cloud/taxonomy-requests.mjs';
import {sellerOffers,sellerOffersAdmin} from '../cloud/seller-offers.mjs';
import {checkSellerCatalogInput,founderSellerMediaPreview,publicSellerMediaCondition,sellerCatalogRate} from '../cloud/seller-catalog.mjs';
import {purchasePickup} from '../cloud/purchase-pickup.mjs';
import {purchaseShippingLifecycle} from '../cloud/purchase-shipping-lifecycle.mjs';
import {purchaseAftercare} from '../cloud/purchase-aftercare.mjs';
import {purchaseChats,purchaseChatMedia,deliveredPurchaseChats} from '../cloud/purchase-chats.mjs';
import {purchaseWorklists} from '../cloud/purchase-worklists.mjs';
import {engagementQuery,storefrontEngagement,reviewComplaints} from '../cloud/storefront-engagement.mjs';
import {marketplaceGrowth} from '../cloud/marketplace-growth.mjs';
import {storefrontProductGuides,founderProductGuides} from '../cloud/product-guides.mjs';
import {storefrontCommunity} from '../cloud/storefront-community.mjs';
import {wishlistCollections} from '../cloud/wishlist-collections.mjs';
import {decoratePublicCatalog} from '../cloud/catalog-decoration.mjs';
import {recordCatalogView} from '../cloud/catalog-popularity.mjs';
import {publicCatalogProduct} from '../cloud/public-catalog.mjs';
import {accountPage} from '../cloud/public-account-pages.mjs';
import {profilePage} from '../cloud/profile-page.mjs';
import {storeApplication} from '../cloud/store-application.mjs';
import {publicOrderAvailability,sellerOrderPause} from '../cloud/seller-order-pause.mjs';
import {founderStoreInbox} from '../cloud/founder-store-inbox.mjs';
import {helpdesk} from '../cloud/helpdesk.mjs';
import {bannerAdmin,storefrontBanners} from '../cloud/banners.mjs';
import {founderPromotions,storefrontCollection} from '../cloud/founder-promotions.mjs';
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,sep,extname} from 'node:path';
import {createPool} from './db.mjs';
import {createApi} from './server.mjs';
import {localAuth} from './local-auth.mjs';
import {publicRouteAllowed} from '../cloud/public-route-allowlist.mjs';
import {assignOwnerRole} from '../cloud/owner-roles.mjs';
import {founderGrowthInsights,recordProductOpen} from '../cloud/founder-growth-insights.mjs';
import {publicAuthGuard} from '../cloud/public-auth-guard.mjs';
import {accountCommerce} from './account-commerce.mjs';
import {localOrders} from './local-orders.mjs';
import {localAnalytics} from './local-analytics.mjs';
import {localB2B} from './local-b2b.mjs';
import {localCommunication} from './local-communication.mjs';
import {attachCommunicationSocket} from './local-communication-ws.mjs';
import {localMarketing} from './local-marketing.mjs';
import {localLogistics} from './local-logistics.mjs';
import {localFinance} from './local-finance.mjs';
import {localMarketplace} from './local-marketplace.mjs';
import {localAdmin} from './local-admin.mjs';
import {liveProducts} from './product-options.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const allowed=new Set(['admin-command-center.js','seller-command-center.js','command-centers.css','stripe-order-finance-ui.js','stripe-store-rewards-ui.js','checkout-flow.js','checkout-flow.css','review-votes-ui.js','review-votes.css','review-complaints-ui.js','review-complaints.css','purchase-aftercare-ui.js','purchase-aftercare.css','storefront-community.js','storefront-community.css','founder-growth-insights-ui.js','founder-growth-insights.css','seller-live-revision-ui.js','founder-promotions-ui.js','founder-promotions.css','founder-catalog-ops-ui.js','founder-catalog-ops.css','seller-import.css','seller-import-ui.js','category-readiness-ui.js','admin-today-history.js','storefront-search.css','storefront-search.js','catalog-upgrades.css','seller-trust.css','storefront-signals.css','catalog-upgrades.js','city-delivery-ui.js','seller-trust-ui.js','storefront-signals.js','purchase-worklists-ui.js','purchase-worklists.css','storefront-engagement.js','storefront-engagement.css','seller-offers.css','seller-offers-ui.js','seller-taxonomy.css','seller-taxonomy-ui.js','clean-storefront.js','clean-storefront.css','index.html','styles.css','account-panels.css','catalog-filters.css','mobile-nav.css','homepage-categories.css','admin-inbox.css','purchase-chat.css','purchase-chat-ui.js','seller-catalog.css','support-desk.css','support-desk.js','public-account-ui.js','app.js','variant-engine.js','studio-media.js','admin-studio.js','commerce-catalog.js','commerce-taxonomy-seed.js','commerce-tree-core.js','commerce-tree-ui.js','commerce-banners.js','manifest.webmanifest','sw.js','local-auth-ui.js','local-admin-ui.js','local-seller-ui.js','local-finance-ui.js','local-logistics-ui.js','local-marketing-ui.js','local-communication-ui.js','local-b2b-ui.js','local-analytics-ui.js','seller-operations-ui.js','seller-operations.css']);
for(const file of ['marketplace-growth-ui.js','marketplace-growth.css','offline-catalog.js','offline-catalog.html'])allowed.add(file);
// Public and localhost entry assets are allowlisted explicitly, never all repository files.
for(const file of ['business-b2b-ui.js', 'business-finance-ui.js', 'business-logistics-ui.js', 'business-logistics.css', 'business-reporting-ui.js', 'business-rewards-ui.js', 'business-tools-ui.js', 'business-tools.css', 'demo-cart-refresh.css', 'demo-commerce-ui.js', 'demo-commerce.css', 'demo-order-notices.css', 'demo-order-notices.js', 'demo-payment-ui.js', 'demo-product-reviews.css', 'demo-product-reviews.js', 'product-detail.css', 'product-guides.css', 'product-guides.js', 'purchase-fulfillment-ui.js', 'purchase-fulfillment.css', 'purchase-shipping-lifecycle-ui.js', 'seller-order-pause-ui.js', 'store-rewards-ui.js', 'store-rewards.css', 'storefront-accessibility.css', 'storefront-accessibility.js', 'pilot-info.js', 'pilot-info.css'])allowed.add(file);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
const cookie='eshop_local_session';
const privateResponse={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','Vary':'Cookie'};
function json(res,status,body,headers={}){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(body));
}
async function readJson(req,limit=8192){
 if((req.headers['content-type']||'').split(';')[0]!=='application/json')throw Object.assign(Error('json_required'),{status:415});
 if(req.body!==undefined){const raw=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):JSON.stringify(req.body);if(Buffer.byteLength(raw)>limit)throw Object.assign(Error('body_too_large'),{status:413});try{const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b;}catch{throw Object.assign(Error('invalid_json'),{status:400});}}
 let n=0,parts=[];for await(const chunk of req){n+=chunk.length;if(n>limit)throw Object.assign(Error('body_too_large'),{status:413});parts.push(chunk);}
 try{const b=JSON.parse(Buffer.concat(parts));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b;}catch{throw Object.assign(Error('invalid_json'),{status:400});}
}
async function readStripePayload(req){
 const bad=()=>Object.assign(Error('stripe_raw_body_required'),{status:400});
 if((req.headers['content-type']||'').split(';')[0]!=='application/json')throw bad();
 if(typeof req.body==='string'||Buffer.isBuffer(req.body)){
  const raw=Buffer.from(req.body);if(raw.length>262144)throw bad();return raw;
 }
 if(req.body!==undefined)throw bad(); // Never verify a reconstructed JSON body.
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>262144)throw bad();chunks.push(chunk);}
 return Buffer.concat(chunks);
}
function allowedRequestQuery(search,transport,fields){
 const out=new URLSearchParams();
 for(const key of fields){
  const values=search.getAll(key);
  if(transport&&typeof transport==='object'&&Object.hasOwn(transport,key)){
   const raw=transport[key];
   if(typeof raw==='string')values.push(raw);
   else if(Array.isArray(raw)&&raw.every(v=>typeof v==='string'))values.push(...raw);
   else if(raw!==undefined)throw Object.assign(Error('invalid_query'),{status:400});
  }
  const unique=[...new Set(values)];
  if(unique.length>1)throw Object.assign(Error('invalid_query'),{status:400});
  if(unique.length)out.set(key,unique[0]);
 }
 return out;
}
export function createLocalServer(pool,{cloud=false,hosts=[],publicCloud=false,ownerPool=null,requireOrderTerms=publicCloud,allowLegacyOrderCreation=false,stripeCheckout=null,stripeOrdersOnly=Boolean(stripeCheckout),trialConfiguration=null}={}){
 if(stripeCheckout&&(!publicCloud||!stripeCheckout.provider||stripeCheckout.provider.mode!=='sandbox'||!ownerPool))
  throw Error('Only isolated Stripe sandbox checkout is enabled in this phase.');
 const stripe=state=>createStripeOrderService({provider:stripeCheckout.provider,
   store:createStripeOrderStore({publicPool:pool,providerPool:ownerPool}),origin:stripeCheckout.origin||state});
 const stripeCare=stripeCheckout?createStripeAftercare({provider:stripeCheckout.provider,providerPool:ownerPool}):null;
 const guard=publicCloud?publicAuthGuard(pool,process.env):null;
 const ownerAdmin=publicCloud&&ownerPool?localAdmin(ownerPool,{mediaMaxBytes:2900000,hostedSellerMedia:true}):null;
 const ownerStoreInbox=publicCloud&&ownerPool?founderStoreInbox(ownerPool):null;
 const ownerBanners=publicCloud&&ownerPool?bannerAdmin(ownerPool):null,publicBanners=publicCloud?storefrontBanners(pool):null;
 const auth=localAuth(pool,{publicCloud}),commerce=accountCommerce(pool,{publicCloud}),orders=localOrders(pool,{publicCloud}),admin=localAdmin(pool,{mediaMaxBytes:cloud?2900000:8388608}),marketplace=localMarketplace(pool,{publicCloud}),finance=localFinance(pool),logistics=localLogistics(pool),marketing=localMarketing(pool),communication=localCommunication(pool),b2b=localB2B(pool),analytics=localAnalytics(pool),api=createApi(pool,{local:true,publicCloud}).listeners('request')[0];
 const trial=trialConfiguration&&publicCloud&&ownerPool&&!stripeCheckout?storefrontRehearsal(pool,ownerPool,trialConfiguration):null;
 let trialReadyUntil=0;
 const trialReadOnly=trialConfiguration?.readOnly===true;
 const trialAvailable=async origin=>{
  if(!trial||origin!==(trialConfiguration.origin||rehearsalOrigin))return false;
  if(Date.now()>trialReadyUntil){
   if(!await trial.ready())return false;
   trialReadyUntil=Date.now()+60_000;
  }
  return true;
 };
 const server=createServer(async(req,res)=>{
  const host=req.headers.host||'';
  if(cloud?!hosts.includes(host):!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))return json(res,403,{error:'host_not_allowed'});
  const origin=(cloud?'https://':'http://')+host;
  let traceArea;
  try{
   const url=new URL(req.url,'http://'+host),path=url.pathname;
   // Healthy means the database responded. No secrets, records or payment-provider status are returned.
   if(path==='/api/v1/storefront/status'){
    const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'};
    if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, HEAD'});
    let ok=false;
    try{const check=await pool.query({text:'SELECT 1 AS ok',query_timeout:2500});ok=check.rows[0]?.ok===1;}catch{}
    res.writeHead(ok?200:503,headers);
    return res.end(req.method==='HEAD'?undefined:JSON.stringify({status:ok?'ok':'unavailable',mode:publicCloud?'public-demo':'local'}));
   }
   if(publicCloud&&path==='/api/v1/collections'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    return json(res,200,await storefrontCollection(pool,allowedRequestQuery(url.searchParams,req.query,['slug'])),{'Cache-Control':'no-store'});
   }
   if(publicCloud&&path==='/api/v1/admin/promotions'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    return json(res,200,await founderPromotions(ownerPool,user.id,req.method==='POST'?await readJson(req,12000):null),privateResponse);
   }
   if(publicBanners&&path==='/api/v1/banners')return req.method==='GET'?json(res,200,await publicBanners()):json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
   if(publicCloud&&['/api/v1/admin','/api/v1/admin/status','/api/v1/admin/banners','/api/v1/admin/store-applications','/api/v1/admin/store-applications/count'].includes(path)){
    const findCookie=(key)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='))?.slice(key.length+1);
    const token=findCookie(cookie), user=await auth.me(token);
    if(path==='/api/v1/admin'&&['catalog_manager','order_manager'].includes(user?.assignedRole)){
     if(!ownerAdmin)return json(res,503,{error:'staff_admin_not_configured'});
     if(req.method!=='GET'&&(req.method!=='POST'||req.headers.origin!==origin))return json(res,403,{error:'same_origin_required'});
     if(req.method==='GET'){
      if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});
      return json(res,200,await ownerAdmin.get(user.id,user.assignedRole));
     }
     const body=await readJson(req,user.assignedRole==='order_manager'?8192:4*1024*1024);
     if(!body||body.userId!==user.id)return json(res,409,{error:'account_changed'});
     if(stripeOrdersOnly&&body.entity==='order')return json(res,409,{error:'stripe_provider_required'},privateResponse);
     return json(res,200,await ownerAdmin.change(user.id,body,false,user.assignedRole));
    }
    if(!user?.founder)return json(res,403,{error:'founder_required'});
    const enabled=!!ownerAdmin;
    if(path.endsWith('/status'))return req.method==='GET'?json(res,200,{enabled}):json(res,405,{error:'method_not_allowed'});
    if(!enabled)return json(res,503,{error:'owner_admin_not_configured'});
    if(path==='/api/v1/admin/banners'){
     if(req.method==='GET')return json(res,200,await ownerBanners.get(user.id));
     if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST'});
     if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
     const body=await readJson(req,8192);
     if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
     return json(res,200,await ownerBanners.change(user.id,body));
    }
    if(path==='/api/v1/admin/store-applications'){
     if(req.method==='GET')return json(res,200,await ownerStoreInbox.list(user.id,url.searchParams),privateResponse);
     if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST'});
     if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
     const body=await readJson(req,4096);
     if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
     return json(res,200,await ownerStoreInbox.review(user.id,body),privateResponse);
    }
    if(path==='/api/v1/admin/store-applications/count'){
     if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
     return json(res,200,{pending:await ownerAdmin.pendingStoreCount(user.id)},privateResponse);
    }
    // Normal authenticated founder session, checked server-side for every request.
    if(req.method!=='GET'&&(req.method!=='POST'||req.headers.origin!==origin))return json(res,403,{error:'same_origin_required'});
    if(req.method==='GET'){
     if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});
     return json(res,200,await ownerAdmin.get(user.id,'admin'));
    }
    const body=await readJson(req,4*1024*1024);
    if(!body||body.userId!==user.id)return json(res,409,{error:'account_changed'});
    if(body.entity==='user'&&body.action==='assign-role'){
     await assignOwnerRole(ownerPool,user.id,body.data);
     return json(res,200,await ownerAdmin.get(user.id,'admin'));
    }
    if(stripeOrdersOnly&&body.entity==='order')return json(res,409,{error:'stripe_provider_required'},privateResponse);
    return json(res,200,await ownerAdmin.change(user.id,body,false,'admin'));
   }
   if(publicCloud&&['/api/v1/account/support','/api/v1/admin/support'].includes(path)){
    const staff=path==='/api/v1/admin/support';
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(staff&&!user.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(staff&&!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const service=helpdesk(staff?ownerPool:pool,staff?'founder':'customer');
    if(req.method==='GET'){
     const id=url.searchParams.get('id');if(id==='')return json(res,400,{error:'invalid_support_ticket'},privateResponse);
     return json(res,200,await service.get(user.id,{id,archive:url.searchParams.get('archive')==='1'}),privateResponse);
    }
    const body=await readJson(req,12288);
    if(!body||typeof body!=='object'||Array.isArray(body))return json(res,400,{error:'invalid_support_action'},privateResponse);
    if(body.userId!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,body.action==='create'?201:200,await service.change(user.id,body),privateResponse);
   }
   if(publicCloud&&['/api/v1/seller/taxonomy-requests','/api/v1/admin/taxonomy-requests','/api/v1/seller/offers','/api/v1/admin/seller-offers'].includes(path)){
    const adminPath=path.startsWith('/api/v1/admin/'),offerPath=path.endsWith('/offers')||path.endsWith('/seller-offers');
    const write=!(offerPath&&!adminPath);
    if(req.method!=='GET'&&(req.method!=='POST'||!write))return json(res,405,{error:'method_not_allowed'},{Allow:write?'GET, POST':'GET',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(adminPath&&!user.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'seller_catalog_unavailable'},privateResponse);
    const scope=adminPath?'founder':'seller';
    const body=req.method==='POST'?await readJson(req,8192):null;
    const service=offerPath?(adminPath?sellerOffersAdmin(ownerPool):sellerOffers(ownerPool)):taxonomyRequests(ownerPool);
    // Browser identity comes exclusively from the validated session, never from request data.
    const result=offerPath?(body?await service.change(user.id,body):await service.get(user.id)):
     (body?await service.change(user.id,scope,body):await service.get(user.id,scope,url.searchParams));
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/wishlist-collections'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    if(!user)return json(res,401,{error:'wishlist_unauthorized'},privateResponse);
    const expected=allowedRequestQuery(url.searchParams,req.query,['userId']).get('userId');
    if(expected&&expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const body=req.method==='POST'?await readJson(req,1024):null;
    return json(res,200,await wishlistCollections(pool,user,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/growth'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['view','product','status','after']);
    const body=req.method==='POST'?await readJson(req,2048):null;
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    if(body?.action==='track_open')await guard('growth-open',req.headers);
    const user=body?.action==='track_open'||q.get('view')==='showcases'||q.get('view')==='threshold'?null:await auth.me(token);
    const result=await marketplaceGrowth(pool,user,q,body);
    if(q.get('view')==='export'){
     res.writeHead(200,{...privateResponse,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="easyshop-catalog.csv"','X-Content-Type-Options':'nosniff',...(result.next?{'X-EasyShop-Next-Cursor':result.next}:{})});
     return res.end(result.content);
    }
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/community'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    const body=req.method==='POST'?await readJson(req,2200):null;
    const q=allowedRequestQuery(url.searchParams,req.query,['view','product','store']);
    return json(res,200,await storefrontCommunity(pool,user,q,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/marketplace/order-availability'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET',...privateResponse});
    return json(res,200,await publicOrderAvailability(pool,allowedRequestQuery(url.searchParams,req.query,['store'])),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/seller/order-pause'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=req.method==='POST'?await readJson(req,512):null;
    if(req.method==='POST'&&body===null)return json(res,400,{error:'invalid_pause_request'},privateResponse);
    return json(res,200,await sellerOrderPause(pool,user.id,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/seller/status'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET',...privateResponse});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const expected=url.searchParams.get('userId');
    if(expected&&expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const {store}=await storeApplication(pool,user.id);
    return json(res,200,{store},privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/store-application'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST'});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const body=req.method==='POST'?await readJson(req,4096):null;
    if((req.method==='POST'?body?.userId:url.searchParams.get('userId'))!==user.id)return json(res,409,{error:'account_changed'});
    if(req.method==='POST')await guard('store-apply',req.headers,user.id);
    const {store,created}=await storeApplication(pool,user.id,body);
    return json(res,created?201:200,{store},privateResponse);
   }
   if(path==='/api/v1/account/profile'){
    if(req.method!=='GET'&&(req.method!=='POST'||req.headers.origin!==origin))return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const body=req.method==='POST'?await readJson(req,1024):null;
    if((req.method==='POST'?body?.userId:url.searchParams.get('userId'))!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await profilePage(pool,user,body));
   }
   const accountPageName=publicCloud&&{'/api/v1/account/addresses':'addresses','/api/v1/account/notifications':'notifications'}[path];
   if(accountPageName){
    if(req.method!=='GET'&&(req.method!=='POST'||req.headers.origin!==origin))return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const body=req.method==='POST'?await readJson(req,4096):null;
    if(req.method==='POST'&&(!body||Array.isArray(body)||typeof body!=='object'))return json(res,400,{error:'invalid_action'});
    const expected=body?.userId??url.searchParams.get('userId');
    if(expected!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await accountPage(pool,user.id,accountPageName,body,{countOnly:req.method==='GET'&&url.searchParams.get('count')==='1'}),privateResponse);
   }
   if(publicCloud&&['/api/v1/seller/operations','/api/v1/seller/reply-templates','/api/v1/storefront/seller-hours'].includes(path)){
    const ops=path==='/api/v1/seller/operations';
    if(req.method!=='GET'&&(!ops||req.method!=='POST'))return json(res,405,{error:'method_not_allowed'},{Allow:ops?'GET, POST':'GET',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'seller_ops_unavailable'},privateResponse);
    if(path==='/api/v1/storefront/seller-hours'){
     const key=allowedRequestQuery(url.searchParams,req.query,['storeId']).get('storeId');
     return json(res,200,await sellerHours(ownerPool,key),privateResponse);
    }
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=req.method==='POST'?await readJson(req,22000):null;
    const expected=body?.userId??allowedRequestQuery(url.searchParams,req.query,['userId']).get('userId');
    if(expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    if(ops&&body)await sellerCatalogRate(pool,'operations:'+user.id,'write');
    return json(res,200,ops?await sellerOperations(ownerPool,user.id,body):await sellerReplies(ownerPool,user.id),privateResponse);
   }
   if(publicCloud&&['/api/v1/seller/catalog','/api/v1/seller/catalog/media','/api/v1/admin/seller-media'].includes(path)){
    const isCatalog=path==='/api/v1/seller/catalog',founderPreview=path==='/api/v1/admin/seller-media';
    if(req.method!=='GET'&&(!isCatalog||req.method!=='POST'))return json(res,405,{error:'method_not_allowed'},{Allow:isCatalog?'GET, POST':'GET'});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(founderPreview&&!user.founder)return json(res,403,{error:'founder_required'});
    if(!ownerAdmin)return json(res,503,{error:'seller_catalog_unavailable'});
    const body=req.method==='POST'?checkSellerCatalogInput(await readJson(req,4*1024*1024)):null;
    const expected=isCatalog?allowedRequestQuery(url.searchParams,req.query,['userId']).get('userId'):null;
    if(expected!==null&&expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    if(body?.entity==='media'&&body?.action==='upload')traceArea='upload';
    await sellerCatalogRate(pool,user.id,body?(body.entity==='seller-import'?(body.action==='preview'?'importPreview':'importCreate'):['draft','revision'].includes(body.entity)?'draft':body.entity==='media'&&body.action==='upload'?'upload':'write'):(isCatalog?'read':'preview'));
    if(!isCatalog){
     const hash=url.searchParams.get('hash');
     const data=founderPreview?await founderSellerMediaPreview(ownerPool,user.id,hash):await ownerAdmin.sellerMedia(user.id,hash);
     res.writeHead(200,{'Content-Type':'image/png','Content-Length':data.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
     return res.end(data);
    }
    return json(res,200,body?await ownerAdmin.sellerCatalogChange(user.id,body):await ownerAdmin.sellerCatalog(user.id),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/seller-trust'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    return json(res,200,await storefrontSellerTrust(pool,allowedRequestQuery(url.searchParams,req.query,['productId'])));
   }
   if(publicCloud&&path==='/api/v1/storefront/product-guides'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    if(url.searchParams.getAll('productId').length!==1)return json(res,400,{error:'invalid_product'});
    return json(res,200,await storefrontProductGuides(pool,url.searchParams.get('productId')),{ 'Cache-Control':'public, max-age=30' });
   }
   if(publicCloud&&path==='/api/v1/admin/product-guides'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const body=req.method==='POST'?await readJson(req,12000):null;
    const expected=req.method==='POST'?body?.userId:url.searchParams.get('userId');
    if(expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await founderProductGuides(ownerPool,user.id,url.searchParams,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/marketplace/delivery-cities'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    return json(res,200,await cityDeliveryDestinations(pool,allowedRequestQuery(url.searchParams,req.query,['productId'])));
   }
   if(publicCloud&&path==='/api/v1/marketplace/delivery-quote'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    return json(res,200,await cityDeliveryQuote(pool,allowedRequestQuery(url.searchParams,req.query,['productId','country','city'])));
   }
   if(publicCloud&&path==='/api/v1/seller/delivery-rates'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=raw?await auth.me(raw):null;
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'delivery_unavailable'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['storeId','userId']);
    if(q.has('userId')&&q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const body=req.method==='POST'?await readJson(req,4096):null;
    return json(res,200,await storeDeliveryRates(ownerPool,user.id,q.get('storeId'),body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/admin/stock-verification'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['productId','userId']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const result=req.method==='POST'?await founderStockVerification(ownerPool,user,await readJson(req,16384)):
      await founderStockVerificationSnapshot(ownerPool,user,q.get('productId'));
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/admin/catalog-ops'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['view','filter','offset','userId','entity','term']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const result=await founderCatalogOps(ownerPool,user.id,q,req.method==='POST'?await readJson(req,16384):null);
    if(req.method==='GET'&&(q.get('view')??'media')==='media'){
     result.externalWrites=false;
     try{
      const media=mediaObjectAdapter();
      result.externalWrites=!!media?.writing&&(!media.canWrite||await media.canWrite());
     }catch{/* No key, upstream error or permission: keep the existing protected fallback. */}
    }
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/admin/release-readiness'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['userId']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await founderReleaseReadiness(ownerPool,user.id,req.method==='POST'?await readJson(req,1024):null),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/admin/category-readiness'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['userId']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await founderCategoryReadiness(ownerPool,user.id,req.method==='POST'?await readJson(req,1024):null),privateResponse);
   }
   if(publicCloud&&['/api/v1/admin/today','/api/v1/admin/change-history'].includes(path)){
    const history=path.endsWith('/change-history');
    if(req.method!=='GET'&&(!history||req.method!=='POST'))return json(res,405,{error:'method_not_allowed'},{Allow:history?'GET, POST':'GET',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user?.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'owner_admin_not_configured'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['before','userId']);
    if(q.has('userId')&&q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    const result=history?(req.method==='POST'?await founderRollbackBanner(ownerPool,user.id,await readJson(req,1024)):
     await founderChangeHistory(ownerPool,user.id,q)):await founderToday(ownerPool,user.id);
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/search-tools'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1),user=raw?await auth.me(raw):null;
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['view','days','userId']);
    if(q.has('userId')&&q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    q.delete('userId');
    const body=req.method==='POST'?await readJson(req,8192):null;
    return json(res,200,await storefrontSearchTools(pool,user,searchToolsQuery(q),body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/signals'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=raw?await auth.me(raw):null;
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=req.method==='POST'?await readJson(req,8192):null;
    return json(res,200,await storefrontSignals(pool,user,signalsQuery(url.searchParams,req.query),body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/review-complaints'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=raw?await auth.me(raw):null;
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['queue','productId']);
    const body=req.method==='POST'?await readJson(req,8192):null;
    return json(res,200,await reviewComplaints(pool,user,q,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/storefront/engagement'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=raw?await auth.me(raw):null;
    if(req.method==='POST'&&!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=req.method==='POST'?await readJson(req,384*1024):null;
    if(req.method==='POST'&&(!body||typeof body!=='object'||Array.isArray(body)))return json(res,400,{error:'invalid_action'},privateResponse);
    const result=await storefrontEngagement(pool,user,engagementQuery(url.searchParams,req.query),body);
    if(req.method==='GET'&&Buffer.isBuffer(result)){
     res.writeHead(200,{'Content-Type':'image/png','Content-Length':result.length,
      'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',...privateResponse});
     return res.end(result);
    }
    return json(res,200,result,privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-worklists'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET',...privateResponse});
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(raw);
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const expected=url.searchParams.get('userId');
    if(expected&&expected!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await purchaseWorklists(pool,user.id),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-shipping-lifecycle'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['thread','userId']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await purchaseShippingLifecycle(pool,user.id,q.get('thread'),req.method==='POST'?await readJson(req,4096):null),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-pickup'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['thread','userId']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await purchasePickup(pool,user.id,q.get('thread'),req.method==='POST'?await readJson(req,4096):null),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-aftercare'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['thread','userId','mode','filter','page']);
    if(q.get('userId')!==user.id)return json(res,409,{error:'account_changed'},privateResponse);
    return json(res,200,await purchaseAftercare(pool,user.id,{id:q.get('thread'),mode:q.get('mode')||'thread',
      filter:q.get('filter')||'all',page:Number(q.get('page')||0)},req.method==='POST'?await readJson(req,4096):null),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-chats/media'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const data=await purchaseChatMedia(pool,ownerPool,user.id,url.searchParams.get('id'),url.searchParams.get('hash'),url.searchParams.get('complaint'));
    res.writeHead(200,{'Content-Type':'image/png','Content-Length':data.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
    return res.end(data);
   }
   if(publicCloud&&path==='/api/v1/account/purchase-chats'){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST'});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const body=req.method==='POST'?await readJson(req,210000):null;
    if(body&&body.action!=='complaint'&&Buffer.byteLength(JSON.stringify(body))>65536)return json(res,413,{error:'payload_too_large'});
    const q=allowedRequestQuery(url.searchParams,req.query,['id','before','summary','cursor','q','complaints']);
    const query={id:q.get('id'),before:q.get('before'),summary:q.get('summary')==='1',cursor:q.get('cursor'),q:q.get('q'),complaintsOnly:q.get('complaints')==='1'};
    // The production transport requires confirmed terms for newly opened chats, even on an old client.
    if(stripeOrdersOnly&&body&&(['checkout_preview','open','open_group','offer_terms','confirm_terms','renew_hold'].includes(body.action)||
      body.action==='milestone'&&['awaiting_payment','paid'].includes(body.status)))return json(res,409,{error:'stripe_provider_required'},privateResponse);
    if(requireOrderTerms&&body&&['open','open_group'].includes(body.action)&&body.termsVersion===undefined)body.termsVersion=2;
    if(body)traceArea='order';
    return json(res,200,await purchaseChats(pool,user.id,query,body),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/admin/growth-insights'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET',...privateResponse});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(!user.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(!ownerPool)return json(res,503,{error:'insights_unavailable'},privateResponse);
    return json(res,200,await founderGrowthInsights(ownerPool,user,allowedRequestQuery(url.searchParams,req.query,['view','days','kind','before','key'])),privateResponse);
   }
   if(publicCloud&&path==='/api/v1/catalog/product-open'){
    if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},{Allow:'POST'});
    if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    if(token)await recordProductOpen(pool,await auth.me(token),await readJson(req,512));
    res.writeHead(204,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end();
   }
   if(publicCloud&&path==='/api/v1/catalog/view'){
    if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},{Allow:'POST'});
    if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    await recordCatalogView(pool,req.headers,await readJson(req,512));
    res.writeHead(204,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end();
   }
   if(publicCloud&&path==='/api/v1/account/stripe-store-rewards'){
    if(stripeCheckout?.provider?.mode!=='sandbox')return json(res,404,{error:'not_found'},privateResponse);
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,['view','storeId']);
    return json(res,200,await stripeStoreRewards(pool,user,q,req.method==='POST'?await readJson(req,4096):null),privateResponse);
   }
   if(publicCloud&&['/api/v1/account/stripe-order-finance','/api/v1/account/stripe-order-document'].includes(path)){
    const document=path.endsWith('-document');
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},{Allow:'GET',...privateResponse});
    if(document&&stripeCheckout?.provider?.mode!=='sandbox')return json(res,404,{error:'not_found'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const q=allowedRequestQuery(url.searchParams,req.query,document?['orderId']:['view']);
    if(document){
     const markup=await stripeOrderDocument(pool,user,q.get('orderId'));
     res.writeHead(200,stripeOrderDocumentHeaders);return res.end(markup);
    }
    const result=await stripeOrderFinance(pool,user,q,{providerMode:stripeCheckout?.provider?.mode??null});
    return json(res,200,result,privateResponse);
   }
   if(path==='/api/v1/account/storefront-rehearsal'){
    if(trialReadOnly)return json(res,410,{error:'trial_unavailable'},privateResponse);
    if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},{Allow:'POST',...privateResponse});
    if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    if(!await trialAvailable(origin))return json(res,503,{error:'trial_unavailable'},privateResponse);
    const body=await readJson(req,8192);
    if(!['start','status'].includes(body.action))return json(res,400,{error:'trial_invalid_action'},privateResponse);
    const result=await trial[body.action==='start'?'start':'finish'](user,body);
    return json(res,200,result,privateResponse);
   }
   if(path==='/api/v1/stripe/mode'){
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'},privateResponse);
    return json(res,200,{mode:stripeCheckout?'sandbox':'off',...((!trialReadOnly&&await trialAvailable(origin))?{rehearsal:true}:{})},privateResponse);
   }
   if(path==='/api/v1/stripe/webhook'){
    if(!stripeCheckout)return json(res,404,{error:'not_found'},privateResponse);
    if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},privateResponse);
    const raw=await readStripePayload(req),signature=req.headers['stripe-signature'];
    const aftercare=await stripeCare.event(raw,signature);
    const outcome=aftercare??await stripe(origin).receive(raw,signature);
    return json(res,200,outcome,privateResponse);
   }
   if(path==='/api/v1/account/stripe-checkout'){
    if(!stripeCheckout)return json(res,404,{error:'not_found'},privateResponse);
    if(req.method!=='POST')return json(res,405,{error:'method_not_allowed'},privateResponse);
    if(req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=await readJson(req,32768),service=stripe(origin);
    if(typeof body.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id))
     return json(res,400,{error:'stripe_checkout_invalid'},privateResponse);
    if(body.action==='create'){
     const order=await localCommerce(pool,user,new URLSearchParams(),body,{stripeMode:stripeCheckout.provider.mode});
     if(order.order?.id!==body.id)return json(res,409,{error:'stripe_reservation_invalid'},privateResponse);
     return json(res,200,{provider:'stripe',...(await service.start(user.id,body.id))},privateResponse);
    }
    if(Object.keys(body).length!==2||!['status','cancel','resume'].includes(body.action))
     return json(res,400,{error:'stripe_checkout_invalid'},privateResponse);
    const checkoutAction=body.action==='status'?'refresh':body.action==='resume'?'start':'cancel';
    return json(res,200,await service[checkoutAction](user.id,body.id),privateResponse);
   }
   if(publicCloud&&['/api/v1/account/local-commerce','/api/v1/account/demo-commerce','/api/v1/account/demo-order-notices','/api/v1/account/demo-product-reviews'].includes(path)){
    if(!['GET','POST'].includes(req.method))return json(res,405,{error:'method_not_allowed'},{Allow:'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const body=req.method==='POST'?await readJson(req,stripeCheckout&&path.endsWith('/local-commerce')?262144:32768):null;
    if(req.method==='POST'&&(!body||typeof body!=='object'||Array.isArray(body)))return json(res,400,{error:'demo_commerce_invalid'},privateResponse);
    if((stripeOrdersOnly&&['create','pay','settle_seller'].includes(body?.action))||(stripeCheckout&&body?.action==='cancel'))
     return json(res,409,{error:'stripe_provider_required'},privateResponse);
    if(stripeCheckout&&['refund','adjudicate_dispute','resolve_dispute'].includes(body?.action)&&!path.endsWith('/local-commerce'))
     return json(res,409,{error:'stripe_provider_required'},privateResponse);
    if(stripeCheckout&&(body?.action==='refund'&&body.decision==='approved'||body?.action==='adjudicate_dispute'&&body.decision==='full_refund')){
     const providerOutcome=await stripeCare.approve(user,body);
     const order=await localCommerce(pool,user,new URLSearchParams({id:body.id,role:'admin'}),null,{stripeAftercare:true});
     return json(res,200,{...order,providerOutcome},privateResponse);
    }
    if(stripeOrdersOnly&&path.endsWith('/local-commerce')){
     const qTrial=allowedRequestQuery(url.searchParams,req.query,['id','role','before','beforeId','view']);
     const trialArchive=qTrial.get('view')==='trial-history';
     if(trialArchive&&(!trialReadOnly||body||!await trialAvailable(origin)))
      return json(res,body?405:404,{error:body?'method_not_allowed':'not_found'},privateResponse);
     if((trialArchive||(qTrial.get('view')===null&&(!trialReadOnly||!body&&qTrial.has('id'))))&&await trialAvailable(origin)){
      const sim=await trial.commerce(user,qTrial,body);
      if(sim)return json(res,200,trialReadOnly&&sim.order?{...sim,order:{...sim.order,rehearsalReadOnly:true}}:sim,privateResponse);
      if(trialArchive)return json(res,404,{error:'not_found'},privateResponse);
     }
     if(!stripeCheckout&&body&&!['quote','message','cancel'].includes(body.action))
      return json(res,409,{error:'stripe_provider_required'},privateResponse);
     const checkoutQuery=allowedRequestQuery(url.searchParams,req.query,['id','role','before','beforeId','view','returnEvidence']);
     const view=checkoutQuery.get('view');checkoutQuery.delete('view');
     if(view!==null&&view!=='archive')return json(res,400,{error:'invalid_order_view'},privateResponse);
     const result=await localCommerce(pool,user,checkoutQuery,body,{stripeAftercare:Boolean(stripeCheckout),stripeScopedWrites:Boolean(stripeCheckout),promotionMode:stripeCheckout?.provider?.mode??null});
     if(!body&&!checkoutQuery.has('id')&&Array.isArray(result.orders)){
      result.orders=result.orders.filter(o=>view==='archive'?!o.stripeMode:['sandbox','live'].includes(o.stripeMode)&&
        (checkoutQuery.get('role')!=='seller'||['paid','partially_refunded','refunded'].includes(o.paymentStatus)));
      if(view!=='archive')delete result.finance;
     }
     return json(res,200,result,privateResponse);
    }
    if(trialReadOnly&&body&&path.endsWith('/demo-commerce'))return json(res,410,{error:'trial_unavailable'},privateResponse);
    if(!allowLegacyOrderCreation&&path.endsWith('/demo-commerce')&&['quote','create'].includes(body?.action))
     return json(res,410,{error:'local_commerce_required'},privateResponse);
    const notices=path.endsWith('/demo-order-notices'),review=path.endsWith('/demo-product-reviews');
    const query=allowedRequestQuery(url.searchParams,req.query,review?['productId']:notices?['view','archive']:['id','role','before','beforeId']);
    if(notices&&stripeOrdersOnly){
     const isArchive=query.get('archive')==='1';query.delete('archive');
     if(!isArchive&&!trialReadOnly&&await trialAvailable(origin))return json(res,200,await trial.notices(user,query,body),privateResponse);
     return json(res,200,await demoOrderNotices(pool,user,query,body,
       {providerScope:isArchive?(stripeCheckout?'archive':null):(stripeCheckout?'stripe':'off')}),privateResponse);
    }
    query.delete('archive');
    return json(res,200,await (review?demoProductReviews:notices?demoOrderNotices:path.endsWith('/local-commerce')?localCommerce:demoCommerce)(pool,user,query,body),privateResponse);
   }
   // Hosted business tools use the verified account, never an identity from the request body.
   if(publicCloud&&['/api/v1/admin/business-logistics','/api/v1/account/business-b2b','/api/v1/account/business-rewards','/api/v1/account/business-finance','/api/v1/admin/business-reporting','/api/v1/account/store-rewards','/api/v1/account/demo-payment'].includes(path)){
    if(!allowLegacyOrderCreation&&path.endsWith('/demo-payment'))return json(res,410,{error:'local_commerce_required'},privateResponse);
    const readOnly=path.endsWith('/business-finance')||path.endsWith('/business-reporting');
    if(req.method!=='GET'&&(req.method!=='POST'||readOnly))return json(res,405,{error:'method_not_allowed'},{Allow:readOnly?'GET':'GET, POST',...privateResponse});
    if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'},privateResponse);
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);
    if(!user)return json(res,401,{error:'unauthorized'},privateResponse);
    const founderOnly=path.startsWith('/api/v1/admin/');
    if(founderOnly&&!user.founder)return json(res,403,{error:'founder_required'},privateResponse);
    if(founderOnly&&!ownerPool)return json(res,503,{error:'business_unavailable'},privateResponse);
    const body=req.method==='POST'?await readJson(req,4096):null;
    if(req.method==='POST'&&(!body||typeof body!=='object'||Array.isArray(body)))return json(res,400,{error:'business_invalid_request'},privateResponse);
    let data;
    if(path.endsWith('/business-logistics'))data=await businessLogistics(ownerPool,user,body);
    else if(path.endsWith('/business-b2b'))data=await businessB2B(pool,user,body);
    else if(path.endsWith('/business-rewards'))data=await businessRewards(pool,user,allowedRequestQuery(url.searchParams,req.query,['view']),body);
    else if(path.endsWith('/business-finance'))data=await businessFinance(pool,user,allowedRequestQuery(url.searchParams,req.query,['view','days','before','cursor','draft']));
    else if(path.endsWith('/store-rewards'))data=await storeRewards(pool,user,allowedRequestQuery(url.searchParams,req.query,['view','storeId']),body);
    else if(path.endsWith('/demo-payment'))data=await demoPayment(pool,user,body);
    else data=await businessReporting(ownerPool,user,allowedRequestQuery(url.searchParams,req.query,['days']));
    return json(res,200,data,privateResponse);
   }
   if(publicCloud&&!publicRouteAllowed(path,req.method))return json(res,403,{error:'not_open_during_public_testing'});
   if(path.startsWith('/api/v1/auth/')){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    if(path==='/api/v1/auth/me'&&req.method==='GET'){
     const user=await auth.me(token);return json(res,user?200:401,{user});
    }
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req);
    if(guard&&(path==='/api/v1/auth/register'||path==='/api/v1/auth/login')){
     await guard(path.endsWith('/register')?'register':'login',req.headers,body.email);
    }
    if(path==='/api/v1/auth/register'){await auth.register(body);return json(res,201,{ok:true});}
    if(path==='/api/v1/auth/login'){
     const {token:t,user}=await auth.login(body);
     const mainCookie=cookie+'='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(cloud?'; Secure':'');
     return json(res,200,{user},{'Set-Cookie':mainCookie});
    }
    if(path==='/api/v1/auth/logout'){await auth.logout(token);live.revoke(token);const clear=cookie+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(cloud?'; Secure':'');return json(res,200,{ok:true},{'Set-Cookie':clear});}
    return json(res,404,{error:'not_found'});
   }
   if(path==='/api/v1/account/commerce'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){const expected=url.searchParams.get('userId');if(expected&&expected!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await commerce.get(user.id));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    return json(res,200,await commerce.change(user.id,await readJson(req)));
   }
   if(['/api/v1/account/orders','/api/v1/account/orders/quote','/api/v1/account/orders/cancel'].includes(path)){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'&&path==='/api/v1/account/orders'){
     const expected=url.searchParams.get('userId');if(expected&&expected!==user.id)return json(res,409,{error:'account_changed'});
     const ordinaryOrders=await orders.list(user.id);
     return json(res,200,{orders:ordinaryOrders,...(publicCloud?{chatOrders:await deliveredPurchaseChats(pool,user.id,{includeShipped:true})}:{})});
    }
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    if(stripeOrdersOnly&&!path.endsWith('/cancel'))return json(res,409,{error:'stripe_provider_required'},privateResponse);
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    if(publicCloud)traceArea='order';
    return json(res,200,await (path.endsWith('/quote')?orders.quote(user.id,body):path.endsWith('/cancel')?orders.cancel(user.id,body):orders.place(user.id,body)));
   }
   if(path==='/api/v1/marketplace/stores'&&req.method==='GET')return json(res,200,await marketplace.stores());
   if(path.startsWith('/api/v1/marketplace/stores/')&&req.method==='GET')return json(res,200,await marketplace.store(path.split('/').pop()));
   if(path==='/api/v1/seller'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await marketplace.get(user.id));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req,1024*1024);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    if(body.entity==='store'&&body.action==='apply')return json(res,200,await marketplace.apply(user.id,body.data||{}));
    if(body.entity==='product')return json(res,200,await admin.change(user.id,body,true));
    return json(res,403,{error:'forbidden'});
   }
   if(['/api/v1/account/finance','/api/v1/admin/finance'].includes(path)){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const staff=path.includes('/admin/');
    if(staff&&user.role!=='admin')return json(res,403,{error:'forbidden'});
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await (staff?finance.admin(user.id):finance.account(user.id)));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    if(stripeOrdersOnly)return json(res,409,{error:'stripe_provider_required'},privateResponse);
    return json(res,200,await (staff?finance.review(user.id,body):finance.change(user.id,body)));
   }
   if(['/api/v1/account/logistics','/api/v1/seller/logistics','/api/v1/admin/logistics'].includes(path)){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const scope=path.split('/')[3];
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await logistics.get(user.id,scope));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await logistics.change(user.id,scope,body));
   }
   if(['/api/v1/account/marketing','/api/v1/admin/marketing'].includes(path)){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const staff=path.includes('/admin/');
    if(staff&&user.role!=='admin')return json(res,403,{error:'forbidden'});
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await marketing.get(user.id,staff));}
    if(!staff||req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'forbidden'});
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await marketing.change(user.id,body));
   }
   if(path==='/api/v1/account/communication'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await communication.get(user.id,{thread:url.searchParams.get('thread'),before:url.searchParams.get('before')}));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await communication.change(user.id,body));
   }
   if(['/api/v1/account/b2b','/api/v1/admin/b2b','/api/v1/account/b2b/quote'].includes(path)){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    const staff=path.includes('/admin/');
    if(staff&&user.role!=='admin')return json(res,403,{error:'forbidden'});
    if(req.method==='GET'&&!path.endsWith('/quote')){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await b2b.get(user.id,staff));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    const body=await readJson(req);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await (path.endsWith('/quote')?b2b.quote(user.id,body):b2b.change(user.id,staff,body)));
   }
   if(path==='/api/v1/admin/analytics'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(user.role!=='admin')return json(res,403,{error:'forbidden'});
    if(req.method!=='GET')return json(res,405,{error:'method_not_allowed'});
    if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await analytics.get(user.id,url.searchParams.get('from'),url.searchParams.get('to')));
   }
   if(path==='/api/v1/admin'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const user=await auth.me(token);if(!user)return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){if(url.searchParams.get('userId')!==user.id)return json(res,409,{error:'account_changed'});return json(res,200,await admin.get(user.id));}
    if(req.method!=='POST'||req.headers.origin!==origin)return json(res,403,{error:'same_origin_required'});
    if(!['admin','catalog_manager','order_manager'].includes(user.role))return json(res,403,{error:'forbidden'});
    const body=await readJson(req,user.role==='order_manager'?8192:cloud?4*1024*1024:12*1024*1024);if(body.userId!==user.id)return json(res,409,{error:'account_changed'});
    return json(res,200,await admin.change(user.id,body));
   }
   if(path.startsWith('/api/'))return api(req,res);
   if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'method_not_allowed'});
   const media=path.match(/^\/assets\/img\/media\/([a-f0-9]{64})\.png$/);
   if(media){
    const {rows:[r]}=await pool.query('SELECT '+(publicCloud?mediaObjectColumns.split(',').map(col=>'m.'+col).join(','):'m.hash,m.content,m.object_size,m.object_thumb_size,m.object_provider')+' FROM shop.local_media m WHERE m.hash=$1'+(publicCloud?publicSellerMediaCondition:''),[media[1]]);
    if(!r)return json(res,404,{error:'not_found'});
    const query=publicCloud?allowedRequestQuery(url.searchParams,req.query,['thumb','rendition']):new URLSearchParams();
    const rendition=query.get('rendition'),convert=isStorefrontRendition(rendition);
    const original=await readMediaObject(r,{thumb:!convert&&query.get('thumb')==='1'});
    const {content,type}=convert?await storefrontMediaRendition(original,r.hash,rendition):{content:original,type:'image/png'};
    res.writeHead(200,{'Content-Type':type,'Content-Length':content.length,'X-Content-Type-Options':'nosniff','Cache-Control':publicCloud?'no-store':'public, max-age=31536000, immutable'});
    return res.end(req.method==='HEAD'?undefined:content);
   }
   if(path==='/data.json'){
    const query=publicCloud?allowedRequestQuery(url.searchParams,req.query,['catalogPage','catalogAfter']):new URLSearchParams();
    const paged=query.get('catalogPage')==='1',after=query.get('catalogAfter');
    if((query.has('catalogPage')&&!paged)||(after!==null&&(!paged||[...after].length<1||[...after].length>160||after.includes(String.fromCharCode(0)))))
     return json(res,400,{error:'invalid_catalog_page'});
    const args=after===null?[]:[after];
    const productRows=pool.query("SELECT (jsonb_set(jsonb_set(p.payload,'{stock}',to_jsonb(i.on_hand-i.reserved)),'{sellerId}',COALESCE(to_jsonb(d.seller_id),'null'::jsonb)) || jsonb_build_object('createdAt',p.created_at)) AS payload FROM shop.catalog_products p JOIN shop.product_inventory i ON i.product_id=p.id JOIN shop.product_details d ON d.product_id=p.id LEFT JOIN shop.seller_stores s ON s.id=d.seller_id WHERE p.status='active' AND (d.seller_id IS NULL OR s.status='approved')"+(publicCloud?publicCatalogProduct:'')+(after===null?'':' AND p.id>$1')+' ORDER BY p.id'+(paged?' LIMIT 51':''),args);
    // Taxonomy and currency don't depend on the product page. Start them
    // alongside the product query, but never fetch them for a continuation.
    const snapshot=after===null?Promise.all([
     readFile(resolve(root,'data.json'),'utf8').then(JSON.parse),
     readCatalogTaxonomy(pool,{publicCloud})
    ]):Promise.resolve(null);
    const productPage=productRows.then(async ({rows})=>{
     const pageRows=paged?rows.slice(0,50):rows;
     const live=await liveProducts(pool,pageRows.map(r=>r.payload));
     const products=publicCloud?await decoratePublicCatalog(pool,live):live;
     const pageCursor=paged&&rows.length>50?pageRows.at(-1).payload.id:null;
     return {products,pagination:paged?{nextCatalogAfter:pageCursor}:{}};
    });
    const [{products,pagination},meta]=await Promise.all([productPage,snapshot]);
    if(meta===null)return json(res,200,{localBackend:true,products,...pagination});
    const [original,{categories,categoryBrands,usesGel}]=meta;
    const currency=usesGel?'GEL':original.currency;
    return json(res,200,{...original,currency,localBackend:true,categories,categoryBrands,productCount:products.length,products,...pagination});
   }
   const name=path==='/'?'index.html':decodeURIComponent(path.slice(1));
   if(!allowed.has(name)&&!/^assets\/(img|icons)\//.test(name))return json(res,404,{error:'not_found'});
   let file;try{file=await realpath(resolve(root,name));}catch{return json(res,404,{error:'not_found'});}
   const base=await realpath(root);
   if(!file.startsWith(base+sep)||(!allowed.has(name)&&!file.startsWith(resolve(base,'assets')+sep)))return json(res,403,{error:'forbidden'});
   const type=types[extname(file)];if(!type)return json(res,404,{error:'not_found'});
   let body=await readFile(file);
   if(name==='index.html'){
    if(stripeCheckout&&!cloud)body=Buffer.from((await readFile(resolve(root,'public','index.html'),'utf8')).replace('<head>','<head><script>window.ShopEasyStripeSandbox=true;window.ShopEasyStripeOrdersOnly=true;</script>'));
    else body=Buffer.from(body.toString('utf8').replace('<head>','<head><script>window.ShopEasyLocalBackend=true;</script>'));
   }
   res.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
   res.end(req.method==='HEAD'?undefined:body);
  }catch(e){if(e.code==='P0001'&&e.message==='seller_orders_paused'&&!res.headersSent)return json(res,409,{error:'seller_orders_paused'},privateResponse);if(!e.status)console.error('Local API error:',e.code||e.name);if(!res.headersSent){const trace=traceArea?await safeFailureEvent(pool,traceArea,e):null;json(res,e.status||503,{error:e.status?e.message:'service_unavailable',...(trace?{trace}: {})},traceArea?privateResponse:undefined);}else res.end();}
 });
 const live=cloud?{revoke(){}}:attachCommunicationSocket(server,pool,auth);return server;
}
export function startLocal(){
 const mode=process.env.ESHOP_STRIPE_MODE||'off';
 if(!['off','sandbox'].includes(mode))throw Error('Local checkout supports only off or isolated Stripe Sandbox; refusing to start.');
 const port=Number(process.env.PORT||8080);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
 const isStripeSandbox=mode==='sandbox';
 const pool=createPool();
 let providerPool=null,worker=null,workerTimer=null,workerRun=null,server;
 if(isStripeSandbox){
  const publicDb=new URL(process.env.DATABASE_URL),privilegedDb=new URL(process.env.ESHOP_STRIPE_PROVIDER_DATABASE_URL);
  const localDb=u=>['postgres:','postgresql:'].includes(u.protocol)&&['127.0.0.1','localhost'].includes(u.hostname)&&
   /^\/[a-z][a-z0-9_]*_sandbox$/.test(u.pathname)&&!u.search&&!u.hash;
  if(process.env.VERCEL||process.env.NODE_ENV==='production'||process.env.ESHOP_DISPOSABLE_DB!=='yes'||
    !localDb(publicDb)||!localDb(privilegedDb)||publicDb.host!==privilegedDb.host||publicDb.pathname!==privilegedDb.pathname||
    publicDb.username!=='eshop_public_app'||privilegedDb.username!=='eshop_owner_runtime')
   throw Error('Stripe sandbox requires both restricted roles on the same disposable local database.');
  providerPool=createPool(process.env.ESHOP_STRIPE_PROVIDER_DATABASE_URL);
  const provider=createStripeCheckout(process.env);
  server=createLocalServer(pool,{publicCloud:true,ownerPool:providerPool,
   stripeCheckout:{provider,origin:'http://127.0.0.1:'+port}});
  if(process.env.ESHOP_STRIPE_BACKGROUND_RECONCILE!=='off')worker=createStripeReconciler({provider,providerPool});
 }else server=createLocalServer(pool);
 server.listen(port,'127.0.0.1',()=>{
  console.log('ShopEasy: http://127.0.0.1:'+port);
  if(worker){
   const tick=()=>{
    if(workerRun)return;
    workerRun=worker.once().catch(()=>console.error('Stripe Sandbox reconciliation unavailable.')).finally(()=>{workerRun=null;});
   };
   workerTimer=setInterval(tick,60000);
   workerTimer.unref();
   tick();
  }
 });
 const stop=()=>{
  if(workerTimer)clearInterval(workerTimer);
  server.close(async()=>{await workerRun;await Promise.all([pool.end(),providerPool?.end()]);});
 };
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)startLocal();
