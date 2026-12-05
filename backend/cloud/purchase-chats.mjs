import {shippingWindow} from './purchase-shipping-lifecycle.mjs';
import {mediaObjectColumns,readMediaObject} from './private-media-objects.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {PNG} from 'pngjs';
import {publicCatalogProduct} from './public-catalog.mjs';
const engine=createRequire(import.meta.url)('../../variant-engine.js');

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const asset=x=>typeof x==='string'&&x.length<=300&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(x);
const imageList=x=>[...new Set((Array.isArray(x)?x:[]).filter(asset))].slice(0,20);
const asText=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,max):'';
const iso=x=>new Date(x).toISOString();
const roleColumns=[['buyer','buyer_id'],['seller','seller_id'],['founder','founder_id']];
const milestones=['requested','awaiting_payment','paid','preparing','shipped','delivered'];
const commerceCols='c.quote,c.hold_state,c.hold_expires_at,c.shipment,c.cancellation,c.return_request';
const commerceJoin=' LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id';
const closedSql='EXISTS (SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id)';
const messageRole=(row,sender,milestone)=>milestone?'system':roleColumns.find(([,column])=>row[column]===sender)?.[0];
const hasOnly=(body,keys)=>Object.keys(body).every(key=>keys.includes(key));
const nMoney=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000000;
function trackingHref(value){
 if(typeof value!=='string')return '';
 const v=value.trim();
 if(v.length>1500||!/^https?:\/\/[a-z0-9]/i.test(v)||/[\s\x00-\x1f\x7f\\]/.test(v)||/^https?:\/\/[^/?#]*@/i.test(v))return '';
 try{
  const u=new URL(v);
  return /^[a-z0-9][a-z0-9.-]*$/i.test(u.hostname)&&!u.username&&!u.password&&u.href.length<=1500?u.href:'';
 }catch{return '';}
}
export function normalizePurchaseShipment(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!hasOnly(value,['carrier','tracking','trackingUrl','eta'])
   ||typeof value.carrier!=='string'||(value.tracking!=null&&typeof value.tracking!=='string')
   ||(value.trackingUrl!=null&&typeof value.trackingUrl!=='string')||(value.eta!=null&&typeof value.eta!=='string'))throw fail(400,'purchase_chat_invalid_request');
 const carrier=value.carrier.trim(),tracking=value.tracking?.trim()||'',rawUrl=value.trackingUrl?.trim()||'',trackingUrl=trackingHref(rawUrl);
 if(!carrier||[...carrier].length>80||/[\x00-\x1f\x7f]/.test(carrier)||(tracking&&!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,99}$/.test(tracking))
    ||(rawUrl&&!trackingUrl)||(!tracking&&!trackingUrl))throw fail(400,'purchase_chat_invalid_tracking');
 return {carrier,tracking,...(trackingUrl?{trackingUrl}:{}),...(value.eta?{eta:value.eta}:{})};
}
function readShipment(value){
 if(!value||typeof value!=='object')return null;
 const trackingUrl=trackingHref(value.trackingUrl);
 return {carrier:asText(value.carrier,80),tracking:asText(value.tracking,100),eta:value.eta??null,...(trackingUrl?{trackingUrl}:{})};
}
const readCursor=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
const threadPageSize=50;
export const maxGroupItems=10;
export function parsePurchaseChatCursor(value){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(value))throw fail(400,'purchase_chat_invalid_request');
 try{
  const parts=JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
  if(!Array.isArray(parts)||parts.length!==2)throw Error();
  const [stamp,id]=parts;
  if(typeof stamp!=='string'||!/^([1-9]\d{3})-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(stamp)||
    !Number.isFinite(Date.parse(stamp))||new Date(stamp).toISOString()!==stamp.slice(0,23)+'Z'||!uuid(id))throw Error();
  return {stamp,id};
 }catch{throw fail(400,'purchase_chat_invalid_request');}
}
const threadCursor=(stamp,id)=>Buffer.from(JSON.stringify([stamp,id])).toString('base64url');
const scopeActor=`SELECT set_config('eshop.purchase_chat_actor',$1,true),set_config('eshop.profile_actor',$1,true),set_config('eshop.public_founder_v1','on',true)`;
const replySql='(shop.purchase_chat_can_reply(t.buyer_id,t.seller_id,t.founder_id,t.store_id) AND NOT EXISTS (SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id))';
const unreadSql=`(NOT EXISTS (SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) AND
 ((t.buyer_id<>$1 AND r.account_id IS NULL) OR EXISTS
 (SELECT 1 FROM shop.purchase_chat_messages m WHERE m.thread_id=t.id AND m.sender_id<>$1 AND m.id>coalesce(r.last_read_id,0))))`;
const readJoin='LEFT JOIN shop.purchase_chat_reads r ON r.thread_id=t.id AND r.account_id=$1';
async function unreadCount(c,actor){
 const {rows:[row]}=await c.query('SELECT count(*)::int AS unread FROM shop.purchase_chat_threads t '+readJoin+' WHERE (t.buyer_id=$1 OR t.seller_id=$1 OR t.founder_id=$1) AND '+unreadSql,[actor]);
 return {unread:row.unread};
}

export function normalizeInquiryOptions(selection){
 if(!Array.isArray(selection)||selection.length>20)throw fail(400,'purchase_chat_invalid_selection');
 const seen=new Set(),pairs=[];
 for(const raw of selection){
  const pair=Array.isArray(raw)?raw:raw&&typeof raw==='object'&&hasOnly(raw,['groupId','valueId'])?[raw.groupId,raw.valueId]:[];
  const [key,value]=pair;
  if(pair.length!==2||typeof key!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(key)||['__proto__','constructor','prototype'].includes(key)||
     typeof value!=='string'||!value.trim()||value.length>80||/[\u0000-\u001f\u007f]/.test(value)||seen.has(key))throw fail(400,'purchase_chat_invalid_selection');
  seen.add(key);pairs.push([key,value]);
 }
 return pairs;
}

