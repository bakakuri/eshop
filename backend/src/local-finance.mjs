import {earnMarketing,restoreMarketing} from './local-marketing.mjs';
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const money=n=>String(n);
async function events(c,id){return (await c.query('SELECT id,kind,amount_pence::text FROM shop.test_financial_events WHERE order_id=$1',[id])).rows;}
async function writeEvent(c,order,actor,kind){
 const id=randomUUID();
 let entries;
 if(kind==='capture'){
  entries=(await c.query('SELECT seller_id,sum(gross_pence-discount_pence-commission_pence)::text AS net_pence,sum(commission_pence)::text AS commission_pence FROM shop.seller_order_lines WHERE order_id=$1 GROUP BY seller_id ORDER BY seller_id',[order.id])).rows;
 }else{
  entries=(await c.query("SELECT l.seller_id,l.net_pence::text,l.commission_pence::text FROM shop.test_seller_ledger l JOIN shop.test_financial_events e ON e.id=l.event_id WHERE e.order_id=$1 AND e.kind='capture' ORDER BY l.seller_id",[order.id])).rows;
 }
 const seller=entries.reduce((a,r)=>a+BigInt(r.net_pence),0n),fee=entries.reduce((a,r)=>a+BigInt(r.commission_pence),0n);
 const amount=BigInt(order.total_pence),platform=amount-seller;
 if(platform<fee)throw fail(409,'invalid_allocation');
 await c.query('INSERT INTO shop.test_financial_events(id,order_id,kind,amount_pence,seller_pence,platform_pence,commission_pence,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,order.id,kind,money(amount),money(seller),money(platform),money(fee),actor]);
 for(const r of entries)await c.query('INSERT INTO shop.test_seller_ledger VALUES($1,$2,$3,$4)',[id,r.seller_id,r.net_pence,r.commission_pence]);
 if(kind==='capture'){await c.query('INSERT INTO shop.test_invoices(order_id) VALUES($1)',[order.id]);await earnMarketing(c,order.id);}else await restoreMarketing(c,order.id);
}
// Caller holds the order row lock and transaction. Cancellation and refund are atomic.
export async function refundCancelledOrder(c,id,actor){
 const {rows:[order]}=await c.query('SELECT id,total_pence,status FROM shop.local_orders WHERE id=$1 FOR UPDATE',[id]);
 if(!order||order.status!=='cancelled')throw fail(409,'invalid_transition');
 const e=await events(c,id);
 if(e.some(x=>x.kind==='capture')&&!e.some(x=>x.kind==='refund'))await writeEvent(c,order,actor,'refund');
 else await restoreMarketing(c,id);
}
export async function sellerFinance(c,id){
 const {rows:[totals]}=await c.query(`SELECT
 COALESCE(sum(l.net_pence) FILTER(WHERE e.kind='capture'),0)::text AS captured,
 COALESCE(sum(l.net_pence) FILTER(WHERE e.kind='refund'),0)::text AS refunded,
 COALESCE(sum(CASE WHEN e.kind='capture' THEN l.commission_pence ELSE -l.commission_pence END),0)::text AS commission,
 COALESCE(sum(CASE WHEN e.kind='capture' THEN l.net_pence ELSE -l.net_pence END) FILTER(WHERE COALESCE(sh.status,o.status)='delivered'),0)::text AS delivered_balance,
 COALESCE(sum(CASE WHEN e.kind='capture' THEN l.net_pence ELSE -l.net_pence END) FILTER(WHERE COALESCE(sh.status,o.status) IN ('processing','prepared','shipped')),0)::text AS pending_balance
 FROM shop.test_seller_ledger l JOIN shop.test_financial_events e ON e.id=l.event_id JOIN shop.local_orders o ON o.id=e.order_id LEFT JOIN shop.shipments sh ON sh.order_id=o.id AND sh.seller_id=l.seller_id WHERE l.seller_id=$1`,[id]);
 const {rows:journal}=await c.query("SELECT e.id,e.order_id,e.kind,e.created_at,l.net_pence::text,l.commission_pence::text FROM shop.test_seller_ledger l JOIN shop.test_financial_events e ON e.id=l.event_id WHERE l.seller_id=$1 ORDER BY e.created_at DESC,e.id",[id]);
 return {totals,journal};
}
async function accountReport(c,id){
 const {rows:orders}=await c.query(`SELECT o.id,o.status,o.created_at,o.subtotal_pence::text,o.discount_pence::text,o.shipping_pence::text,o.total_pence::text,
 CASE WHEN EXISTS(SELECT 1 FROM shop.test_financial_events e WHERE e.order_id=o.id AND e.kind='refund') THEN 'refunded' WHEN EXISTS(SELECT 1 FROM shop.test_financial_events e WHERE e.order_id=o.id AND e.kind='capture') THEN 'paid' ELSE 'unpaid' END AS payment_status,
 i.invoice_no::text,i.issued_at,r.status AS refund_status,r.reason,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('title',l.title,'quantity',l.quantity,'unit_pence',l.unit_pence::text,'options',l.options) ORDER BY l.line_key) FROM shop.local_order_lines l WHERE l.order_id=o.id),'[]'::jsonb) AS lines
 FROM shop.local_orders o LEFT JOIN shop.test_invoices i ON i.order_id=o.id LEFT JOIN shop.test_refund_requests r ON r.order_id=o.id WHERE o.user_id=$1 ORDER BY o.created_at DESC,o.id`,[id]);
 const {rows:journal}=await c.query('SELECT e.id,e.order_id,e.kind,e.amount_pence::text,e.created_at FROM shop.test_financial_events e JOIN shop.local_orders o ON o.id=e.order_id WHERE o.user_id=$1 ORDER BY e.created_at DESC,e.id',[id]);
 const {rows:attempts}=await c.query('SELECT request_id,order_id,outcome,created_at FROM shop.test_payment_attempts WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200',[id]);
 return {orders,journal,attempts,mode:'test'};
}
async function adminReport(c){
 const {rows:[totals]}=await c.query(`SELECT COALESCE(sum(amount_pence) FILTER(WHERE kind='capture'),0)::text AS captured,
 COALESCE(sum(amount_pence) FILTER(WHERE kind='refund'),0)::text AS refunded,
 COALESCE(sum(CASE WHEN kind='capture' THEN amount_pence ELSE -amount_pence END),0)::text AS net,
 COALESCE(sum(CASE WHEN kind='capture' THEN seller_pence ELSE -seller_pence END),0)::text AS sellers,
 COALESCE(sum(CASE WHEN kind='capture' THEN platform_pence ELSE -platform_pence END),0)::text AS platform,
 COALESCE(sum(CASE WHEN kind='capture' THEN commission_pence ELSE -commission_pence END),0)::text AS commission FROM shop.test_financial_events`);
 const {rows:journal}=await c.query('SELECT id,order_id,kind,amount_pence::text,seller_pence::text,platform_pence::text,commission_pence::text,created_at FROM shop.test_financial_events ORDER BY created_at DESC,id');
 const {rows:refunds}=await c.query('SELECT r.id,r.order_id,r.status,r.reason,r.created_at,r.reviewed_at,o.total_pence::text FROM shop.test_refund_requests r JOIN shop.local_orders o ON o.id=r.order_id ORDER BY r.created_at DESC');
 const {rows:invoices}=await c.query("SELECT i.invoice_no::text,i.order_id,i.issued_at,o.total_pence::text,EXISTS(SELECT 1 FROM shop.test_financial_events e WHERE e.order_id=o.id AND e.kind='refund') AS refunded FROM shop.test_invoices i JOIN shop.local_orders o ON o.id=i.order_id ORDER BY i.invoice_no DESC");
 const {rows:sellers}=await c.query(`SELECT s.id,s.name,
 COALESCE(sum(CASE WHEN e.kind='capture' THEN l.net_pence ELSE -l.net_pence END) FILTER(WHERE COALESCE(sh.status,o.status)='delivered'),0)::text AS delivered_balance,
 COALESCE(sum(CASE WHEN e.kind='capture' THEN l.net_pence ELSE -l.net_pence END) FILTER(WHERE COALESCE(sh.status,o.status) IN ('processing','prepared','shipped')),0)::text AS pending_balance
 FROM shop.seller_stores s LEFT JOIN shop.test_seller_ledger l ON l.seller_id=s.id LEFT JOIN shop.test_financial_events e ON e.id=l.event_id LEFT JOIN shop.local_orders o ON o.id=e.order_id LEFT JOIN shop.shipments sh ON sh.order_id=o.id AND sh.seller_id=s.id GROUP BY s.id ORDER BY s.name,s.id`);
 return {totals,journal,refunds,invoices,sellers,mode:'test'};
}
export function localFinance(pool){
 async function tx(actor,admin,fn){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   const {rows:[u]}=await c.query('SELECT role,blocked FROM shop.local_users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
   if(!u||u.blocked||(admin&&u.role!=='admin'))throw fail(403,'forbidden');
   const r=await fn(c);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async function owned(c,actor,id){
  if(!uuid(id))throw fail(400,'invalid_order');
  const {rows:[o]}=await c.query('SELECT id,status,total_pence FROM shop.local_orders WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,actor]);
  if(!o)throw fail(404,'order_not_found');return o;
 }
 return {
  account:actor=>tx(actor,false,c=>accountReport(c,actor)),
  admin:actor=>tx(actor,true,c=>adminReport(c)),
  change:(actor,b)=>tx(actor,false,async c=>{
   if(b.action==='pay'){
    if(!uuid(b.requestId)||!['success','declined'].includes(b.outcome))throw fail(400,'invalid_payment');
    const order=await owned(c,actor,b.orderId);
    const {rows:[old]}=await c.query('SELECT order_id,outcome FROM shop.test_payment_attempts WHERE user_id=$1 AND request_id=$2',[actor,b.requestId]);
    if(old){if(old.order_id!==order.id||old.outcome!==b.outcome)throw fail(409,'request_conflict');return accountReport(c,actor);}
    if(order.status==='cancelled')throw fail(409,'invalid_transition');
    if((await events(c,order.id)).length)throw fail(409,'already_paid');
    if(b.outcome==='success')await writeEvent(c,order,actor,'capture');
    await c.query('INSERT INTO shop.test_payment_attempts(user_id,request_id,order_id,outcome) VALUES($1,$2,$3,$4)',[actor,b.requestId,order.id,b.outcome]);
   }else if(b.action==='refund_request'){
    const order=await owned(c,actor,b.orderId);
    if(order.status!=='delivered')throw fail(409,'delivery_required');
    const e=await events(c,order.id);if(!e.some(x=>x.kind==='capture')||e.some(x=>x.kind==='refund'))throw fail(409,'not_refundable');
    if(typeof b.reason!=='string'||!b.reason.trim()||b.reason.trim().length>500)throw fail(400,'invalid_reason');
    const {rows:[old]}=await c.query('SELECT status,reason FROM shop.test_refund_requests WHERE order_id=$1',[order.id]);
    if(old){if(old.status==='pending'&&old.reason===b.reason.trim())return accountReport(c,actor);throw fail(409,'request_exists');}
    await c.query('INSERT INTO shop.test_refund_requests(id,order_id,reason) VALUES($1,$2,$3)',[randomUUID(),order.id,b.reason.trim()]);
   }else throw fail(400,'invalid_action');
   return accountReport(c,actor);
  }),
  review:(actor,b)=>tx(actor,true,async c=>{
   if(b.action!=='review'||!uuid(b.requestId)||!['approved','rejected'].includes(b.status))throw fail(400,'invalid_review');
   const {rows:[r]}=await c.query('SELECT id,order_id,status FROM shop.test_refund_requests WHERE id=$1 FOR UPDATE',[b.requestId]);
   if(!r)throw fail(404,'request_not_found');
   if(r.status===b.status)return adminReport(c);
   if(r.status!=='pending')throw fail(409,'invalid_transition');
   const {rows:[o]}=await c.query('SELECT id,status,total_pence FROM shop.local_orders WHERE id=$1 FOR UPDATE',[r.order_id]);
   if(o.status!=='delivered')throw fail(409,'delivery_required');
   const e=await events(c,o.id);if(!e.some(x=>x.kind==='capture')||e.some(x=>x.kind==='refund'))throw fail(409,'not_refundable');
   if(b.status==='approved')await writeEvent(c,o,actor,'refund');
   await c.query('UPDATE shop.test_refund_requests SET status=$2,reviewed_at=now(),reviewed_by=$3 WHERE id=$1',[r.id,b.status,actor]);
   await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'finance.refund.'+b.status,r.id]);
   return adminReport(c);
  })
 };
}
