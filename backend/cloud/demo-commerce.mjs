import {readReturnEvidence} from './stripe-return-evidence.mjs';
import {createHash} from 'node:crypto';
import {demoDeliveryRate} from './demo-delivery-rates.mjs';
import {stripeDeliveryRate,stripeOrderDelivery} from './stripe-order-delivery.mjs';
import {actorTxn,inquiryLine,normalizeInquiryOptions} from './purchase-chats.mjs';

const fail=(status,code)=>Object.assign(Error(code),{status});
const invalid=()=>fail(400,'demo_commerce_invalid');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const safeText=(x,max)=>typeof x==='string'&&x.trim()&&[...x.trim()].length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x)?x.trim():null;
const hasOnly=(x,keys)=>Object.keys(x).every(k=>keys.includes(k));
const roles=['buyer','seller','admin'];
const cities=new Map([['tbilisi','თბილისი'],['kutaisi','ქუთაისი'],['batumi','ბათუმი']]);
const amount=v=>Number.isSafeInteger(v)&&v>=1&&v<=10000000;
const rateSql=`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`;
const errors={unauthorized:401,forbidden:403,not_found:404,invalid:400,conflict:409,stock:409,unavailable:409,expired:409,limit:429,pending:409,store_unavailable:409,stock_unavailable:409,tracking_required:400,return_pending:409,price_changed:409,return_quote_changed:409,legacy_amount_refund:409};