export function buildInquirySnapshot(id,row,variantRows,selection,quantity){
 const p=row?.payload, groups=Array.isArray(p?.optionGroups)?p.optionGroups:[];
 if(!p||!asText(p.title||p.name,160)||!nMoney(p.price)||!['GBP','EUR','GEL','USD'].includes(p.currency))throw fail(409,'purchase_chat_product_unavailable');
 const choices=Object.fromEntries(selection);
 if(groups.length!==selection.length||!engine.valid(p,choices))throw fail(400,'purchase_chat_invalid_selection');
 const pairs=groups.map(g=>[g.id,choices[g.id]]),which=JSON.stringify(pairs);
 const liveVariants=variantRows.filter(v=>v.enabled).map(v=>({id:String(v.id),options:v.options,price:Number(v.price),oldPrice:Number(v.old_price),
   images:imageList(v.image_paths),stock:Math.max(0,Number(v.stock)||0)}));
 const stock=Number(row.available_stock);
 if(!Number.isSafeInteger(stock)||stock<0)throw fail(409,'purchase_chat_product_unavailable');
 const product={...p,id,stock,variants:liveVariants};
 const resolved=engine.resolve(product,choices);
 // A product with explicit variant rows accepts only an enabled stored combination.
 const expectsStoredVariants=liveVariants.length>0||(Array.isArray(p.variants)&&p.variants.length>0);
 if((expectsStoredVariants&&!resolved.match)||groups.some(g=>g.unavailableValues?.includes(choices[g.id])))throw fail(400,'purchase_chat_invalid_selection');
 if(!nMoney(resolved.price))throw fail(409,'purchase_chat_product_unavailable');
 const itemId=groups.length?id+'~variant~'+encodeURIComponent(which):id;
 const selected=groups.map(g=>({groupId:g.id,label:asText(g.label,100),valueId:choices[g.id]}));
 const specRows=Object.entries(p.specifications&&typeof p.specifications==='object'&&!Array.isArray(p.specifications)?p.specifications:{})
  .filter(([k,v])=>asText(k,100)&&!['__proto__','prototype','constructor'].includes(k)&&['number','string','boolean'].includes(typeof v)).slice(0,40);
 const specs=Object.fromEntries(specRows.map(([k,v])=>[asText(k,100),asText(String(v),250)]));
 const detail=(rx,alt)=>selected.find(o=>rx.test(o.groupId)||rx.test(o.label))?.valueId||specRows.find(([key])=>rx.test(key))?.[1]||alt||null;
 const size=detail(/size|ზომ/i,asText(p.size,100));
 const color=detail(/colo[u]?r|tone|ფერ/i,asText(p.color,100));
 const weightGrams=Number.isInteger(p.weightGrams)&&p.weightGrams>0&&p.weightGrams<=10000000?p.weightGrams:null;
 const weight=detail(/weight|წონ/i,asText(p.weight,100));
 const images=imageList([...resolved.images,...imageList(p.images),p.image]);
 return {id,itemId,variantId:resolved.match?.id??null,title:asText(p.title||p.name,160),description:asText(p.description,2000),
  sku:asText(row.sku??p.sku,160)||null,brand:asText(p.brand,100)||null,categoryLabel:asText(row.category_label??p.categoryLabel,150)||null,
  image:images[0]??null,images,price:resolved.price,currency:p.currency,quantity,selected,weightGrams,availableStock:resolved.stock,
  optionGroups:groups.map(g=>({id:g.id,label:asText(g.label,100),values:g.values.slice(0,100)})),
  variants:liveVariants.filter(v=>Math.min(stock,v.stock,...groups.map(g=>engine.valueStock(p,g,v.options[g.id])))>0&&nMoney(v.price)).map(v=>({id:v.id,options:v.options,price:v.price,currency:p.currency,image:v.images[0]??null})),
  details:{size,weight,color,weightGrams,specs}};
}

