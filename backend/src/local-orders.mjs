import {marketingInput,marketingQuote,recordMarketing} from './local-marketing.mjs';
import {deliveryQuote,createShipments,bulkShipmentTransition} from './local-logistics.mjs';
import {refundCancelledOrder} from './local-finance.mjs';
import {allocateSellerLines} from './local-marketplace.mjs';
import {randomUUID} from 'node:crypto';
import {liveVariants} from './product-options.mjs';
import {createRequire} from 'node:module';
const variants=createRequire(import.meta.url)('../../variant-engine.js');
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function input(body){
 if(!Array.isArray(body.lines)||!body.lines.length||body.lines.length>100||!['courier','post','express'].includes(body.shipping))throw fail(400,'invalid_order');
 const lines=body.lines.map(l=>{
  if(!l||typeof l.key!=='string'||!l.key.length||l.key.length>4096||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>1000000)throw fail(400,'invalid_order');
  return {key:l.key,quantity:l.quantity};
 }).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 if(new Set(lines.map(l=>l.key)).size!==lines.length)throw fail(400,'duplicate_line');
 return {lines,shipping:body.shipping,...(body.addressId?{addressId:body.addressId}:{}),...marketingInput(body)};
}
export function localOrders(pool,{publicCloud=false}={}){
 async function tx(id,fn){
  const c=await pool.connect();try{await c.query('BEGIN');if(publicCloud)await c.query("SELECT set_config('eshop.profile_actor',$1,true)",[id]);const actor=await c.query("SELECT id FROM shop.local_users WHERE id=$1"+(publicCloud?' AND NOT blocked':'')+' FOR NO KEY UPDATE',[id]);if(publicCloud&&!actor.rowCount)throw fail(403,'forbidden');const r=await fn(c);await c.query('COMMIT');return r;}
  catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async function list(c,id){
  const {rows}=await c.query("SELECT o.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('id',l.line_key,'n',l.quantity,'title',l.title,'image',l.image,'unitPrice',l.unit_pence/100.0,'options',l.options) ORDER BY l.line_key) FROM shop.local_order_lines l WHERE l.order_id=o.id),'[]'::jsonb) AS lines FROM shop.local_orders o WHERE user_id=$1 ORDER BY created_at DESC,id",[id]);
  return rows.map(o=>({id:o.id,date:new Date(o.created_at).toISOString(),status:o.status,price:Number(o.total_pence)/100,subtotal:Number(o.subtotal_pence)/100,discount:Number(o.discount_pence)/100,shipping:Number(o.shipping_pence)/100,currency:o.currency,eta:'—',lines:o.lines,local:true}));
 }
 async function prepare(c,id,request){
  const {rows:cart}=await c.query('SELECT line_key,quantity,product_id FROM shop.user_cart WHERE user_id=$1',[id]);
  const byKey=new Map(cart.map(l=>[l.line_key,l]));
  const ids=[...new Set(request.lines.map(l=>{const r=byKey.get(l.key);if(!r||r.quantity!==l.quantity)throw fail(409,'cart_changed');return r.product_id;}))].sort();
  const products=new Map();
  // Lock inventory in deterministic product order across customers.
  for(const pid of ids){
   const {rows:[r]}=await c.query("SELECT p.payload,i.on_hand,i.reserved FROM shop.product_inventory i JOIN shop.catalog_products p ON p.id=i.product_id WHERE i.product_id=$1 AND p.status='active' FOR UPDATE OF i",[pid]);
   if(!r||r.payload.currency!=='GBP')throw fail(409,'product_unavailable');
   const {rows:[seller]}=await c.query('SELECT d.seller_id,s.status,s.commission_bps FROM shop.product_details d LEFT JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=$1',[pid]);
   if(seller?.seller_id&&seller.status!=='approved')throw fail(409,'product_unavailable');
   const {rows:held}=await c.query("SELECT l.line_key,sum(l.quantity)::int AS quantity FROM shop.local_order_lines l JOIN shop.local_orders o ON o.id=l.order_id WHERE l.product_id=$1 AND o.status IN ('processing','prepared') AND NOT EXISTS(SELECT 1 FROM shop.shipment_lines sl JOIN shop.shipments s ON s.id=sl.shipment_id WHERE sl.order_id=l.order_id AND sl.line_key=l.line_key AND s.status IN ('shipped','delivered','cancelled')) GROUP BY l.line_key",[pid]);
   products.set(pid,{p:await liveVariants(c,{...r.payload,stock:r.on_hand},{available:false}),sellerId:seller?.seller_id||null,commissionBps:seller?.commission_bps??0,available:r.on_hand-r.reserved,held:Object.fromEntries(held.map(x=>[x.line_key,x.quantity]))});
  }
  let subtotal=0;const lines=[];
  for(const l of request.lines){
   const pid=byKey.get(l.key).product_id,entry=products.get(pid),p=entry.p;
   const pairs=variants.decode(l.key),choices=Object.fromEntries(pairs),groups=p.optionGroups||[];
   const canonical=groups.length?pid+'~variant~'+encodeURIComponent(JSON.stringify(groups.map(g=>[g.id,choices[g.id]]))):pid;
   if(pairs.length!==groups.length||canonical!==l.key||!variants.valid(p,choices))throw fail(409,'invalid_variant');
   if(entry.available<l.quantity||variants.remaining(p,pairs,entry.held)<l.quantity)throw fail(409,'stock_limit');
   const {rows:[v]}=await c.query('SELECT v.id,v.price,v.image_paths,i.on_hand,i.reserved FROM shop.variants v LEFT JOIN shop.variant_inventory i ON i.variant_id=v.id WHERE v.product_id=$1 AND v.options=$2::jsonb AND v.enabled',[pid,JSON.stringify(choices)]);
   if(v&&v.on_hand!==null&&v.on_hand-v.reserved<l.quantity)throw fail(409,'stock_limit');
   const resolved=variants.resolve(p,choices),unit=Math.round((v?.price!=null?Number(v.price):resolved.price)*100);
   if(!Number.isSafeInteger(unit)||unit<0||!Number.isSafeInteger(subtotal+unit*l.quantity))throw fail(409,'invalid_price');
   subtotal+=unit*l.quantity;entry.available-=l.quantity;entry.held[l.key]=(entry.held[l.key]||0)+l.quantity;
   lines.push({...l,pid,choices,unit,sellerId:entry.sellerId,commissionBps:entry.commissionBps,title:p.title,image:v?.image_paths?.[0]||resolved.images[0]||p.image,variantId:v?.on_hand!=null?v.id:null});
  }
  const delivery=await deliveryQuote(c,id,request),marketing=await marketingQuote(c,id,request,subtotal),discount=marketing.total,shipping=delivery.pence;
  return {lines,subtotal,discount,shipping,total:subtotal-discount+shipping,delivery,marketing};
 }
 return {
  list:id=>tx(id,c=>list(c,id)),
  quote:(id,body)=>tx(id,async c=>{const q=await prepare(c,id,input(body));await c.query("SELECT shop.record_analytics_activity($1,'quote')",[id]);return {subtotal:q.subtotal,discount:q.discount,shipping:q.shipping,total:q.total,currency:'GBP',marketing:q.marketing};}),
  place:(id,body)=>tx(id,async c=>{
   if(!uuid(body.requestId)||!Number.isSafeInteger(body.expectedTotal))throw fail(400,'invalid_request');
   const request=input(body),fingerprint={...request,expectedTotal:body.expectedTotal};
   const {rows:[old]}=await c.query('SELECT id,request_payload=$3::jsonb AS same FROM shop.local_orders WHERE user_id=$1 AND request_id=$2',[id,body.requestId,JSON.stringify(fingerprint)]);
   if(old){if(!old.same)throw fail(409,'request_conflict');return {id:old.id,orders:await list(c,id)};}
   const q=await prepare(c,id,request);if(q.total!==body.expectedTotal)throw fail(409,'price_changed');
   const order=randomUUID();
   await c.query("INSERT INTO shop.local_orders(id,user_id,request_id,request_payload,currency,subtotal_pence,discount_pence,shipping_pence,total_pence,shipping_method) VALUES($1,$2,$3,$4,'GBP',$5,$6,$7,$8,$9)",[order,id,body.requestId,JSON.stringify(fingerprint),q.subtotal,q.discount,q.shipping,q.total,request.shipping]);
   for(const l of q.lines){
    await c.query('INSERT INTO shop.local_order_lines VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[order,l.key,l.pid,l.variantId,JSON.stringify(l.choices),l.title,l.image,l.quantity,l.unit]);
    await c.query('UPDATE shop.product_inventory SET reserved=reserved+$2,updated_at=now() WHERE product_id=$1',[l.pid,l.quantity]);
    if(l.variantId)await c.query('UPDATE shop.variant_inventory SET reserved=reserved+$2 WHERE variant_id=$1',[l.variantId,l.quantity]);
    await c.query('DELETE FROM shop.user_cart WHERE user_id=$1 AND line_key=$2',[id,l.key]);
   }
   await recordMarketing(c,order,id,q.marketing);
   await allocateSellerLines(c,order,q);
   await createShipments(c,order,id,q);
   await c.query("INSERT INTO shop.local_order_events(order_id,status) VALUES($1,'processing')",[order]);
   return {id:order,orders:await list(c,id)};
  }),
  cancel:(id,body)=>tx(id,async c=>{
   if(!uuid(body.orderId))throw fail(400,'invalid_order');
   const {rows:[o]}=await c.query('SELECT status FROM shop.local_orders WHERE id=$1 AND user_id=$2 FOR UPDATE',[body.orderId,id]);
   if(!o)throw fail(404,'order_not_found');
   if(o.status==='cancelled')return {orders:await list(c,id)};
   if(!['processing','prepared'].includes(o.status))throw fail(409,'invalid_transition');
   if(await bulkShipmentTransition(c,body.orderId,'cancelled',id))return {orders:await list(c,id)};
   const {rows}=await c.query('SELECT product_id,variant_id,quantity FROM shop.local_order_lines WHERE order_id=$1 ORDER BY product_id,line_key',[body.orderId]);
   for(const l of rows){
    await c.query('UPDATE shop.product_inventory SET reserved=reserved-$2,updated_at=now() WHERE product_id=$1',[l.product_id,l.quantity]);
    if(l.variant_id)await c.query('UPDATE shop.variant_inventory SET reserved=reserved-$2 WHERE variant_id=$1',[l.variant_id,l.quantity]);
   }
   await c.query("UPDATE shop.local_orders SET status='cancelled',cancelled_at=now() WHERE id=$1",[body.orderId]);
   await refundCancelledOrder(c,body.orderId,id);
   await c.query("INSERT INTO shop.local_order_events(order_id,status) VALUES($1,'cancelled')",[body.orderId]);
   return {orders:await list(c,id)};
  })
 };
}