export function parseDemoCheckout(body,{promotionMode=null}={}){
 const fields=['action','items','delivery','city','coupon','useCredit'];
 if(!hasOnly(body,body.action==='create'?[...fields,'id','expected','outcome']:fields)||
   !Array.isArray(body.items)||body.items.length<1||body.items.length>10||
   !['pickup','courier'].includes(body.delivery)||
   !(body.delivery==='pickup'?(body.city==null||body.city===''):cities.has(body.city))||
   !(body.coupon==null||(promotionMode==='sandbox'?typeof body.coupon==='string'&&
    (body.coupon===''||/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(body.coupon)):['','DEMO5'].includes(body.coupon)))||
   typeof body.useCredit!=='boolean'||(promotionMode==='sandbox'&&body.coupon&&body.useCredit))throw invalid();
 if(body.action==='create'&&(!uuid(body.id)||!token(body.expected)||!['approve','decline','delay'].includes(body.outcome)))throw invalid();
 const unique=new Set();
 const rows=body.items.map(x=>{
  if(!x||typeof x!=='object'||Array.isArray(x)||!hasOnly(x,['productId','quantity','options'])||
   typeof x.productId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x.productId)||
   !Number.isInteger(x.quantity)||x.quantity<1||x.quantity>99)throw invalid();
  const options=normalizeInquiryOptions(x.options??[]).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const key=JSON.stringify([x.productId,options]);
  if(unique.has(key))throw invalid();unique.add(key);
  return {productId:x.productId,quantity:x.quantity,options};
 });
 return {rows,delivery:body.delivery,city:body.city||'',coupon:body.coupon||'',useCredit:body.useCredit};
}
async function quote(c,parts,{localPayment=false,promotionMode=null,reserveCredit=false}={}){
 const {rows,delivery,city,coupon,useCredit}=parts,byStore=new Map();
 function reserve(stock,key,available,quantity){
  if(!Number.isSafeInteger(available)||available<0)throw fail(409,'demo_commerce_stock');
  const present=stock.get(key);
  stock.set(key,{key,available:Math.min(available,present?.available??available),quantity:quantity+(present?.quantity||0)});
 }
 for(const item of rows){
  const {row,snapshot:p}=await inquiryLine(c,item);
  if(localPayment&&(row.stock_verified!==true||row.payload?.testBatch!=null||row.payload?.catalogStarter===true||
    /^\[(?:სატესტო|test|demo)\]/iu.test(p.title.trim())))throw fail(409,'local_commerce_stock_unverified');
  if(p.currency!=='GEL')throw fail(409,'demo_commerce_currency');
  if(p.quantity>p.availableStock)throw fail(409,'demo_commerce_stock');
  if(!byStore.has(row.store_id))byStore.set(row.store_id,{items:[],stock:new Map(),storeName:row.store_name||''});
  const group=byStore.get(row.store_id);
  reserve(group.stock,'product:'+p.id,Number(row.available_stock),p.quantity);
  if(p.variantId)reserve(group.stock,'variant:'+p.variantId,p.availableStock,p.quantity);
  group.items.push({id:p.id,itemId:p.itemId,variantId:p.variantId,title:p.title,sku:p.sku,image:p.image,quantity:p.quantity,
   unitMinor:Math.round(p.price*100),selected:p.selected,...(p.details?{details:{color:p.details.color,size:p.details.size,weight:p.details.weight,weightGrams:p.details.weightGrams}}:{})});
 }
 if(promotionMode==='sandbox'&&(coupon||useCredit)&&byStore.size!==1)throw fail(409,'stripe_rewards_single_store');
 const groups=[],cityLabel=cities.get(city)||'';
 let remaining=useCredit&&promotionMode!=='sandbox'?300:0;
 for(const [storeId,{items,stock,storeName}] of [...byStore].sort(([a],[b])=>a<b?-1:a>b?1:0)){
  for(const s of stock.values())if(s.quantity>s.available)throw fail(409,'demo_commerce_stock');
  const {shippingMinor,minDays,maxDays,shippingSource}=await (promotionMode==='sandbox'?stripeDeliveryRate:demoDeliveryRate)(c,{productId:items[0].id,delivery,city:cityLabel});
  if(localPayment&&delivery==='courier'&&shippingSource!=='store_rate')throw fail(409,'local_commerce_shipping_unavailable');
  const subtotalMinor=items.reduce((sum,p)=>sum+p.unitMinor*p.quantity,0);
  if(!amount(subtotalMinor))throw invalid();
  let discountMinor=0,creditMinor=0;
  if(promotionMode==='sandbox'&&(coupon||useCredit)){
   // Serialize checkout reservations with other reservations and seller grants for this exact buyer/store.
   if(useCredit&&reserveCredit)await c.query("SELECT pg_advisory_xact_lock(hashtextextended('easyshop:stripe-credit:'||$1::uuid::text||':'||current_setting('eshop.storefront_actor',true)::uuid::text,0))",[storeId]);
   const {rows:[r]}=await c.query('SELECT shop.stripe_rewards_quote($1,$2,$3,$4,$5) AS result',[storeId,coupon,useCredit,subtotalMinor,shippingMinor]);
   const d=r?.result;
   if(d?.error)throw fail(409,({coupon_unavailable:'stripe_rewards_coupon_unavailable',credit_unavailable:'stripe_rewards_credit_unavailable'})[d.error]||'stripe_rewards_unavailable');
   if(!Number.isSafeInteger(d?.discountMinor)||!Number.isSafeInteger(d?.creditMinor))throw fail(503,'stripe_rewards_unavailable');
   ({discountMinor,creditMinor}=d);
  }else if(promotionMode!=='sandbox'){
   discountMinor=coupon?Math.floor(subtotalMinor*5/100):0;
   creditMinor=Math.min(remaining,Math.max(0,subtotalMinor-discountMinor-1));
   remaining-=creditMinor;
  }
  const totalMinor=subtotalMinor+shippingMinor-discountMinor-creditMinor;
  if(!amount(totalMinor))throw invalid();
  const quoteKey=hash([storeId,items.map(p=>[p.itemId,p.variantId,p.quantity,p.unitMinor]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0),delivery,city,coupon,subtotalMinor,shippingMinor,discountMinor,creditMinor,totalMinor,minDays,maxDays,shippingSource,...((coupon||useCredit)&&promotionMode==='sandbox'?[promotionMode,useCredit]:[])]);
  groups.push({items,storeId,storeName,currency:'GEL',subtotalMinor,shippingMinor,discountMinor,creditMinor,totalMinor,delivery,city:cityLabel,coupon,minDays,maxDays,shippingSource,
   stock:[...stock.values()],token:quoteKey});
 }
 if(groups.length===1)return groups[0];
 const totals=Object.fromEntries(['subtotalMinor','shippingMinor','discountMinor','creditMinor','totalMinor'].map(k=>[k,groups.reduce((sum,g)=>sum+g[k],0)]));
 if(!amount(totals.subtotalMinor)||!amount(totals.totalMinor))throw invalid();
 return {...totals,currency:'GEL',items:groups.flatMap(g=>g.items),
  kind:'marketplace_batch',groups,delivery,city:cityLabel,
  ...(promotionMode==='sandbox'?{shippingSource:delivery==='pickup'?'pickup_arrange':'store_rate'}:{}),
  minDays:promotionMode==='sandbox'?(delivery==='pickup'?null:Math.max(...groups.map(g=>g.minDays))):Math.min(...groups.map(g=>g.minDays)),
  maxDays:promotionMode==='sandbox'&&delivery==='pickup'?null:Math.max(...groups.map(g=>g.maxDays)),
  token:hash(['marketplace_batch_v1',...groups.map(g=>g.token)])};
}