const rateSql=`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`;
export async function rate(pool,actor,verb){
 const limit={read:40,open:8,message:20,preview:20}[verb];
 const bucket=createHash('sha256').update('eshop-purchase-chat-rate:v1:'+verb+':'+actor).digest('hex');
 if(!(await pool.query(rateSql,[bucket,limit])).rowCount)throw fail(429,'try_again_later');
}
export async function actorTxn(pool,actor,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query(scopeActor,[actor]);
  const result=await fn(c);
  await c.query('COMMIT');
  return result;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
function threadObject(row,actor){
 const set=new Map();
 for(const [role,column] of roleColumns){
  const id=row[column];
  if(!set.has(id))set.set(id,{roles:[],mine:id===actor});
  set.get(id).roles.push(role);
 }
 const product={...row.snapshot};
 const {items}=product;
 delete product.items;
 const milestone=row.milestone||'requested';
 const next=milestones[milestones.indexOf(milestone)+1];
 const buyer=actor===row.buyer_id,staff=!buyer&&(actor===row.seller_id||actor===row.founder_id);
 const holdState=row.hold_state==='active'&&new Date(row.hold_expires_at).getTime()<=Date.now()?'expired':row.hold_state??null;
 const cancelled=row.cancellation?.status==='approved',cancelPending=row.cancellation?.status==='pending';
 const authorized=next==='delivered'?buyer:staff;
 const exact=row.order_tools===true, proposal=row.proposal??null, partialReturns=row.partial_returns??[], complaint=row.complaint??null;
 const nextMilestone=row.closed||!next||!authorized||cancelled||cancelPending||(next==='paid'&&holdState==='expired')?null:next;
 return {milestone,milestoneAt:iso(row.milestone_at||row.created_at),nextMilestone,
  quote:row.quote??null,...(row.agreement?{agreement:row.agreement}:{}),shipment:readShipment(row.shipment),holdState,holdExpiresAt:row.hold_expires_at?iso(row.hold_expires_at):null,
  cancellation:row.cancellation??null,returnRequest:row.return_request??null,
  canClose:actor===row.founder_id&&!row.closed&&(['requested','delivered'].includes(milestone)||cancelled),
  canRenewHold:staff&&!row.closed&&!cancelled&&!cancelPending&&milestone==='awaiting_payment'&&holdState==='expired',
  canCancel:buyer&&!row.closed&&!row.cancellation&&['requested','awaiting_payment','paid','preparing'].includes(milestone),
  canReturn:buyer&&!cancelled&&milestone==='delivered'&&!row.return_request&&!partialReturns.some(r=>r.status!=='rejected'),
  canResolveCancellation:staff&&cancelPending,canResolveReturn:staff&&row.return_request?.status==='pending',
  ...(exact?{
   orderTools:true,proposal,partialReturns,complaint,
   canOfferTerms:!buyer&&actor===row.seller_id&&!row.closed&&!cancelled&&!cancelPending&&milestone==='requested',
   canConfirmTerms:buyer&&!row.closed&&!cancelled&&!cancelPending&&milestone==='requested'&&Boolean(proposal?.revision)&&!proposal.buyerConfirmedAt&&(!proposal.offerExpiresAt||Date.parse(proposal.offerExpiresAt)>Date.now()),
   canCreatePartialReturn:buyer&&milestone==='delivered'&&Array.isArray(items)&&!cancelled&&!['pending','approved'].includes(row.return_request?.status),
   canReviewPartialReturn:staff&&milestone==='delivered',
   canCreateComplaint:buyer&&!complaint&&['paid','preparing','shipped','delivered'].includes(milestone),
   canReviewComplaint:!buyer&&actor===row.founder_id&&Boolean(complaint)&&!complaint.reviewedAt
  }:{}),
  id:row.id,product,...(Array.isArray(items)?{items,subtotal:product.price}:{}),participants:[...set.values()],createdAt:iso(row.created_at),updatedAt:iso(row.updated_at),
  canReply:row.can_reply===true,unread:row.unread===true};
}
async function detail(c,actor,id,before=null){
 const {rows:[row]}=await c.query('SELECT t.*,'+replySql+' AS can_reply,'+closedSql+' AS closed,'+commerceCols+', (SELECT a.delivery FROM shop.purchase_chat_agreements a WHERE a.thread_id=t.id) AS agreement, true AS order_tools, '+
 "(SELECT jsonb_build_object('revision',x.revision,'quote',x.quote,'terms',x.terms,'items',x.items,'sellerConfirmedAt',x.seller_confirmed_at,'buyerConfirmedAt',x.buyer_confirmed_at,'replyDueAt',x.reply_due_at,'offerExpiresAt',x.offer_expires_at,'warranty',shop.purchase_aftercare_warranty(t.id,x.revision)) FROM shop.purchase_chat_proposals x WHERE x.thread_id=t.id) AS proposal, "+
 "(SELECT jsonb_agg(jsonb_build_object('id',r.id,'line',r.line_no,'quantity',r.quantity,'reason',r.reason,'status',r.status) ORDER BY r.requested_at,r.id) FROM shop.purchase_chat_line_returns r WHERE r.thread_id=t.id) AS partial_returns, "+
 'shop.purchase_chat_get_complaint(t.id) AS complaint FROM shop.purchase_chat_threads t'+commerceJoin+' WHERE t.id=$1',[id]);
 if(!row)throw fail(404,'purchase_chat_not_found');
 const {rows}=await c.query(`SELECT id::text,sender_id,body,created_at,milestone,commerce_event FROM shop.purchase_chat_messages
 WHERE thread_id=$1 AND ($2::bigint IS NULL OR id<$2::bigint) ORDER BY purchase_chat_messages.id DESC LIMIT 101`,[id,before]);
 const visible=rows.slice(0,100),nextBefore=rows.length===101?visible[99].id:null;
 const messages=visible.reverse().map(m=>({id:m.id,role:messageRole(row,m.sender_id,m.milestone||m.commerce_event),milestone:m.milestone??null,event:m.commerce_event??null,
  text:m.body,createdAt:iso(m.created_at),mine:!m.milestone&&!m.commerce_event&&m.sender_id===actor}));
 return {thread:threadObject(row,actor),messages,nextBefore};
}
async function list(c,actor,cursor,search,complaintsOnly=false){
 const {rows}=await c.query(`
 WITH recent AS MATERIALIZED (
  SELECT id,buyer_id,seller_id,founder_id,store_id,created_at,updated_at,quantity,snapshot,milestone,milestone_at
  FROM shop.purchase_chat_threads
  WHERE (buyer_id=$1 OR seller_id=$1 OR founder_id=$1)
    AND (NOT $6::boolean OR (founder_id=$1 AND shop.purchase_chat_founder_active(founder_id) AND EXISTS(SELECT 1 FROM shop.purchase_order_complaints o WHERE o.thread_id=purchase_chat_threads.id)))
    AND ($2::timestamptz IS NULL OR (updated_at<=$2 AND (updated_at<$2 OR id>$3::uuid)))
    AND ($4::text='' OR strpos(lower(coalesce(snapshot->>'title','')),lower($4))>0
     OR strpos(lower(coalesce(snapshot->>'sku','')),lower($4))>0
     OR strpos(product_id,lower($4))>0 OR strpos(id::text,lower($4))>0 OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(coalesce(snapshot->'items','[]'::jsonb)) i
       WHERE strpos(lower(coalesce(i->>'title','')),lower($4))>0 OR strpos(lower(coalesce(i->>'sku','')),lower($4))>0
         OR strpos(i->>'id',lower($4))>0))
  ORDER BY updated_at DESC,id LIMIT $5
 ) SELECT t.id,t.buyer_id,t.seller_id,t.founder_id,t.created_at,t.updated_at,
 to_char(t.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_stamp,${replySql} AS can_reply,t.milestone,t.milestone_at,${closedSql} AS closed,${commerceCols},
 jsonb_build_object('id',t.snapshot->'id','title',t.snapshot->'title','image',t.snapshot->'image','quantity',coalesce(t.snapshot->'quantity',to_jsonb(t.quantity)),
 'price',t.snapshot->'price','currency',t.snapshot->'currency','itemCount',jsonb_array_length(t.snapshot->'items')) AS snapshot,
 latest.sender_id AS latest_sender,latest.body AS latest_text,latest.created_at AS latest_created_at,latest.milestone AS latest_milestone,latest.commerce_event AS latest_event,
 ${unreadSql} AS unread
 FROM recent t ${readJoin} ${commerceJoin} LEFT JOIN LATERAL (
   SELECT sender_id,left(body,120) AS body,created_at,milestone,commerce_event FROM shop.purchase_chat_messages m
   WHERE m.thread_id=t.id ORDER BY m.id DESC LIMIT 1
 ) latest ON true ORDER BY t.updated_at DESC,t.id`,[actor,cursor?.stamp??null,cursor?.id??null,search,threadPageSize+1,complaintsOnly]);
 const page=rows.slice(0,threadPageSize),tail=page.at(-1);
 return {nextCursor:rows.length>threadPageSize?threadCursor(tail.cursor_stamp,tail.id):null,threads:page.map(row=>({...threadObject(row,actor),latestMessage:row.latest_sender?{
   text:row.latest_text,createdAt:iso(row.latest_created_at),role:messageRole(row,row.latest_sender,row.latest_milestone||row.latest_event),milestone:row.latest_milestone??null,event:row.latest_event??null
 }:null}))};
}
function normalizedGroupItems(items,min=2){
 if(!Array.isArray(items)||items.length<min||items.length>maxGroupItems)throw fail(400,'purchase_chat_invalid_group');
 const unique=new Set();
 return items.map(line=>{
  if(!line||typeof line!=='object'||Array.isArray(line)||!hasOnly(line,['productId','options','quantity'])||
     !slug(line.productId)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>1000000)throw fail(400,'purchase_chat_invalid_group');
  const options=normalizeInquiryOptions(line.options??[]);
  const key=JSON.stringify([line.productId,options.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)]);
  if(unique.has(key))throw fail(400,'purchase_chat_duplicate_line');
  unique.add(key);
  return {...line,options};
 });
}

