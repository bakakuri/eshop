import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {createRequire} from 'node:module';
import {liveProducts} from '../src/product-options.mjs';
import {publicCatalogProduct} from './public-catalog.mjs';

export const rehearsalOrigin='https://eshop-five-puce.vercel.app';
const providerUrl='https://easyshop-stripe-sandbox.vercel.app/api/v1/storefront/test-payment';
const failure=(status,code)=>Object.assign(Error(code),{status,code});
const variant=createRequire(import.meta.url)('../../variant-engine.js');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const sku=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const sessionRx=/^cs_test_[a-zA-Z0-9]{10,250}$/;
const eventId=x=>Number.isSafeInteger(x)&&x>0;
const digest=x=>createHash('sha256').update(x).digest('hex');
const keys=(o,...names)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));
const day=1440*60000;
const idInput=b=>uuid(b?.id);
const handoffDuration=10*60_000, handoffFormat=/^[0-9A-F]{10}$/;
const handoffDigest=(order,code)=>digest('easyshop:rehearsal:h1:'+order+':'+code);
const nextStage={unfulfilled:'preparing',preparing:'shipped',shipped:'delivered'};
const roles=new Set(['buyer','seller','admin']);
async function remote(payload){
 let r;
 try{r=await fetch(providerUrl,{method:'POST',redirect:'error',headers:{Origin:rehearsalOrigin,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(14000),body:JSON.stringify(payload)});}catch{throw failure(502,'trial_provider_unavailable');}
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw failure(r.status===410?410:r.status===409?409:502,r.status===410?'trial_provider_expired':r.status===409?'trial_selection_changed':'trial_provider_unavailable');
 return d;
}
function selection(b){
 if(!keys(b,'action','nonce','items')||!uuid(b.nonce)||!Array.isArray(b.items)||!b.items.length||b.items.length>10||
  b.items.some(l=>!keys(l,'productId','quantity','options')||!sku(l.productId)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>20||
   !Array.isArray(l.options)||l.options.length>12||l.options.some(p=>!Array.isArray(p)||p.length!==2||
    p.some(s=>typeof s!=='string'||s.length>80||!s.length))))throw failure(400,'trial_selection_invalid');
 return b.items;
}
async function quote(pool,input){
 const set=[...new Set(input.map(l=>l.productId))];
 const {rows}=await pool.query(`SELECT d.seller_id AS store,d.sku,shop.public_seller_accepts_orders(d.seller_id) AS accepts_orders, (jsonb_set(p.payload,'{stock}',to_jsonb(i.on_hand-i.reserved))||jsonb_build_object('id',p.id)) AS product
  FROM shop.catalog_products p JOIN shop.product_inventory i ON i.product_id=p.id
  JOIN shop.product_details d ON d.product_id=p.id JOIN shop.seller_stores s ON s.id=d.seller_id
  WHERE p.id=ANY($1::text[]) AND p.status='active' AND s.status='approved'`+publicCatalogProduct,[set]);
 const live=await liveProducts(pool,rows.map(r=>r.product)),catalog=new Map(live.map((p,i)=>[p.id,{p,store:rows[i].store,sku:rows[i].sku,acceptsOrders:rows[i].accepts_orders}]));
 const groups=new Map(),used=new Map(),totalByProduct=new Map();let total=0;
 for(const l of input){
  const entry=catalog.get(l.productId),p=entry?.p;
  if(!uuid(entry?.store)||p?.currency!=='GEL'||typeof p.title!=='string'||!Number.isInteger(p.stock))throw failure(409,'trial_selection_changed');
  if(entry.acceptsOrders!==true)throw failure(409,'seller_orders_paused');
  const opts=p.optionGroups?.length?variant.sharedOptions(p,JSON.stringify(l.options)):l.options.length?null:[];
  if(!opts)throw failure(409,'trial_selection_changed');
  const resolved=variant.resolve(p,Object.fromEntries(opts)), k=JSON.stringify([p.id,opts]);
  const unit=Math.round(resolved.price*100),qtt=(used.get(k)||0)+l.quantity,productQty=(totalByProduct.get(p.id)||0)+l.quantity;
  if((p.variants.length&&!resolved.match)||p.stock<productQty||resolved.stock<qtt||
    !Number.isSafeInteger(unit)||unit<100||unit>99999999)throw failure(409,'trial_selection_changed');
  used.set(k,qtt);totalByProduct.set(p.id,productQty);
  const g=groups.get(entry.store)||{storeId:entry.store,totalMinor:0,items:[]};
  const item={id:p.id,sku:entry.sku,title:p.title.slice(0,200),quantity:l.quantity,unitMinor:unit,
   image:resolved.colorPhotoMissing?null:(resolved.images||[])[0]||p.image||null,
   selectedImage:opts.length>0&&!!(resolved.images||[])[0]&&!resolved.colorPhotoMissing&&
    ((resolved.match?.images||[]).includes(resolved.images[0])||opts.some(([id,value])=>(p.optionGroups.find(g=>g.id===id)?.imagesByValue?.[value]||[]).includes(resolved.images[0]))),
   selected:opts.map(([id,value])=>({label:p.optionGroups.find(g=>g.id===id)?.label||id,value}))};
  g.items.push(item);g.totalMinor+=unit*l.quantity;total+=unit*l.quantity;groups.set(entry.store,g);
 }
 if(total>99999999)throw failure(409,'trial_selection_changed');
 return {total,carts:[...groups.values()]};
}
const base=` FROM shop.storefront_rehearsal_orders o JOIN shop.storefront_rehearsal_attempts a ON a.id=o.attempt_id
 JOIN shop.seller_stores st ON st.id=o.store_id`;
const visibility=`(($2='buyer' AND a.buyer_id=$1) OR ($2='seller' AND st.owner_id=$1 AND st.status='approved') OR $2='admin')`;
function actorRole(user,role){
 if(!uuid(user?.id))throw failure(401,'unauthorized');
 // The public session deliberately returns role=customer; only its server-issued founder bit is authoritative.
 if(!roles.has(role)||role==='admin'&&user.founder!==true)throw failure(403,'forbidden');
 return role;
}
const currentMode='sandbox';
function dto(r,role,events=[]){
 const stage=r.stage, createdAt=new Date(r.created_at).toISOString();
 return {id:r.id,role,storeId:r.store_id,storeName:r.name,stripeMode:currentMode,rehearsal:true,
  paymentStatus:'paid',fulfillmentStatus:stage,delivery:'courier',currency:'GEL',totalMinor:r.total_minor,
  shippingMinor:0,subtotalMinor:r.total_minor,createdAt,items:r.items,events};
}
async function transact(db,work){
 const c=await db.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='3000ms'");const r=await work(c);await c.query('COMMIT');return r;}
 catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
export function storefrontRehearsal(publicPool,db,{provider=remote}={}){
 async function ready(){
  const {rows:[r]}=await db.query("SELECT to_regclass('shop.storefront_rehearsal_orders') IS NOT NULL AS ready");
  return r?.ready===true;
 }
 async function start(user,b){
  const items=selection(b), snap=await quote(publicPool,items);
  const draft=await transact(db,async c=>{
   await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['trial:'+user.id]);
   const old=(await c.query('SELECT id,amount_minor,carts,session_digest FROM shop.storefront_rehearsal_attempts WHERE buyer_id=$1 AND nonce=$2',[user.id,b.nonce])).rows[0];
   if(old)throw failure(409,'trial_already_started');
   const {rows:[r]}=await c.query("SELECT count(*)::int AS n FROM shop.storefront_rehearsal_attempts WHERE buyer_id=$1 AND created_at>=now()-interval '1 hour'",[user.id]);
   if(r.n>=8)throw failure(429,'trial_rate_limit');
   const id=randomUUID();
   await c.query('INSERT INTO shop.storefront_rehearsal_attempts(id,buyer_id,nonce,amount_minor,carts) VALUES($1,$2,$3,$4,$5)',[id,user.id,b.nonce,snap.total,JSON.stringify(snap.carts)]);
   return id;
  });
  const result=await provider({action:'start',nonce:draft,items});
  let u;try{u=new URL(result.url);}catch{throw failure(502,'trial_provider_unavailable');}
  const checkout=u.pathname.match(/^\/(?:c|g)\/pay\/(cs_test_[a-zA-Z0-9]{10,250})$/);
  if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!checkout)throw failure(502,'trial_provider_unavailable');
  const stored=await db.query('UPDATE shop.storefront_rehearsal_attempts SET session_digest=$1 WHERE id=$2 AND buyer_id=$3 AND (session_digest IS NULL OR session_digest=$1)',[digest(checkout[1]),draft,user.id]);
  if(stored.rowCount!==1)throw failure(409,'trial_already_started');
  return {url:u.href};
 }
 async function finish(user,b){
  if(!keys(b,'action','session','proof')||!sessionRx.test(b.session||'')||!/^[a-f0-9]{64}$/.test(b.proof||''))throw failure(400,'trial_receipt_invalid');
  const h=digest(b.session), params=[h,user.id];
  const find=c=>c.query('SELECT * FROM shop.storefront_rehearsal_attempts WHERE session_digest=$1 AND buyer_id=$2',params);
  const attempt=(await find(db)).rows[0];
  if(!attempt)throw failure(404,'trial_receipt_not_found');
  const output=async(c,a)=>({state:'paid',amount:a.amount_minor,orders:(await c.query('SELECT id FROM shop.storefront_rehearsal_orders WHERE attempt_id=$1 ORDER BY id',[a.id])).rows.map(r=>r.id)});
  if(attempt.committed_at)return output(db,attempt);
  if(Date.now()-new Date(attempt.created_at).getTime()>2*day)throw failure(410,'trial_provider_expired');
  const result=await provider({action:'status',session:b.session,proof:b.proof});
  if(!['paid','pending','expired'].includes(result.state)||result.amount!==attempt.amount_minor)throw failure(409,'trial_receipt_invalid');
  if(result.state!=='paid')return {state:result.state,amount:result.amount};
  return transact(db,async c=>{
   const a=(await c.query('SELECT * FROM shop.storefront_rehearsal_attempts WHERE session_digest=$1 AND buyer_id=$2 FOR UPDATE',params)).rows[0];
   if(!a)throw failure(404,'trial_receipt_not_found');
   if(a.committed_at)return output(c,a);
   for(const g of a.carts){
    const id=randomUUID();
    await c.query('INSERT INTO shop.storefront_rehearsal_orders(id,attempt_id,store_id,items,total_minor) VALUES($1,$2,$3,$4,$5)',[id,a.id,g.storeId,JSON.stringify(g.items),g.totalMinor]);
    await c.query("INSERT INTO shop.storefront_rehearsal_events(order_id,kind) VALUES($1,'payment_paid')",[id]);
   }
   await c.query('UPDATE shop.storefront_rehearsal_attempts SET committed_at=now() WHERE id=$1',[a.id]);
   return output(c,a);
  });
 }
 async function commerce(user,q,body){
  const id=body?.id||q.get('id'),role=actorRole(user,body?.role||q.get('role')||'buyer');
  if(!id&&!body){
   const before=q.get('before'), key=q.get('beforeId');
   if(Boolean(before)!==Boolean(key)||(before&&(!Number.isFinite(Date.parse(before))||!uuid(key))))throw failure(400,'trial_invalid_cursor');
   const args=[user.id,role];
   if(before)args.push(before,key);
   const {rows}=await db.query('SELECT o.*,st.name'+base+' WHERE '+visibility+(before?' AND (o.created_at,o.id)<($3::timestamptz,$4::uuid)':'')+' ORDER BY o.created_at DESC,o.id DESC LIMIT 26',args);
   const page=rows.slice(0,25),last=page.at(-1);
   return {mode:'demo',orders:page.map(r=>dto(r,role)),next:rows.length>25?{before:new Date(last.created_at).toISOString(),beforeId:last.id}:null};
  }
  if(!uuid(id))throw failure(400,'trial_invalid_order');
  const result=await transact(db,async c=>{
   const row=(await c.query('SELECT o.*,st.name,a.buyer_id,st.owner_id AS seller_owner_id'+base+' WHERE '+visibility+' AND o.id=$3'+(body?' FOR UPDATE OF o':''),[user.id,role,id])).rows[0];
   if(!row)return null;
   let handoffEnabled=row.handoff_required===true;
   let handoff,issued;
   if(handoffEnabled)handoff=(await c.query('SELECT * FROM shop.storefront_rehearsal_handoffs WHERE order_id=$1',[id])).rows[0];
   if(body){
    if(!idInput(body))throw failure(400,'trial_invalid_order');
    let wanted;
    if(role==='seller'&&body.action==='fulfill'&&['preparing','shipped'].includes(body.status))wanted=body.status;
    else if(role==='buyer'&&body.action==='confirm_receipt'){
     if(handoffEnabled)throw failure(409,'trial_handoff_required');
     wanted='delivered';
    }else if(handoffEnabled&&role==='buyer'&&body.action==='issue_handoff'&&keys(body,'action','id','role')){
     if(row.stage!=='shipped')throw failure(409,'trial_stage_conflict');
     if(handoff&&new Date(handoff.expires_at).getTime()>Date.now())throw failure(429,'trial_handoff_wait');
     issued=randomBytes(5).toString('hex').toUpperCase();
     const issuedAt=new Date(),expiry=new Date(issuedAt.getTime()+handoffDuration);
     handoff=(await c.query('INSERT INTO shop.storefront_rehearsal_handoffs(order_id,digest,issued_at,expires_at) VALUES($1,$2,$3,$4) '
      +'ON CONFLICT(order_id) DO UPDATE SET digest=EXCLUDED.digest,issued_at=EXCLUDED.issued_at,expires_at=EXCLUDED.expires_at,try_count=0 RETURNING *',
      [id,handoffDigest(id,issued),issuedAt,expiry])).rows[0];
    }else if(handoffEnabled&&role==='seller'&&body.action==='verify_handoff'&&keys(body,'action','id','role','code')){
     if(row.stage!=='shipped')throw failure(409,'trial_stage_conflict');
     if(!handoff||new Date(handoff.expires_at).getTime()<=Date.now())throw failure(409,'trial_handoff_expired');
     if(handoff.try_count>=5)throw failure(429,'trial_handoff_wait');
     if(typeof body.code!=='string'||!handoffFormat.test(body.code))throw failure(400,'trial_handoff_invalid');
     if(!timingSafeEqual(Buffer.from(handoff.digest,'hex'),Buffer.from(handoffDigest(id,body.code),'hex'))){
      await c.query('UPDATE shop.storefront_rehearsal_handoffs SET try_count=try_count+1 WHERE order_id=$1',[id]);
      return {error:'trial_handoff_wrong'};
     }
     await c.query('UPDATE shop.storefront_rehearsal_handoffs SET digest=NULL,verified_at=now() WHERE order_id=$1',[id]);
     wanted='delivered';
    }else throw failure(403,'trial_action_not_allowed');
    if(wanted&&row.stage!==wanted){
     if(nextStage[row.stage]!==wanted)throw failure(409,'trial_stage_conflict');
     const canActivate=wanted==='shipped'&&row.buyer_id!==row.seller_owner_id&&Object.hasOwn(row,'handoff_required');
     if(canActivate){await c.query('UPDATE shop.storefront_rehearsal_orders SET stage=$1,handoff_required=true WHERE id=$2',[wanted,id]);handoffEnabled=true;}
     else await c.query('UPDATE shop.storefront_rehearsal_orders SET stage=$1 WHERE id=$2',[wanted,id]);
     await c.query('INSERT INTO shop.storefront_rehearsal_events(order_id,kind) VALUES($1,$2)',[id,'fulfillment_'+wanted]);
     row.stage=wanted;
    }
   }
   const {rows}=await c.query('SELECT kind,at FROM shop.storefront_rehearsal_events WHERE order_id=$1 ORDER BY id',[id]);
   const order=dto(row,role,rows.map(e=>({kind:e.kind,at:new Date(e.at).toISOString(),role:'system'})));
   if(handoffEnabled&&['buyer','seller'].includes(role)&&row.stage==='shipped'){
    const expiresAt=handoff?new Date(handoff.expires_at).toISOString():null;
    order.handoff={active:!!expiresAt&&Date.parse(expiresAt)>Date.now(),expiresAt};
    if(issued)order.handoff.code=issued; // Not persisted or emitted to any ordinary read, log, or notification.
   }
   return {mode:'demo',order};
  });
  // Only surface invalid-code errors after COMMIT so the server always counts
  // a well-formed guess, including requests repeated from multiple browsers.
  if(result?.error==='trial_handoff_wrong')throw failure(409,result.error);
  return result;
 }
 async function notices(user,q,body){
  const view=q.get('view')||'notices';if(!['notices','summary','queue'].includes(view))throw failure(400,'trial_invalid_notice');
  if(view==='queue'){actorRole(user,'admin');return {mode:'demo',queue:[],counts:{}};}
  const admin=user.founder===true;
  const sql=`SELECT e.id,e.kind,e.at,o.id AS order_id,x.role, seen.actor_id IS NOT NULL AS read `+base+`
  JOIN shop.storefront_rehearsal_events e ON e.order_id=o.id
  CROSS JOIN LATERAL (
   SELECT CASE WHEN e.kind='payment_paid' AND $2 THEN 'admin'
    WHEN e.kind='payment_paid' AND st.owner_id=$1 AND st.status='approved' THEN 'seller'
    WHEN e.kind IN ('fulfillment_shipped','fulfillment_delivered') AND a.buyer_id=$1 THEN 'buyer'
    WHEN e.kind='fulfillment_delivered' AND st.owner_id=$1 AND st.status='approved' THEN 'seller' END AS role
  ) x LEFT JOIN shop.storefront_rehearsal_seen seen ON seen.event_id=e.id AND seen.actor_id=$1
  WHERE x.role IS NOT NULL AND e.at>=now()-interval '90 days'`;
  if(body){
   const one=keys(body,'action','eventId')&&body.action==='read'&&eventId(Number(body.eventId));
   const all=keys(body,'action','seenThrough')&&body.action==='read_all'&&eventId(Number(body.seenThrough));
   if(!one&&!all)throw failure(400,'trial_invalid_notice');
   await db.query('INSERT INTO shop.storefront_rehearsal_seen(event_id,actor_id) SELECT filtered.id,$1 FROM ('+sql+(one?' AND e.id=$3':' AND e.id<=$3')+') filtered ON CONFLICT DO NOTHING',[user.id,admin,Number(one?body.eventId:body.seenThrough)]);
  }
  const {rows}=await db.query(sql+' ORDER BY e.id DESC LIMIT 60',[user.id,admin]);
  return {mode:'demo',notices:view==='summary'?[]:rows.map(r=>({eventId:Number(r.id),kind:r.kind,at:new Date(r.at).toISOString(),orderId:r.order_id,role:r.role,read:r.read,rehearsal:true})),
   unreadPayments:rows.filter(r=>!r.read).length,unreadReplies:0,seenThrough:rows.length?Number(rows[0].id):null};
 }
 return {ready,start,finish,commerce,notices};
}