function publicQuote(q){
 const {stock,groups,...fields}=q;
 return groups?{...fields,groups:groups.map(publicQuote)}:fields;
}
function normalizeAction(body){
 const {action,id}=body;
 if(!uuid(id))throw invalid();
 const role=body.role;
 if(role!==undefined&&!roles.includes(role))throw invalid();
 if(['pay','cancel','settle_seller','confirm_receipt'].includes(action)&&hasOnly(body,['action','id']))return {action,id,data:{}};
 if(action==='message'&&hasOnly(body,['action','id','text','role'])&&safeText(body.text,1000))return {action,id,data:{text:body.text.trim(),role}};
 if(action==='pickup_propose'&&hasOnly(body,['action','id','role','revision','appointmentAt','location'])&&
   ['buyer','seller'].includes(role)&&(body.revision===null||uuid(body.revision))&&
   typeof body.appointmentAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+04:00$/.test(body.appointmentAt)&&
   safeText(body.location,180)&&body.location.trim().length>=5)
  return {action,id,data:{role,revision:body.revision,appointmentAt:body.appointmentAt,location:body.location.trim()}};
 if(action==='pickup_confirm'&&hasOnly(body,['action','id','role','revision'])&&['buyer','seller'].includes(role)&&uuid(body.revision))
  return {action,id,data:{role,revision:body.revision}};
 if(action==='fulfill'&&hasOnly(body,['action','id','status','tracking','role'])&&['preparing','shipped','delivered'].includes(body.status)&&
   (body.tracking==null||body.tracking===''||typeof body.tracking==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$/.test(body.tracking)))
  return {action,id,data:{status:body.status,tracking:body.tracking||'',role}};
 if(action==='adjudicate_dispute'&&hasOnly(body,['action','id','reason','decision'])&&
   ['continue','full_refund'].includes(body.decision)&&safeText(body.reason,500)&&body.reason.trim().length>=3)
  return {action,id,data:{reason:body.reason.trim(),decision:body.decision}};
 if(['dispute','resolve_dispute'].includes(action)&&hasOnly(body,['action','id','reason'])&&safeText(body.reason,500))
  return {action,id,data:{reason:body.reason.trim()}};
 if(action==='return_quote'||action==='return_lines'){
  const quoteOnly=action==='return_quote';
  if(!hasOnly(body,quoteOnly?['action','id','lines']:['action','id','lines','expected','reason','evidenceJpeg'])||
   !Array.isArray(body.lines)||body.lines.length<1||body.lines.length>10||
   !quoteOnly&&(!safeText(body.reason,500)||body.reason.trim().length<3||typeof body.expected!=='string'||!/^[a-f0-9]{32}$/.test(body.expected)))throw invalid();
  const used=new Set();
  const lines=body.lines.map(l=>{
   if(!l||typeof l!=='object'||Array.isArray(l)||!hasOnly(l,['line','quantity'])||!Number.isInteger(l.line)||l.line<0||l.line>9||
    !Number.isInteger(l.quantity)||l.quantity<1||l.quantity>99||used.has(l.line))throw invalid();
   used.add(l.line);return {line:l.line,quantity:l.quantity};
  }).sort((a,b)=>a.line-b.line);
  return {action,id,data:{lines,...(!quoteOnly?{expected:body.expected,reason:body.reason.trim()}:{})},
   ...(Object.hasOwn(body,'evidenceJpeg')?{evidence:readReturnEvidence(body.evidenceJpeg)}:{})};
 }
 if(action==='refund'&&hasOnly(body,['action','id','returnId','decision','reason'])&&uuid(body.returnId)&&['approved','rejected'].includes(body.decision)&&safeText(body.reason,500))
  return {action,id,data:{id:body.returnId,decision:body.decision,reason:body.reason.trim()}};
 throw invalid();
}
const resultOf=async(c,action,id,data)=>(await c.query('SELECT shop.demo_commerce_settlement($1,$2,$3::jsonb) AS result',[action,id,JSON.stringify(data)])).rows[0]?.result;
const batchOf=async(c,action,id,data={})=>(await c.query('SELECT shop.demo_marketplace_checkout($1,$2,$3::jsonb) AS result',[action,id,JSON.stringify(data)])).rows[0]?.result;
const unwrap=r=>{
 if(r?.error)throw fail(Object.hasOwn(errors,r.error)?errors[r.error]:409,'demo_commerce_'+r.error);
 if(!r||r.mode!=='demo')throw fail(503,'demo_commerce_unavailable');
 return r;
};