export async function inquiryLine(c,{productId,quantity,options}){
 const selection=normalizeInquiryOptions(options??[]);
 const {rows:[row]}=await c.query(`SELECT p.payload,d.sku,category.title AS category_label,d.seller_id AS store_id,s.owner_id AS seller_id,s.name AS store_name,i.verified AS stock_verified,(i.on_hand-i.reserved) AS available_stock
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 JOIN shop.product_inventory i ON i.product_id=p.id
 JOIN shop.categories category ON category.id=d.category_id
 LEFT JOIN shop.seller_stores s ON s.id=d.seller_id AND s.status='approved'
 WHERE p.id=$1 AND p.status='active'`+publicCatalogProduct,[productId]);
 if(!row)throw fail(404,'purchase_chat_product_unavailable');
 if(!row.seller_id)throw fail(409,'purchase_chat_seller_unavailable');
 const {rows:[seller]}=await c.query('SELECT shop.purchase_chat_store_active($1,$2) AS active',[row.store_id,row.seller_id]);
 if(!seller?.active)throw fail(409,'purchase_chat_seller_unavailable');
 const {rows:variants}=await c.query(`SELECT v.id::text,v.enabled,v.options,v.price,v.old_price,v.image_paths,
 COALESCE(i.on_hand-i.reserved,0) AS stock FROM shop.variants v
 LEFT JOIN shop.variant_inventory i ON i.variant_id=v.id WHERE v.product_id=$1 ORDER BY v.id`,[productId]);
 return {row,snapshot:buildInquirySnapshot(productId,row,variants,selection,quantity)};
}
async function prepareCheckout(c,items){
 const lines=[],productDemand=new Map();
 for(const request of items){
  const {row,snapshot}=await inquiryLine(c,request);
  if(lines.length){
   const lead=lines[0];
   if(row.store_id!==lead.row.store_id||row.seller_id!==lead.row.seller_id)throw fail(400,'purchase_chat_mixed_sellers');
   if(snapshot.currency!==lead.snapshot.currency)throw fail(400,'purchase_chat_mixed_currencies');
  }
  productDemand.set(snapshot.id,(productDemand.get(snapshot.id)||0)+snapshot.quantity);
  lines.push({row,snapshot});
 }
 return {lines,productDemand};
}
const priceToken=lines=>createHash('sha256').update(JSON.stringify(lines.map(({snapshot:p,row})=>
 [row.store_id,p.itemId,p.variantId,p.quantity,p.currency,Math.round(p.price*100)]).sort((a,b)=>a[1]<b[1]?-1:a[1]>b[1]?1:0))).digest('hex');
