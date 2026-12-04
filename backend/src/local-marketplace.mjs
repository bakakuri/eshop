import {publicCatalogProduct} from '../cloud/public-catalog.mjs';
import {sellerFinance} from './local-finance.mjs';
import {randomUUID} from 'node:crypto';
import {liveProducts} from './product-options.mjs';
import {addPublicStockLevels} from '../cloud/public-stock-levels.mjs';
import {catalogReviewRatings} from '../cloud/catalog-review-ratings.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const name=v=>{if(typeof v!=='string'||!v.trim()||v.trim().length>100)throw fail(400,'invalid_store_name');return v.trim();};
const description=v=>{if(typeof v!=='string'||v.length>1500)throw fail(400,'invalid_description');return v;};
export async function sellerDashboard(c,actor){
 const {rows:[store]}=await c.query('SELECT id,name,description,status,commission_bps,created_at FROM shop.seller_stores WHERE owner_id=$1',[actor]);
 if(!store)return {store:null};
 const result={store,finance:await sellerFinance(c,store.id)};
 // A suspended seller can still read their own historical allocations, not mutate stock.
 const {rows:orders}=await c.query("SELECT o.id,COALESCE(sh.status,o.status) AS status,o.created_at,s.gross_pence::text,s.discount_pence::text,s.commission_bps,s.commission_pence::text,l.line_key,l.title,l.quantity,l.unit_pence::text FROM shop.seller_order_lines s JOIN shop.local_order_lines l USING(order_id,line_key) JOIN shop.local_orders o ON o.id=s.order_id LEFT JOIN shop.shipments sh ON sh.order_id=o.id AND sh.seller_id=s.seller_id WHERE s.seller_id=$1 ORDER BY o.created_at DESC,o.id,l.line_key",[store.id]);
 result.orders=orders;
 result.stats=orders.reduce((a,o)=>{if(o.status==='cancelled')return a;a.gross+=Number(o.gross_pence);a.discount+=Number(o.discount_pence);a.commission+=Number(o.commission_pence);a.net+=Number(o.gross_pence)-Number(o.discount_pence)-Number(o.commission_pence);if(o.status==='delivered')a.deliveredNet+=Number(o.gross_pence)-Number(o.discount_pence)-Number(o.commission_pence);return a;},{gross:0,discount:0,commission:0,net:0,deliveredNet:0});
 result.orderCount=new Set(orders.filter(o=>o.status!=='cancelled').map(o=>o.id)).size;
 if(store.status==='approved'){
  const {rows}=await c.query("SELECT p.payload,i.on_hand,i.reserved,d.category_id,d.brand_id::text FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id JOIN shop.product_inventory i ON i.product_id=d.product_id WHERE d.seller_id=$1 ORDER BY p.id",[store.id]);
  result.products=await liveProducts(c,rows.map(r=>({...r.payload,stock:r.on_hand,reserved:r.reserved,categoryId:r.category_id,brandId:r.brand_id})),{available:false});
  result.categories=(await c.query('SELECT id,title,parent_id FROM shop.categories WHERE enabled ORDER BY position,id')).rows;
  result.brands=(await c.query('SELECT id::text,name FROM shop.brands WHERE enabled ORDER BY name')).rows;
 }
 return result;
}
export async function sellerApplications(c){
 return (await c.query('SELECT s.id,s.owner_id,s.name,s.description,s.status,s.commission_bps,s.created_at,u.email FROM shop.seller_stores s JOIN shop.local_users u ON u.id=s.owner_id ORDER BY s.created_at DESC')).rows;
}
export async function reviewSeller(c,d){
 if(!uuid(d.id)||!['approved','rejected','suspended'].includes(d.status)||!Number.isInteger(d.commissionBps)||d.commissionBps<0||d.commissionBps>10000)throw fail(400,'invalid_seller_review');
 const {rows:[s]}=await c.query('SELECT status FROM shop.seller_stores WHERE id=$1',[d.id]);
 if(!s)throw fail(404,'seller_not_found');
 const transitions={pending:['approved','rejected'],approved:['approved','suspended'],suspended:['approved'],rejected:[]};
 if(!transitions[s.status].includes(d.status))throw fail(409,'invalid_transition');
 // Match checkout lock order: lock inventory before changing seller approval.
 await c.query('SELECT i.product_id FROM shop.product_inventory i JOIN shop.product_details d ON d.product_id=i.product_id WHERE d.seller_id=$1 ORDER BY i.product_id FOR UPDATE OF i',[d.id]);
 await c.query('UPDATE shop.seller_stores SET status=$2,commission_bps=$3,updated_at=now() WHERE id=$1',[d.id,d.status,d.commissionBps]);
 return d.id;
}
export function localMarketplace(pool,{publicCloud=false}={}){
 async function tx(actor,fn){
  const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(406000)');const {rows:[u]}=await c.query('SELECT blocked FROM shop.local_users WHERE id=$1 FOR SHARE',[actor]);if(!u||u.blocked)throw fail(403,'forbidden');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:actor=>tx(actor,c=>sellerDashboard(c,actor)),
  apply:(actor,d)=>tx(actor,async c=>{
   const title=name(d.name),desc=description(d.description??'');
   const {rows:[s]}=await c.query('SELECT id,status FROM shop.seller_stores WHERE owner_id=$1',[actor]);
   if(s){
    if(s.status==='suspended')throw fail(403,'seller_suspended');
    await c.query("UPDATE shop.seller_stores SET name=$2,description=$3,status=CASE WHEN status='rejected' THEN 'pending' ELSE status END,updated_at=now() WHERE id=$1",[s.id,title,desc]);
   }else await c.query('INSERT INTO shop.seller_stores(id,owner_id,name,description) VALUES($1,$2,$3,$4)',[randomUUID(),actor,title,desc]);
   return sellerDashboard(c,actor);
  }),
  stores:async()=>({stores:(await pool.query("SELECT id,name,description FROM shop.seller_stores WHERE status='approved' ORDER BY name,id")).rows}),
  store:async id=>{
   if(!uuid(id))throw fail(400,'invalid_id');
   const {rows:[s]}=await pool.query("SELECT id,name,description FROM shop.seller_stores WHERE id=$1 AND status='approved'",[id]);
   if(!s)throw fail(404,'store_not_found');
   const {rows}=await pool.query("SELECT jsonb_set(p.payload,'{stock}',to_jsonb(i.on_hand-i.reserved)) AS payload FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id JOIN shop.product_inventory i ON i.product_id=p.id WHERE d.seller_id=$1 AND p.status='active'"+(publicCloud?publicCatalogProduct:'')+' ORDER BY p.id',[id]);
   const products=await liveProducts(pool,rows.map(x=>x.payload));
   return {store:s,products:publicCloud?await addPublicStockLevels(pool,await catalogReviewRatings(pool,products)):products};
  }
 };
}
// Each line's share uses cumulative integer arithmetic, so all shares sum to the exact order discount.
export async function allocateSellerLines(c,order,q){
 let running=0n,allocated=0n;const allocations=[];const subtotal=BigInt(q.subtotal),discount=BigInt(q.discount);
 for(const l of q.lines){
  const gross=BigInt(l.unit)*BigInt(l.quantity);running+=gross;
  const cumulative=subtotal?running*discount/subtotal:0n,share=cumulative-allocated;allocated=cumulative;
  if(!l.sellerId)continue;
  const commission=((gross-share)*BigInt(l.commissionBps)+5000n)/10000n;
  allocations.push([order,l.key,l.sellerId,String(gross),String(share),l.commissionBps,String(commission)]);
 }
 // Writes acquire seller order-pause locks in stable store order. Discount shares
 // were computed in the original line order and therefore do not change.
 for(const row of allocations.sort((a,b)=>a[2].localeCompare(b[2])))
  await c.query('INSERT INTO shop.seller_order_lines VALUES($1,$2,$3,$4,$5,$6,$7)',row);
}