export async function demoCommerce(pool,user,query,body=null,{localPayment=false,destination=null,stripeMode=null,promotionMode=stripeMode,stripeAftercare=false,stripeScopedWrites=false}={}){
 if(!uuid(user?.id))throw fail(401,'demo_commerce_unauthorized');
 const role=query.get('role'),id=query.get('id'),before=query.get('before'),beforeId=query.get('beforeId');
 if(role!==null&&!roles.includes(role)||id!==null&&!uuid(id)||
  (before!==null||beforeId!==null)&&(!roles.includes(role)||!uuid(beforeId)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(before||'')||!Number.isFinite(Date.parse(before))))throw invalid();
 if(body!==null&&(!body||typeof body!=='object'||Array.isArray(body)))throw invalid();
 if(body&&[...query.keys()].length)throw invalid();
 if(promotionMode==='sandbox'&&(!localPayment||body?.action==='create'&&stripeMode!=='sandbox'))throw fail(409,'stripe_provider_required');
 const returnEvidence=query.get('returnEvidence');
 if(returnEvidence!==null&&(!stripeAftercare||body||!uuid(id)||!uuid(returnEvidence)||!roles.includes(role)||
   [...query.keys()].some(k=>!['id','role','returnEvidence'].includes(k))))throw invalid();
 const category=body&&['quote','create'].includes(body.action)?body.action:body?.action==='return_quote'?'quote':body?'write':'read';
 const rate=category==='read'?60:category==='quote'?24:category==='create'?12:30;
 if(!(await pool.query(rateSql,[hash(['demo-commerce',category,user.id]),rate])).rowCount)throw fail(429,'try_again_later');
 if(localPayment&&body&&['quote','create'].includes(body.action))await pool.query('SELECT shop.expire_local_checkout_inventory()');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('lock_timeout','3000',true)",[user.id]);
  let evidenceSchema;
  const hasEvidence=async()=>evidenceSchema??=(await c.query("SELECT to_regprocedure('shop.stripe_order_return_evidence(uuid,text,uuid)') IS NOT NULL AS enabled")).rows[0]?.enabled;
  let pickupSchema;
  const hasPickup=async()=>pickupSchema??=(await c.query("SELECT to_regprocedure('shop.stripe_pickup_view(uuid,text,boolean)') IS NOT NULL AS enabled")).rows[0]?.enabled;
  const withDestination=async(result)=>{
   if(stripeAftercare&&result.order?.id&&['buyer','seller','admin'].includes(result.viewer)){
    const {rows:[row]}=await c.query('SELECT shop.stripe_order_aftercare($1,$2) AS stripe',[result.order.id,result.viewer]);
    if(row?.stripe){
     const returnEvidenceEnabled=await hasEvidence();
     if(returnEvidenceEnabled&&Array.isArray(result.order.returns)&&result.order.returns.length){
      const {rows:[evidence]}=await c.query('SELECT shop.stripe_order_return_evidence($1,$2,NULL) AS ids',[result.order.id,result.viewer]);
      const withPhoto=new Set(evidence?.ids||[]);
      result.order.returns=result.order.returns.map(r=>({...r,hasEvidence:withPhoto.has(r.id)}));
     }
     result.order={...result.order,stripeAftercare:row.stripe,returnEvidenceEnabled};
     const {rows:[windowRow]}=await c.query('SELECT shop.stripe_get_order_delivery_window($1,$2) AS window',[result.order.id,result.viewer]);
     const stripeDelivery=stripeOrderDelivery({...result.order,minDays:windowRow?.window?.minDays,maxDays:windowRow?.window?.maxDays},result.viewer);
     if(stripeDelivery?.method==='pickup'&&await hasPickup()){
      const {rows:[row]}=await c.query('SELECT shop.stripe_pickup_view($1,$2,true) AS pickup',[result.order.id,result.viewer]);
      if(row?.pickup){
       stripeDelivery.pickup=row.pickup;
       if(stripeDelivery.next==='delivered'&&(result.viewer!=='buyer'||!row.pickup.confirmedAt||result.order.disputeStatus==='open'||result.order.pendingReturn))stripeDelivery.next=null;
      }
     }
     if(stripeDelivery)result.order={...result.order,stripeDelivery};
     if(row.stripe.mode==='sandbox'){
      const {rows:[reward]}=await c.query('SELECT shop.stripe_order_rewards_points($1,$2)::int AS points',[result.order.id,result.viewer]);
      result.order.points=Number.isSafeInteger(reward?.points)?reward.points:0;
      if(Array.isArray(result.order.ledger))result.order.ledger=result.order.ledger.filter(entry=>entry.kind!=='points');
     }
    }
   }
   if(!localPayment||!result.order?.id||!['buyer','seller'].includes(result.viewer))return result;
   const addressId=result.order.kind==='marketplace_batch'&&result.viewer==='buyer'?result.order.children?.[0]?.id:result.order.id;
   if(!addressId)return result;
   const {rows:[row]}=await c.query('SELECT shop.local_checkout_get_destination($1,$2) AS destination',[addressId,result.viewer]);
   if(row?.destination)result.order={...result.order,deliveryAddress:row.destination};
   return result;
  };
  if(stripeMode&&(!localPayment||body?.action!=='create'||!['sandbox','live'].includes(stripeMode)))
   throw fail(400,'stripe_invalid_reservation');
  const saveDestination=()=>destination?c.query('SELECT shop.local_checkout_save_destination($1,$2::jsonb)',[body.id,JSON.stringify(destination)]):null;
  if(returnEvidence!==null){
   if(!await hasEvidence())throw fail(404,'demo_commerce_not_found');
   const {rows:[row]}=await c.query('SELECT shop.stripe_order_return_evidence($1,$2,$3) AS photo',[id,role,returnEvidence]);
   if(!row?.photo?.jpeg)throw fail(404,'demo_commerce_not_found');
   return row.photo;
  }
  if(!body){
   if(id&&(role===null||role==='buyer')){
    const batch=await batchOf(c,'get',id);
    if(!batch?.missing)return withDestination(unwrap(batch));
   }
   const answer=unwrap(await resultOf(c,id?'get':'list',id,{role:role||'buyer',before,beforeId}));
   if(id&&answer.viewer==='buyer'){
    const parent=await batchOf(c,'parent',id);
    if(parent?.checkoutId)answer.order.checkoutId=parent.checkoutId;
   }
   if(stripeAftercare&&!id&&Array.isArray(answer.orders)&&answer.orders.length){
    const {rows}=await c.query(`SELECT x.id, shop.stripe_order_aftercare(x.id,$2)->>'mode' AS mode
     FROM unnest($1::uuid[]) AS x(id)`,[answer.orders.map(o=>o.id),role||'buyer']);
    const modes=new Map(rows.map(r=>[r.id,r.mode]));
    const pickupIds=answer.orders.filter(o=>o.delivery==='pickup'&&modes.get(o.id)).map(o=>o.id);
    const pickupViews=new Map(pickupIds.length&&await hasPickup()?(await c.query(
     'SELECT x.id, shop.stripe_pickup_view(x.id,$2,false) AS pickup FROM unnest($1::uuid[]) x(id)',[pickupIds,role||'buyer']
    )).rows.filter(r=>r.pickup).map(r=>[r.id,r.pickup]):[]);
    answer.orders=answer.orders.map(o=>({...o,stripeMode:modes.get(o.id)||null,
     ...(pickupViews.has(o.id)?{stripePickup:pickupViews.get(o.id)}:{})}));
   }
   return withDestination(answer);
  }
  if(['quote','create'].includes(body.action)){
   const selection=parseDemoCheckout(body,{promotionMode});
   if(body.action==='create'){
    if(localPayment)await c.query("SELECT set_config('eshop.local_checkout','physical-v1',true)");
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended('easyshop:marketplace-checkout:'||$1::text,0))",[body.id]);
    const batch=await batchOf(c,'get',body.id);
    if(!batch?.missing){const record=unwrap(batch);await saveDestination();return withDestination(record);}
    const prior=await resultOf(c,'get',body.id,{role:'buyer'});
    if(prior?.mode==='demo'){await saveDestination();return withDestination(prior);}
    if(prior?.error!=='not_found')return unwrap(prior);
   }
   const q=await quote(c,selection,{localPayment,promotionMode,reserveCredit:body.action==='create'});
   if(body.action==='quote')return {mode:'demo',quote:publicQuote(q)};
   if(q.token!==body.expected)throw fail(409,'demo_commerce_price_changed');
   const record=q.groups?unwrap(await batchOf(c,'create',body.id,{groups:q.groups,outcome:body.outcome})):
    unwrap(await resultOf(c,'create',body.id,{...q,outcome:body.outcome}));
   await saveDestination();
   if(stripeMode){
    await c.query('SELECT shop.stripe_reserve_order($1,$2)',[body.id,stripeMode]);
    if(q.delivery==='courier')await c.query('SELECT shop.stripe_save_order_delivery($1,$2::jsonb)',
      [body.id,JSON.stringify(Object.fromEntries((q.groups??[q]).map(g=>[g.storeId,{minDays:g.minDays,maxDays:g.maxDays}])))] );
   }
   return withDestination(record);
  }
  const normalized=normalizeAction(body);
  if(normalized.evidence&&(!stripeScopedWrites||!stripeAftercare||!await hasEvidence()))throw fail(409,'stripe_provider_required');
  if(stripeScopedWrites&&normalized.action!=='message'){
   const {rows:[match]}=await c.query(`SELECT EXISTS(SELECT 1 FROM unnest(ARRAY['buyer','seller','admin']) AS roles(role)
     WHERE shop.stripe_order_aftercare($1,roles.role) IS NOT NULL) AS stripe`,[normalized.id]);
   if(!match?.stripe)throw fail(404,'demo_commerce_not_found');
  }

  if(['pay','cancel'].includes(normalized.action)){
   const batch=await batchOf(c,normalized.action,normalized.id);
   if(!batch?.missing)return withDestination(unwrap(batch));
   if((await batchOf(c,'parent',normalized.id))?.checkoutId)throw fail(409,'demo_commerce_batch_required');
  }
  let response;
  if(['pickup_propose','pickup_confirm'].includes(normalized.action)){
   if(!stripeAftercare||!stripeScopedWrites||!await hasPickup())throw fail(404,'demo_commerce_not_found');
   const {rows:[row]}=await c.query('SELECT shop.stripe_pickup_change($1,$2,$3,$4::jsonb) AS result',
    [normalized.id,normalized.data.role,normalized.action,JSON.stringify(normalized.data)]);
   if(!row?.result||row.result.error)throw fail(row?.result?.error==='not_found'?404:row?.result?.error==='invalid'?400:409,
    'demo_commerce_'+(row?.result?.error||'conflict'));
   response=unwrap(await resultOf(c,'get',normalized.id,{role:normalized.data.role}));
  }else response=unwrap(await resultOf(c,normalized.action,normalized.id,normalized.data));
  if(normalized.evidence){
   const selected=response.order?.returns?.filter(r=>r.status==='pending');
   if(response.viewer!=='buyer'||selected?.length!==1||!uuid(selected[0].id)||
    !(await c.query('SELECT shop.stripe_attach_return_evidence($1,$2,$3) AS saved',[normalized.id,selected[0].id,normalized.evidence])).rows[0]?.saved)
    throw fail(409,'stripe_return_evidence_conflict');
  }
  // The buyer clicking "received" is also confirming receipt. Record it in
  // the same transaction so verified reviews and store points unlock together.
  if(stripeScopedWrites&&normalized.action==='fulfill'&&normalized.data.status==='delivered'&&response.viewer==='buyer'){
   response=unwrap(await resultOf(c,'confirm_receipt',normalized.id,{}));
  }
  if(response.viewer==='buyer'&&response.order){
   const parent=await batchOf(c,'parent',normalized.id);
   if(parent?.checkoutId)response.order.checkoutId=parent.checkoutId;
  }
  return withDestination(response);
 });
}