const previewToken=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const noStock=({lines,productDemand})=>lines.some(({row,snapshot:p})=>p.quantity>p.availableStock||productDemand.get(p.id)>Number(row.available_stock));
const demoListing=({row,snapshot:p})=>row.payload.testBatch!=null||p.title.trim().toLowerCase().startsWith('[სატესტო]');
async function checkoutPreview(c,items){
 const prepared=await prepareCheckout(c,items);
 const {lines}=prepared;
 const totalMinor=lines.reduce((sum,{snapshot:p})=>sum+Math.round(p.price*100)*p.quantity,0);
 if(!Number.isSafeInteger(totalMinor)||totalMinor>100000000000000)throw fail(400,'purchase_chat_invalid_group');
 const demoOnly=lines.some(demoListing);
 return {lines:lines.map(({snapshot:p})=>({id:p.id,title:p.title,image:p.image,sku:p.sku,quantity:p.quantity,selected:p.selected,unitMinor:Math.round(p.price*100)})),
   currency:lines[0].snapshot.currency,totalMinor,demoOnly,orderable:!demoOnly&&!noStock(prepared),token:priceToken(lines)};
}
async function open(c,actor,body){
 const group=Array.isArray(body.items);
 const prepared=await prepareCheckout(c,group?body.items:[body]);
 const {lines}=prepared;
 if(body.expected!==undefined){
  if(lines.some(demoListing))throw fail(409,'purchase_checkout_demo_only');
  if(priceToken(lines)!==body.expected)throw fail(409,'purchase_checkout_price_changed');
 }
 // Canonical identity is independent of request ordering and never includes mutable catalog data.
 if(group)lines.sort(({snapshot:a},{snapshot:b})=>a.itemId<b.itemId?-1:a.itemId>b.itemId?1:0);
 const {row,snapshot:lead}=lines[0];
 const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE is_founder AND role='admin' AND NOT blocked LIMIT 1");
 if(!founder)throw fail(409,'purchase_chat_founder_unavailable');
 const productId=lead.id,quantity=group?1:lead.quantity;
 const itemId=group?'group:'+createHash('sha256').update(JSON.stringify(lines.map(({snapshot:p})=>[p.itemId,p.quantity]))).digest('hex'):lead.itemId;
 const identity=createHash('sha256').update(itemId).digest('hex');
 const members=[actor,row.seller_id,founder.id,row.store_id];
 let snapshot=lead;
 if(group){
  const items=lines.map(({snapshot:{availableStock,optionGroups,variants,...p}})=>({...p,price:Math.round(p.price*100)/100}));
  const subtotalCents=items.reduce((sum,p)=>sum+Math.round(p.price*100)*p.quantity,0);
  if(!Number.isSafeInteger(subtotalCents)||subtotalCents>100000000000000)throw fail(400,'purchase_chat_invalid_group');
  // One checkout quote and one reservation per thread. Legacy consumers see a summary
  // (price = subtotal, SQL quantity = 1); the immutable items hold each unit price.
  snapshot={id:lead.id,itemId,title:(lead.title.slice(0,151)+' + '+(items.length-1)),image:lead.image,
   price:subtotalCents/100,currency:lead.currency,quantity:items.reduce((sum,p)=>sum+p.quantity,0),items};
 }
 if(body.termsVersion===2)snapshot={...snapshot,termsVersion:2};
 // Serialize matching opens across Vercel instances without changing any historic row.
 const lock=createHash('sha256').update(JSON.stringify(['purchase-chat-open-v2',...members,identity,quantity])).digest().readBigInt64BE();
 await c.query('SELECT pg_advisory_xact_lock($1::bigint)',[String(lock)]);
 const family=async()=>{
  const {rows:[match]}=await c.query(`
   SELECT t.id,(t.milestone='delivered' OR coalesce(c.cancellation->>'status'='approved',false) OR ${closedSql}) AS terminal
   FROM shop.purchase_chat_threads t${commerceJoin}
   WHERE t.buyer_id=$1 AND t.seller_id=$2 AND t.founder_id=$3 AND t.store_id=$4 AND t.product_id=$5 AND t.quantity=$6
     AND (t.item_key=$7 OR t.snapshot->>'itemId'=$8)
   ORDER BY terminal ASC,t.created_at DESC,t.id LIMIT 1`,[...members,productId,quantity,identity,itemId]);
  return match;
 };
 const same=await family();
 if(same&&!same.terminal)return detail(c,actor,same.id);
 if(noStock(prepared))throw fail(409,'purchase_chat_stock_limit');
 const id=randomUUID();
 // The first conversation also dedupes against an older deployment during rollout.
 const nextKey=same?createHash('sha256').update(identity+'|'+id).digest('hex'):identity;
 const {rows:[created]}=await c.query(`
 INSERT INTO shop.purchase_chat_threads(buyer_id,seller_id,founder_id,store_id,item_key,quantity,id,product_id,snapshot)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(buyer_id,seller_id,founder_id,store_id,item_key,quantity) DO NOTHING RETURNING id`,
 [...members,nextKey,quantity,id,productId,JSON.stringify(snapshot)]);
 if(created&&body.campaign===row.store_id){
  // Attribution must never delay or fail a completed purchase flow, nor count
  // a reopened chat. No account or thread is persisted in the analytics table.
  await c.query('SAVEPOINT easyshop_growth_campaign');
  try{
   await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor]);
   await c.query("SELECT shop.marketplace_growth('track_chat',$1::jsonb)",[JSON.stringify({product:productId,campaign:body.campaign,thread:created.id})]);
  }catch{await c.query('ROLLBACK TO SAVEPOINT easyshop_growth_campaign');}
  finally{await c.query('RELEASE SAVEPOINT easyshop_growth_campaign');}
 }
 const result=created??await family();
 if(!result||result.terminal)throw fail(409,'purchase_chat_seller_unavailable');
 return detail(c,actor,result.id);
}

