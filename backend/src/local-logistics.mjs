import {randomUUID} from 'node:crypto';
import {refundCancelledOrder} from './local-finance.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const id=v=>{if(!uuid(v))throw fail(400,'invalid_id');return v;};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw fail(400,'invalid_text');return v.trim();};
const country=v=>{if(typeof v!=='string'||!/^[A-Z]{2}$/.test(v))throw fail(400,'invalid_country');return v;};
const methods=['courier','post','express'];
export async function deliveryQuote(c,actor,request){
 let address=null;
 if(request.addressId){const {rows:[a]}=await c.query('SELECT recipient,street,city,postal_code,country FROM shop.delivery_addresses WHERE id=$1 AND user_id=$2 AND active',[id(request.addressId),actor]);if(!a)throw fail(404,'address_not_found');address=a;}
 const {rows:[z]}=await c.query("SELECT id,active FROM shop.delivery_zones WHERE country IN ($1,'*') ORDER BY (country=$1) DESC LIMIT 1",[address?.country||'*']);
 if(!z?.active)throw fail(409,'delivery_unavailable');
 const {rows:[r]}=await c.query('SELECT pence FROM shop.delivery_rates WHERE zone_id=$1 AND method=$2 AND active',[z.id,request.shipping]);
 if(!r)throw fail(409,'delivery_unavailable');
 return {address,zoneId:z.id,method:request.shipping,pence:r.pence};
}
export async function createShipments(c,order,actor,q){
 await c.query('INSERT INTO shop.order_delivery VALUES($1,$2,$3,$4,$5)',[order,q.delivery.address?JSON.stringify(q.delivery.address):null,q.delivery.zoneId,q.delivery.method,q.delivery.pence]);
 const groups=new Map();
 for(const l of q.lines){const key=l.sellerId||null;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l);}
 for(const [seller,lines] of groups){
  const sid=randomUUID(),tracking='LOCAL-'+sid.toUpperCase();
  await c.query('INSERT INTO shop.shipments(id,order_id,seller_id,tracking) VALUES($1,$2,$3,$4)',[sid,order,seller,tracking]);
  for(const l of lines)await c.query('INSERT INTO shop.shipment_lines VALUES($1,$2,$3)',[sid,order,l.key]);
  await c.query("INSERT INTO shop.shipment_events(shipment_id,status,actor_id) VALUES($1,'processing',$2)",[sid,actor]);
 }
}
async function setShipment(c,s,next,actor){
 const transitions={processing:['prepared','cancelled'],prepared:['shipped','cancelled'],shipped:['delivered'],delivered:[],cancelled:[]};
 if(s.status===next)return;
 if(!transitions[s.status]?.includes(next))throw fail(409,'invalid_transition');
 if(['shipped','cancelled'].includes(next)){
  const {rows}=await c.query('SELECT l.product_id,l.variant_id,l.quantity FROM shop.shipment_lines sl JOIN shop.local_order_lines l USING(order_id,line_key) WHERE sl.shipment_id=$1 ORDER BY l.product_id,l.line_key',[s.id]);
  for(const l of rows){
   const consumed=next==='shipped'?l.quantity:0;
   await c.query('UPDATE shop.product_inventory SET reserved=reserved-$2,on_hand=on_hand-$3,updated_at=now() WHERE product_id=$1',[l.product_id,l.quantity,consumed]);
   if(l.variant_id)await c.query('UPDATE shop.variant_inventory SET reserved=reserved-$2,on_hand=on_hand-$3 WHERE variant_id=$1',[l.variant_id,l.quantity,consumed]);
  }
 }
 await c.query('UPDATE shop.shipments SET status=$2 WHERE id=$1',[s.id,next]);
 await c.query('INSERT INTO shop.shipment_events(shipment_id,status,actor_id) VALUES($1,$2,$3)',[s.id,next,actor]);
}
async function aggregate(c,order,actor){
 const {rows}=await c.query('SELECT status FROM shop.shipments WHERE order_id=$1',[order]);const states=rows.map(r=>r.status);
 const next=states.every(x=>x==='cancelled')?'cancelled':states.every(x=>x==='delivered')?'delivered':states.every(x=>['shipped','delivered'].includes(x))?'shipped':states.every(x=>x==='prepared')?'prepared':'processing';
 const {rows:[o]}=await c.query('SELECT status FROM shop.local_orders WHERE id=$1',[order]);
 if(o.status!==next){
  await c.query("UPDATE shop.local_orders SET status=$2,cancelled_at=CASE WHEN $2='cancelled' THEN now() ELSE NULL END WHERE id=$1",[order,next]);
  if(next==='cancelled')await refundCancelledOrder(c,order,actor);
  await c.query('INSERT INTO shop.local_order_events(order_id,status) VALUES($1,$2)',[order,next]);
 }
}
export async function bulkShipmentTransition(c,order,next,actor){
 const {rows}=await c.query('SELECT * FROM shop.shipments WHERE order_id=$1 ORDER BY id FOR UPDATE',[order]);
 if(!rows.length)return false;
 if(next==='cancelled'&&rows.some(r=>['shipped','delivered'].includes(r.status)))throw fail(409,'shipment_already_dispatched');
 // All product locks are acquired in the same order as checkout, even across shipments.
 await c.query('SELECT i.product_id FROM shop.product_inventory i WHERE i.product_id IN (SELECT product_id FROM shop.local_order_lines WHERE order_id=$1) ORDER BY i.product_id FOR UPDATE',[order]);
 for(const s of rows){if((next==='prepared'&&['shipped','delivered'].includes(s.status))||(next==='shipped'&&s.status==='delivered'))continue;await setShipment(c,s,next,actor);}
 await aggregate(c,order,actor);return true;
}
async function shipmentReport(c,actor,scope){
 const where=scope==='admin'?'true':scope==='seller'?'s.seller_id IN (SELECT id FROM shop.seller_stores WHERE owner_id=$1)':'o.user_id=$1';
 const {rows}=await c.query(`SELECT s.id,s.order_id,s.seller_id,s.tracking,s.status,s.warehouse_id,s.courier_id,w.name AS warehouse,k.name AS courier,d.method,d.rate_pence,${scope==='seller'?'NULL::jsonb':'d.address_snapshot'} AS address_snapshot,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('line_key',l.line_key,'title',l.title,'quantity',l.quantity) ORDER BY l.line_key) FROM shop.shipment_lines sl JOIN shop.local_order_lines l USING(order_id,line_key) WHERE sl.shipment_id=s.id),'[]'::jsonb) AS lines,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('status',e.status,'note',e.note,'created_at',e.created_at) ORDER BY e.id) FROM shop.shipment_events e WHERE e.shipment_id=s.id),'[]'::jsonb) AS events
 FROM shop.shipments s JOIN shop.local_orders o ON o.id=s.order_id JOIN shop.order_delivery d ON d.order_id=o.id LEFT JOIN shop.logistics_warehouses w ON w.id=s.warehouse_id LEFT JOIN shop.logistics_couriers k ON k.id=s.courier_id WHERE ${where} ORDER BY s.created_at DESC,s.id`,scope==='admin'?[]:[actor]);
 return rows;
}
async function report(c,actor,scope){
 const shipments=await shipmentReport(c,actor,scope);
 if(scope==='account'){
  const addresses=(await c.query('SELECT id,recipient,street,city,postal_code,country FROM shop.delivery_addresses WHERE user_id=$1 AND active ORDER BY id',[actor])).rows;
  const rates=(await c.query('SELECT z.country,z.active AS zone_active,r.method,r.pence,r.active FROM shop.delivery_zones z LEFT JOIN shop.delivery_rates r ON r.zone_id=z.id ORDER BY z.country,r.method')).rows;
  return {shipments,addresses,rates};
 }
 if(scope==='seller')return {shipments};
 const warehouses=(await c.query('SELECT * FROM shop.logistics_warehouses ORDER BY name,id')).rows,couriers=(await c.query('SELECT * FROM shop.logistics_couriers ORDER BY name,id')).rows,zones=(await c.query('SELECT * FROM shop.delivery_zones ORDER BY name,id')).rows,rates=(await c.query('SELECT * FROM shop.delivery_rates ORDER BY zone_id,method')).rows;
 const returns=(await c.query("SELECT l.order_id,l.line_key,l.title,l.quantity,i.condition,i.accepted_quantity FROM shop.local_order_lines l JOIN shop.test_refund_requests r ON r.order_id=l.order_id AND r.status='approved' LEFT JOIN shop.return_inspections i ON i.order_id=l.order_id AND i.line_key=l.line_key ORDER BY l.order_id,l.line_key")).rows;
 return {shipments,warehouses,couriers,zones,rates,returns};
}
export function localLogistics(pool){
 async function tx(actor,scope,fn){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   // Same administrative advisory lock as product and order operations; order row locks serialize checkout/cancellation.
   await c.query('SELECT pg_advisory_xact_lock(406000)');
   const {rows:[u]}=await c.query('SELECT role,blocked FROM shop.local_users WHERE id=$1 FOR SHARE',[actor]);
   if(!u||u.blocked||(scope==='admin'&&!['admin','order_manager'].includes(u.role)))throw fail(403,'forbidden');
   const r=await fn(c,u);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:(actor,scope)=>tx(actor,scope,c=>report(c,actor,scope)),
  change:(actor,scope,b)=>tx(actor,scope,async(c,u)=>{
   const d=b.data||{};let target='';
   if(scope==='account'){
    if(b.action==='address_save'){
     target=d.id?id(d.id):randomUUID();const fields=[str(d.recipient,100),str(d.street,200),str(d.city,100),str(d.postal_code,20),country(d.country)];
     if(d.id){if(!(await c.query('UPDATE shop.delivery_addresses SET recipient=$3,street=$4,city=$5,postal_code=$6,country=$7 WHERE id=$1 AND user_id=$2 AND active',[target,actor,...fields])).rowCount)throw fail(404,'address_not_found');}
     else await c.query('INSERT INTO shop.delivery_addresses(id,user_id,recipient,street,city,postal_code,country) VALUES($1,$2,$3,$4,$5,$6,$7)',[target,actor,...fields]);
    }else if(b.action==='address_archive'){target=id(d.id);if(!(await c.query('UPDATE shop.delivery_addresses SET active=false WHERE id=$1 AND user_id=$2',[target,actor])).rowCount)throw fail(404,'address_not_found');}
    else throw fail(403,'forbidden');
   }else if(b.action==='shipment_status'||b.action==='shipment_assign'){
    target=id(d.id);
    const {rows:[s]}=await c.query('SELECT s.*,o.user_id FROM shop.shipments s JOIN shop.local_orders o ON o.id=s.order_id WHERE s.id=$1',[target]);
    if(!s)throw fail(404,'shipment_not_found');
    if(scope==='seller'&&!(await c.query("SELECT 1 FROM shop.seller_stores WHERE id=$1 AND owner_id=$2 AND status='approved'",[s.seller_id,actor])).rowCount)throw fail(404,'shipment_not_found');
    // Do not lock buyer user row: the parent order lock is sufficient, and avoids user lock cycles.
    await c.query('SELECT id FROM shop.local_orders WHERE id=$1 FOR UPDATE',[s.order_id]);
    const {rows:[fresh]}=await c.query('SELECT * FROM shop.shipments WHERE id=$1 FOR UPDATE',[target]);
    if(b.action==='shipment_assign'){
     if(scope!=='admin'||!['processing','prepared'].includes(fresh.status))throw fail(403,'forbidden');
     for(const [table,value] of [['logistics_warehouses',d.warehouseId],['logistics_couriers',d.courierId]])if(value&&!(await c.query('SELECT 1 FROM shop.'+table+' WHERE id=$1 AND active',[id(value)])).rowCount)throw fail(400,'invalid_assignment');
     await c.query('UPDATE shop.shipments SET warehouse_id=$2,courier_id=$3 WHERE id=$1',[target,d.warehouseId||null,d.courierId||null]);
     await c.query("INSERT INTO shop.shipment_events(shipment_id,status,note,actor_id) VALUES($1,$2,'assignment',$3)",[target,fresh.status,actor]);
    }else{
     if(!['prepared','shipped','delivered'].includes(d.status))throw fail(400,'invalid_transition');
     await setShipment(c,fresh,d.status,actor);await aggregate(c,s.order_id,actor);
    }
   }else if(scope==='admin'){
    if(u.role!=='admin')throw fail(403,'forbidden');
    if(['warehouse_save','courier_save','zone_save'].includes(b.action)){
     target=d.id?id(d.id):randomUUID();if(typeof d.active!=='boolean')throw fail(400,'invalid_active');
     const name=str(d.name,100);
     if(b.action==='warehouse_save')await c.query('INSERT INTO shop.logistics_warehouses VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,address=EXCLUDED.address,active=EXCLUDED.active',[target,name,str(d.address,250),d.active]);
     if(b.action==='courier_save')await c.query('INSERT INTO shop.logistics_couriers VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,active=EXCLUDED.active',[target,name,d.active]);
     if(b.action==='zone_save')await c.query('INSERT INTO shop.delivery_zones VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,country=EXCLUDED.country,active=EXCLUDED.active',[target,name,d.country==='*'?'*':country(d.country),d.active]);
    }else if(b.action==='rate_save'){
     target=id(d.zoneId);if(!methods.includes(d.method)||!Number.isInteger(d.pence)||d.pence<0||d.pence>10000000||typeof d.active!=='boolean')throw fail(400,'invalid_rate');
     if(!(await c.query('SELECT 1 FROM shop.delivery_zones WHERE id=$1',[target])).rowCount)throw fail(404,'zone_not_found');
     await c.query('INSERT INTO shop.delivery_rates VALUES($1,$2,$3,$4) ON CONFLICT(zone_id,method) DO UPDATE SET pence=EXCLUDED.pence,active=EXCLUDED.active',[target,d.method,d.pence,d.active]);
    }else if(b.action==='inspect_return'){
     target=id(d.orderId);
     if(typeof d.lineKey!=='string'||!['resellable','damaged'].includes(d.condition)||!Number.isInteger(d.quantity)||d.quantity<0||d.condition==='damaged'&&d.quantity!==0)throw fail(400,'invalid_inspection');
     await c.query('SELECT id FROM shop.local_orders WHERE id=$1 FOR UPDATE',[target]);
     const {rows:[l]}=await c.query("SELECT l.* FROM shop.local_order_lines l JOIN shop.test_refund_requests r ON r.order_id=l.order_id AND r.status='approved' WHERE l.order_id=$1 AND l.line_key=$2",[target,d.lineKey]);
     if(!l)throw fail(404,'return_not_found');if(d.quantity>l.quantity)throw fail(400,'invalid_quantity');
     if((await c.query('SELECT 1 FROM shop.return_inspections WHERE order_id=$1 AND line_key=$2',[target,d.lineKey])).rowCount)throw fail(409,'already_inspected');
     if(d.quantity){
      await c.query('SELECT product_id FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[l.product_id]);
      if(l.variant_id&&!(await c.query('SELECT 1 FROM shop.variants WHERE id=$1 AND enabled',[l.variant_id])).rowCount)throw fail(409,'variant_unavailable');
      await c.query('UPDATE shop.product_inventory SET on_hand=on_hand+$2,updated_at=now() WHERE product_id=$1',[l.product_id,d.quantity]);
      if(l.variant_id)await c.query('UPDATE shop.variant_inventory SET on_hand=on_hand+$2 WHERE variant_id=$1',[l.variant_id,d.quantity]);
     }
     await c.query('INSERT INTO shop.return_inspections(order_id,line_key,accepted_quantity,condition,note,actor_id) VALUES($1,$2,$3,$4,$5,$6)',[target,d.lineKey,d.quantity,d.condition,typeof d.note==='string'?d.note.slice(0,500):'',actor]);
    }else throw fail(400,'invalid_action');
   }else throw fail(403,'forbidden');
   if(scope!=='account')await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'logistics.'+b.action,target]);
   return report(c,actor,scope);
  })
 };
}