export function complaintPng(data){
 if(typeof data!=='string'||data.length>204800||data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw fail(400,'purchase_complaint_invalid_photo');
 const raw=Buffer.from(data,'base64');
 if(raw.length<33||raw.toString('hex',0,8)!=='89504e470d0a1a0a'||raw.readUInt32BE(8)!==13||raw.toString('ascii',12,16)!=='IHDR'||raw[28]!==0||
   raw.readUInt32BE(16)<1||raw.readUInt32BE(16)>900||raw.readUInt32BE(20)<1||raw.readUInt32BE(20)>900)
  throw fail(400,'purchase_complaint_invalid_photo');
 try{
  const fresh=PNG.sync.write(PNG.sync.read(raw,{checkCRC:true}),{colorType:6,inputColorType:6});
  if(fresh.length<=153600)return fresh;
 }catch{}
 throw fail(400,'purchase_complaint_invalid_photo');
}

export async function purchaseChatMedia(pool,ownerPool,actor,id,hash,complaint=null){
 if(complaint!==null){
  if(hash!==null||!uuid(actor)||!uuid(id)||!uuid(complaint))throw fail(404,'purchase_chat_not_found');
  await rate(pool,actor,'read');
  const data=await actorTxn(pool,actor,async c=>(await c.query('SELECT shop.purchase_chat_complaint_photo($1,$2) AS data',[id,complaint])).rows[0].data);
  if(!data)throw fail(404,'purchase_chat_not_found');
  return data;
 }
 if(!uuid(actor)||!uuid(id)||typeof hash!=='string'||!(/^[a-f0-9]{64}$/).test(hash))throw fail(404,'purchase_chat_not_found');
 await rate(pool,actor,'read');
 const path='media/'+hash+'.png';
 const allowed=await actorTxn(pool,actor,async c=>{
  const {rows:[row]}=await c.query('SELECT snapshot FROM shop.purchase_chat_threads WHERE id=$1',[id]);
  if(!row)return false;
  const p=row.snapshot||{};
  return (Array.isArray(p.items)?p.items:[p]).some(line=>[line.image,...(Array.isArray(line.images)?line.images:[]),
   ...(Array.isArray(line.variants)?line.variants.map(v=>v.image):[])].includes(path));
 });
 if(!allowed)throw fail(404,'purchase_chat_not_found');
 if(!ownerPool)throw fail(503,'purchase_chat_media_unavailable');
 const {rows:[media]}=await ownerPool.query('SELECT '+mediaObjectColumns+' FROM shop.local_media WHERE hash=$1 AND NOT archived',[hash]);
 if(!media)throw fail(404,'purchase_chat_not_found');
 return await readMediaObject(media);
}

export async function purchaseChats(pool,actor,query,body=null){
 if(!uuid(actor))throw fail(401,'unauthorized');
 if(!body){
  const {id=null,before=null,summary,cursor=null,q=null,complaintsOnly=false}=query;
  if((complaintsOnly&&(id!==null||summary))||(id!==null&&!uuid(id))||(before!==null&&(!id||!readCursor(before)))||(id||summary)&&(cursor!==null||q!==null)||
    q!==null&&(typeof q!=='string'||q.length>120||/[\u0000-\u001f\u007f]/.test(q)))throw fail(400,'purchase_chat_invalid_request');
  const marker=cursor===null?null:parsePurchaseChatCursor(cursor);
  await rate(pool,actor,'read');
  return actorTxn(pool,actor,c=>id?detail(c,actor,id,before):summary?unreadCount(c,actor):list(c,actor,marker,q?.trim()||'',complaintsOnly));
 }
 if(body.action==='checkout_preview'){
  if(!hasOnly(body,['action','items']))throw fail(400,'purchase_chat_invalid_request');
  const items=normalizedGroupItems(body.items,1);
  await rate(pool,actor,'preview');
  return actorTxn(pool,actor,c=>checkoutPreview(c,items));
 }
 if(body.action==='open'){
  if(!hasOnly(body,['action','productId','options','quantity','termsVersion','campaign','expected'])||(body.expected!==undefined&&!previewToken(body.expected))||(body.campaign!==undefined&&!uuid(body.campaign))||(body.termsVersion!==undefined&&body.termsVersion!==2)||!slug(body.productId)||
    !Number.isInteger(body.quantity)||body.quantity<1||body.quantity>1000000)throw fail(400,'purchase_chat_invalid_request');
  await rate(pool,actor,'open');
  return actorTxn(pool,actor,c=>open(c,actor,body));
 }
 if(body.action==='open_group'){
  if(!hasOnly(body,['action','items','termsVersion','expected'])||(body.expected!==undefined&&!previewToken(body.expected))||(body.termsVersion!==undefined&&body.termsVersion!==2))throw fail(400,'purchase_chat_invalid_group');
  const items=normalizedGroupItems(body.items);
  await rate(pool,actor,'open');
  return actorTxn(pool,actor,c=>open(c,actor,{items,termsVersion:body.termsVersion,expected:body.expected}));
 }
 if(body.action==='read'){
  if(!hasOnly(body,['action','id','through'])||!uuid(body.id)||(body.through!=='0'&&!readCursor(body.through)))throw fail(400,'purchase_chat_invalid_request');
  await rate(pool,actor,'read');
  return actorTxn(pool,actor,async c=>{
   const {rows:[thread]}=await c.query('SELECT id FROM shop.purchase_chat_threads WHERE id=$1 FOR SHARE',[body.id]);
   if(!thread)throw fail(404,'purchase_chat_not_found');
   if(body.through!=='0'&&!(await c.query('SELECT 1 FROM shop.purchase_chat_messages WHERE thread_id=$1 AND id=$2::bigint',[body.id,body.through])).rowCount)throw fail(400,'purchase_chat_invalid_request');
   await c.query(`INSERT INTO shop.purchase_chat_reads(thread_id,account_id,last_read_id) VALUES($1,$2,$3)
    ON CONFLICT(thread_id,account_id) DO UPDATE SET last_read_id=GREATEST(shop.purchase_chat_reads.last_read_id,EXCLUDED.last_read_id)`,[body.id,actor,body.through]);
   return unreadCount(c,actor);
  });
 }
 if(['offer_terms','confirm_terms','return_line','review_line_return','complaint','review_complaint'].includes(body.action)){
  const {id,action,requestId,revision,line,quantity,decision}=body;
  const reason=typeof body.reason==='string'?body.reason.replace(/\r\n?/g,'\n'):body.reason;
  const resolution=typeof body.resolution==='string'?body.resolution.replace(/\r\n?/g,'\n'):body.resolution;
  if(!uuid(id))throw fail(400,'purchase_chat_invalid_request');
  const text=(x,max)=>typeof x==='string'&&x.trim()&&[...x.trim()].length<=max&&!/[\u0000-\u0009\u000b-\u001f\u007f]/.test(x);
  let sql,params,window;
  if(action==='offer_terms'){
   if(!hasOnly(body,['id','action','shippingFee','terms','replyDueAt','offerExpiresAt','couponCode','storeCreditMinor'])||(Object.hasOwn(body,'couponCode')&&(typeof body.couponCode!=='string'||!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(body.couponCode)))||(Object.hasOwn(body,'storeCreditMinor')&&(Object.hasOwn(body,'couponCode')||!Number.isSafeInteger(body.storeCreditMinor)||body.storeCreditMinor<1||body.storeCreditMinor>100000000))||!nMoney(body.shippingFee)||!body.terms||Array.isArray(body.terms)||typeof body.terms!=='object'||
     !hasOnly(body.terms,['city','country','method','conditions','etaEarliest','etaLatest','paymentTerms','dispatchBy'])||
     Object.values(body.terms).some(x=>typeof x!=='string'||x.length>500))throw fail(400,'purchase_chat_invalid_request');
   // Adding a code is a positive, seller-only decision for this quote, never a buyer-side deduction.
   sql=body.couponCode===undefined?'SELECT shop.purchase_chat_offer_terms($1,$2,$3::jsonb,$4::jsonb) AS outcome':
    'SELECT shop.purchase_chat_offer_reward_terms($1,$2,$3::jsonb,$4::jsonb,$5) AS outcome';
   if(body.storeCreditMinor!==undefined)sql='SELECT shop.purchase_chat_offer_store_credit($1,$2,$3::jsonb,$4::jsonb,$5::bigint) AS outcome';
   params=[id,randomUUID(),{shippingFee:body.shippingFee},body.terms];
   if(body.couponCode!==undefined)params.push(body.couponCode);
   if(body.storeCreditMinor!==undefined)params.push(body.storeCreditMinor);
   window=[shippingWindow(body.replyDueAt),shippingWindow(body.offerExpiresAt)];
  }else if(action==='confirm_terms'){
   if(!hasOnly(body,['id','action','revision'])||!uuid(revision))throw fail(400,'purchase_chat_invalid_request');
   sql='SELECT shop.purchase_chat_confirm_terms($1,$2) AS outcome';params=[id,revision];
  }else if(action==='return_line'||action==='review_line_return'){
   const review=action==='review_line_return';
   if(!uuid(requestId)||(review?(!hasOnly(body,['id','action','requestId','decision'])||!['approved','rejected'].includes(decision)):
    (!hasOnly(body,['id','action','requestId','line','quantity','reason'])||!Number.isInteger(line)||line<0||line>9||!Number.isInteger(quantity)||quantity<1||quantity>1000000||!text(reason,500))))throw fail(400,'purchase_chat_invalid_request');
   sql='SELECT shop.purchase_chat_manage_line_return($1,$2,$3,$4,$5,$6) AS outcome';params=[id,requestId,review?null:line,review?null:quantity,review?null:reason,review?decision:null];
  }else{
   const review=action==='review_complaint';
   if(!uuid(requestId)||(review?(!hasOnly(body,['id','action','requestId','resolution'])||!text(resolution,700)):
    (!hasOnly(body,['id','action','requestId','reason','photo'])||!text(reason,1200))))throw fail(400,'purchase_chat_invalid_request');
   sql='SELECT shop.purchase_chat_change_complaint($1,$2,$3,$4,$5) AS outcome';
   params=[id,requestId,review?null:reason,review||body.photo===undefined?null:complaintPng(body.photo),review?resolution:null];
  }
  await rate(pool,actor,'message');
  return actorTxn(pool,actor,async c=>{
   if(window?.some(Boolean))await c.query("SELECT set_config('eshop.shipping_reply_due',coalesce($1,''),true),set_config('eshop.shipping_offer_expiry',coalesce($2,''),true)",window);
   const {rows:[result]}=await c.query(sql,params).catch(error=>{
    if(error.code==='23514'&&['purchase_coupon_unavailable','purchase_store_credit_unavailable'].includes(error.message))throw fail(409,error.message);
    if(error.code==='23514'&&['purchase_window_invalid','purchase_offer_expired'].includes(error.message))throw fail(error.message==='purchase_offer_expired'?409:400,error.message);
    throw error;
   });
   if(result.outcome==='ok')return detail(c,actor,id);
   const failures={not_found:[404,'purchase_chat_not_found'],invalid:[400,'purchase_chat_invalid_request'],forbidden:[403,'purchase_chat_milestone_forbidden'],
    invalid_step:[409,'purchase_chat_invalid_milestone'],stale:[409,'purchase_agreement_stale'],quantity:[409,'purchase_partial_quantity'],stock_unavailable:[409,'purchase_chat_stock_limit']};
   throw fail(...(failures[result.outcome]||[409,'purchase_chat_invalid_milestone']));
  });
 }
 if(['milestone','renew_hold','cancel','return','resolve'].includes(body.action)){
  const keys={milestone:['status','quote','shipment','agreement'],renew_hold:[],cancel:['reason'],return:['reason'],resolve:['request','decision']};
  if(!hasOnly(body,['action','id',...keys[body.action]])||!uuid(body.id))throw fail(400,'purchase_chat_invalid_request');
  if(body.action==='milestone'&&(!milestones.slice(1).includes(body.status)||(Object.hasOwn(body,'quote')&&body.status!=='awaiting_payment')||(Object.hasOwn(body,'shipment')&&body.status!=='shipped')))throw fail(400,'purchase_chat_invalid_request');
  if(Object.hasOwn(body,'agreement')&&(body.status!=='awaiting_payment'||!body.agreement||typeof body.agreement!=='object'||Array.isArray(body.agreement)))throw fail(400,'purchase_chat_invalid_request');
  if(body.quote&&(!hasOnly(body.quote,['shippingFee'])||!nMoney(body.quote.shippingFee)))throw fail(400,'purchase_chat_invalid_request');
  const shipment=Object.hasOwn(body,'shipment')?normalizePurchaseShipment(body.shipment):null;
  await rate(pool,actor,'message');
  const result=await actorTxn(pool,actor,async c=>{
   const {action,id,status,...data}=body;
   if(shipment)data.shipment=shipment;
   const {rows:[result]}=await (data.agreement
    ?c.query('SELECT shop.accept_purchase_chat_delivery_agreement($1,$2::jsonb,$3::jsonb) AS outcome',[id,JSON.stringify(data.quote??{shippingFee:0}),JSON.stringify(data.agreement)])
    :c.query('SELECT shop.purchase_chat_commerce_change($1,$2,$3,$4::jsonb) AS outcome',[id,action,status??null,JSON.stringify(data)])).catch(error=>{
    if(error.code==='23514'&&['purchase_agreement_pending','purchase_partial_return_active'].includes(error.message))throw fail(409,error.message);
    throw error;
   });
   return result.outcome==='ok'?{data:await detail(c,actor,id)}:result;
  });
  if(result.data)return result.data;
  const errors={not_found:[404,'purchase_chat_not_found'],forbidden:[403,'purchase_chat_milestone_forbidden'],closed:[409,'purchase_chat_closed'],
   invalid_step:[409,'purchase_chat_invalid_milestone'],invalid:[400,'purchase_chat_invalid_request'],stock_unavailable:[409,'purchase_chat_stock_limit'],
   hold_expired:[409,'purchase_chat_hold_expired'],quote_locked:[409,'purchase_chat_quote_locked'],shipment_required:[400,'purchase_chat_shipment_required']};
  throw fail(...(errors[result.outcome]||[503,'purchase_chat_milestones_unavailable']));
 }
 if(body.action==='close'){
  if(!hasOnly(body,['action','id'])||!uuid(body.id))throw fail(400,'purchase_chat_invalid_request');
  await rate(pool,actor,'message');
  return actorTxn(pool,actor,async c=>{
   const {rows:[thread]}=await c.query(`SELECT t.id,t.milestone,(SELECT c.cancellation->>'status' FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id) AS cancellation_status
     FROM shop.purchase_chat_threads t WHERE t.id=$1 AND t.founder_id=$2 AND shop.purchase_chat_founder_active($2) FOR UPDATE`,[body.id,actor]);
   if(!thread)throw fail(404,'purchase_chat_not_found');
   if(!['requested','delivered'].includes(thread.milestone)&&thread.cancellation_status!=='approved')throw fail(409,'purchase_chat_order_active');
   await c.query('INSERT INTO shop.purchase_chat_closures(thread_id,founder_id) VALUES($1,$2) ON CONFLICT(thread_id) DO NOTHING',[body.id,actor]);
   return detail(c,actor,body.id);
  });
 }
 if(body.action==='message'){
  if(!hasOnly(body,['action','id','text'])||!uuid(body.id))throw fail(400,'purchase_chat_invalid_request');
  const text=typeof body.text==='string'?body.text.replace(/\r\n?/g,'\n').trim():'';
  if(!text||text.length>1500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))throw fail(400,'purchase_chat_invalid_message');
  await rate(pool,actor,'message');
  return actorTxn(pool,actor,async c=>{
   const lock=await c.query('SELECT id FROM shop.purchase_chat_threads WHERE id=$1 FOR UPDATE',[body.id]);
   if(!lock.rowCount)throw fail(404,'purchase_chat_not_found');
   const {rows:[thread]}=await c.query('SELECT t.id,'+replySql+' AS can_reply FROM shop.purchase_chat_threads t WHERE id=$1',[body.id]);
   if(!thread)throw fail(404,'purchase_chat_not_found');
   if(!thread.can_reply)throw fail(409,'purchase_chat_closed');
   try{
    await c.query('INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body) VALUES($1,$2,$3)',[thread.id,actor,text]);
   }catch(e){if(e.code==='42501')throw fail(409,'purchase_chat_closed');throw e;}
   await c.query('UPDATE shop.purchase_chat_threads SET updated_at=greatest(updated_at,statement_timestamp()) WHERE id=$1',[thread.id]);
   return detail(c,actor,thread.id);
  });
 }
 throw fail(400,'purchase_chat_invalid_request');
}

export async function deliveredPurchaseChats(pool,actor,{includeShipped=false}={}){
 if(!uuid(actor))throw fail(401,'unauthorized');
 return actorTxn(pool,actor,async c=>{
  const {rows}=await c.query(`WITH recent AS (
    (SELECT id,quantity,created_at,milestone,milestone_at,snapshot FROM shop.purchase_chat_threads
      WHERE buyer_id=$1 AND milestone='delivered' ORDER BY milestone_at DESC,id LIMIT 100)
    UNION ALL
    (SELECT id,quantity,created_at,milestone,milestone_at,snapshot FROM shop.purchase_chat_threads
      WHERE $2::boolean AND buyer_id=$1 AND milestone='shipped' ORDER BY milestone_at DESC,id LIMIT 100)
   ) SELECT t.*,c.shipment FROM recent t${commerceJoin} ORDER BY t.milestone_at DESC,t.id`,[actor,includeShipped]);
  return rows.map(row=>{
   const p=row.snapshot,image=asset(p.image)?p.image:null,title=asText(p.title,160)||'პროდუქტი',group=Array.isArray(p.items);
   const items=group?p.items.map(line=>({id:line.id,itemId:line.itemId,title:line.title,image:asset(line.image)?line.image:null,
    quantity:line.quantity,price:line.price,currency:line.currency,selected:line.selected})):[{id:p.id,title,image,quantity:row.quantity}];
   return {id:row.id,threadId:row.id,title,image,quantity:group?p.quantity:row.quantity,milestone:row.milestone,
    ...(row.milestone==='delivered'?{deliveredAt:iso(row.milestone_at)}:{shippedAt:iso(row.milestone_at)}),
    shipment:readShipment(row.shipment),createdAt:iso(row.created_at),items};
  });
 });
}
