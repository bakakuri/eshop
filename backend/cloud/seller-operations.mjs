import {randomUUID} from 'node:crypto';
import {inspectSellerListing} from './seller-listing-tools.mjs';
import {catalogStockEvidence} from './catalog-stock-evidence.mjs';
import {assertProductBrandCategory} from './category-brands.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const stock=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const barcode=x=>typeof x==='string'&&/^[A-Za-z0-9._-]{3,80}$/.test(x);
const str=(x,max)=>typeof x==='string'&&x.trim()&&x.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x);
function validHours({zone,days}){
 try{
  return str(zone,100)&&/^(?:UTC|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/.test(zone)
   && !!new Intl.DateTimeFormat('ka',{timeZone:zone}).resolvedOptions().timeZone
   && Array.isArray(days)&&days.length===7&&days.every(d=>d===null||(
    Array.isArray(d)&&d.length===2&&d.every(t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))&&d[0]<d[1]));
 }catch{return false;}
}
export async function sellerHours(pool,id){
 if(!uuid(id))throw fail(400,'invalid_store');
 const {rows:[hours]}=await pool.query(`SELECT h.zone,h.days FROM shop.seller_business_hours h JOIN shop.seller_stores s ON s.id=h.store_id
 JOIN shop.local_users u ON u.id=s.owner_id WHERE s.id=$1 AND s.status='approved' AND NOT u.blocked`,[id]);
 return {hours:hours||null};
}
export async function sellerOperations(pool,actor,body){
 const c=await pool.connect();try{
  await c.query('BEGIN');
  if(body)await c.query('SELECT pg_advisory_xact_lock(406000)');
  const {rows:[user]}=await c.query('SELECT blocked FROM shop.local_users WHERE id=$1 FOR SHARE',[actor]);
  if(!user||user.blocked)throw fail(403,'seller_ops_forbidden');
  const {rows:[store]}=await c.query("SELECT id FROM shop.seller_stores WHERE owner_id=$1 AND status='approved' FOR SHARE",[actor]);
  if(body?.action==='mark_packed'){
   if(!uuid(body.id)||typeof body.packed!=='boolean')throw fail(400,'invalid_packing_step');
   const {rows:[result]}=await c.query('SELECT shop.seller_order_packing_mark($1,$2,$3) AS changed',[actor,body.id,body.packed]);
   if(!result.changed)throw fail(404,'not_found');
  }else if(body){
   if(!store)throw fail(403,'seller_ops_owner');
   const {action,id}=body, sid=store.id;
   if(action==='set_hours'){
    if(!validHours(body))throw fail(400,'invalid_seller_hours');
    await c.query(`INSERT INTO shop.seller_business_hours VALUES($1,$2,$3) ON CONFLICT(store_id)
     DO UPDATE SET zone=EXCLUDED.zone,days=EXCLUDED.days`,[sid,body.zone,JSON.stringify(body.days)]);
   }else if(action==='remove_hours'){
    await c.query('DELETE FROM shop.seller_business_hours WHERE store_id=$1',[sid]);
   }else if(action==='save_reply'||action==='remove_reply'){
    if(action==='save_reply'&&(!str(body.label,80)||!str(body.text,1500))||id!==undefined&&!uuid(id))throw fail(400,'invalid_seller_reply');
    if(action==='remove_reply'){
     if(!id)throw fail(400,'invalid_seller_reply');
     await c.query('DELETE FROM shop.seller_reply_templates WHERE store_id=$1 AND id=$2',[sid,id]);
    }else{
     if(!id&&(await c.query('SELECT 1 FROM shop.seller_reply_templates WHERE store_id=$1 OFFSET 29 LIMIT 1',[sid])).rowCount)throw fail(409,'seller_reply_limit');
     const values=[sid,id||randomUUID(),body.label.trim(),body.text.trim()];
     if(id){
      if(!(await c.query('UPDATE shop.seller_reply_templates SET label=$3,body=$4 WHERE store_id=$1 AND id=$2',values)).rowCount)throw fail(404,'not_found');
     }else await c.query('INSERT INTO shop.seller_reply_templates VALUES($1,$2,$3,$4)',values);
    }
   }else if(action==='add_staff'||action==='remove_staff'){
    if(!uuid(id)||id===actor)throw fail(400,'invalid_seller_staff');
    if(action==='remove_staff')await c.query('DELETE FROM shop.seller_order_staff WHERE store_id=$1 AND user_id=$2',[sid,id]);
    else{
     if((await c.query('SELECT 1 FROM shop.seller_order_staff WHERE store_id=$1 OFFSET 19 LIMIT 1',[sid])).rowCount)throw fail(409,'seller_staff_limit');
     const r=await c.query(`INSERT INTO shop.seller_order_staff SELECT $1,id FROM shop.local_users
     WHERE id=$2 AND role='customer' AND NOT blocked AND NOT is_founder
       ON CONFLICT DO NOTHING RETURNING user_id`,[sid,id]);
     if(!r.rowCount)throw fail(409,'seller_staff_unavailable');
    }
   }else if(['set_stock_settings','queue','unqueue','variant_matrix','restore'].includes(action)){
    if(typeof id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,159}$/.test(id))throw fail(400,'invalid_product');
    const {rows:[p]}=await c.query(`SELECT p.payload,p.status,d.category_id,d.brand_id::text,d.sku
     FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
     WHERE p.id=$1 AND d.seller_id=$2 AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb FOR UPDATE OF p,d`,[id,sid]);
    if(!p)throw fail(404,'not_found');
    if(action!=='restore'&&p.status==='archived'&&action!=='unqueue')throw fail(409,'seller_listing_state');
    if(action==='set_stock_settings'){
     const code=body.barcode;
     if(!stock(body.threshold)||code!==null&&!barcode(code))throw fail(400,'invalid_stock_settings');
     if(code&&(await c.query(`SELECT 1 FROM shop.seller_stock_settings WHERE store_id=$1 AND product_id<>$2 AND barcode=$3`,[sid,id,code])).rowCount)throw fail(409,'seller_barcode_taken');
     await c.query(`INSERT INTO shop.seller_stock_settings VALUES($1,$2,$3,$4) ON CONFLICT(store_id,product_id)
       DO UPDATE SET threshold=EXCLUDED.threshold,barcode=EXCLUDED.barcode`,[sid,id,body.threshold,code]);
    }else if(action==='queue'){
     if(!stock(body.target)||body.target===0)throw fail(400,'invalid_restock_target');
     await c.query(`INSERT INTO shop.seller_restock_queue(store_id,product_id,target) VALUES($1,$2,$3) ON CONFLICT(store_id,product_id)
      DO UPDATE SET target=EXCLUDED.target,updated_at=now()`,[sid,id,body.target]);
    }else if(action==='unqueue'){
     await c.query('DELETE FROM shop.seller_restock_queue WHERE store_id=$1 AND product_id=$2',[sid,id]);
    }else{
     const inv=await c.query('SELECT product_id FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
     if(!inv.rowCount)throw fail(409,'seller_quality_failed');
     if(action==='restore'){
      if(p.status!=='archived')throw fail(409,'seller_listing_state');
      if((await inspectSellerListing(c,sid,id,p.payload)).issues.some(x=>x!=='state'))throw fail(409,'seller_quality_failed');
      if(p.brand_id!==null){
       const {rows}=await c.query(`WITH RECURSIVE a AS (SELECT id,parent_id FROM shop.categories WHERE id=$1 UNION
        SELECT c.id,c.parent_id FROM shop.categories c JOIN a ON c.id=a.parent_id) SELECT id FROM a`,[p.category_id]);
       await assertProductBrandCategory(c,p.brand_id,rows.map(r=>r.id));
      }
      const {rows:[restored]}=await c.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"active\"') WHERE id=$1 RETURNING status",[id]);
      if(restored.status!=='active')throw fail(409,'seller_quality_failed');
      await c.query('DELETE FROM shop.seller_scheduled_publications WHERE product_id=$1 AND seller_id=$2',[id,sid]);
      await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'seller.product.restore',id]);
     }else{
      const {rows:variantRows}=await c.query(`SELECT v.id::text, v.options, i.on_hand, i.reserved FROM shop.variants v JOIN shop.variant_inventory i
       ON i.variant_id=v.id AND i.product_id=v.product_id WHERE v.product_id=$1 AND v.enabled ORDER BY v.id FOR UPDATE OF i`,[id]);
      const rows=body.rows;
      if(!Array.isArray(rows)||!rows.length||rows.length>150||new Set(rows.map(x=>x?.id)).size!==rows.length||
       rows.some(x=>!x||typeof x.id!=='string'||!stock(x.stock)||!stock(x.beforeStock)||!stock(x.beforeReserved)))throw fail(400,'invalid_variant_matrix');
      for(const row of rows){
       const v=variantRows.find(q=>q.id===row.id);
       if(!v||v.on_hand!==row.beforeStock||v.reserved!==row.beforeReserved)throw fail(409,'seller_matrix_changed');
       if(v.reserved>row.stock)throw fail(409,'stock_reserved');
      }
      for(const row of rows){
       if(row.stock!==row.beforeStock)await c.query('UPDATE shop.variant_inventory SET on_hand=$3 WHERE variant_id=$1 AND product_id=$2',[row.id,id,row.stock]);
      }
     }
    }
   }else throw fail(400,'invalid_action');
  }
  const {rows:[{data:manifest}]}=await c.query('SELECT shop.seller_order_manifest($1) AS data',[actor]);
  if(manifest.orders.length){
   const {rows:[r]}=await c.query('SELECT shop.seller_order_packing_read($1,$2) AS ids',[actor,manifest.orders.map(x=>x.id)]);
   const packed=new Set(r.ids);
   for(const item of manifest.orders)item.packed=packed.has(item.id);
  }
  let workspace=null;
  if(store){
   const sid=store.id;
   const products=(await c.query(`SELECT p.id,p.payload->>'title' AS title,p.status,d.sku,i.on_hand,i.reserved,i.verified,
    COALESCE(h.threshold,5) AS threshold,h.barcode, q.target,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id::text,'options',v.options,'stock',j.on_hand,'reserved',j.reserved,'verified',j.verified) ORDER BY v.id)
     FROM shop.variants v JOIN shop.variant_inventory j ON j.variant_id=v.id AND j.product_id=v.product_id
     WHERE v.product_id=p.id AND v.enabled),'[]'::jsonb) AS variants
    FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id JOIN shop.product_inventory i ON i.product_id=p.id
    LEFT JOIN shop.seller_stock_settings h ON h.product_id=p.id AND h.store_id=$1 LEFT JOIN shop.seller_restock_queue q ON q.store_id=$1 AND q.product_id=p.id
    WHERE d.seller_id=$1 AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb ORDER BY p.id LIMIT 250`,[sid])).rows;
   const evidence=await catalogStockEvidence(c,actor,sid,products.map(x=>x.id));
   for(const p of products){
    const checked=evidence?.get(p.id);
    p.available=p.on_hand-p.reserved;
    p.lastVerifiedAt=checked?.at??null;
    for(const v of p.variants){
     v.available=v.stock-v.reserved;
     v.lastVerifiedAt=checked?.variants.has(v.id)?checked.at:null;
    }
   }
   // A previous owner may see their own historical movements, never later activity from the new owner.
   const movements=(await c.query('SELECT product_id,variant_id::text,from_stock,to_stock,from_reserved,to_reserved,created_at FROM shop.seller_stock_movements WHERE store_id=$1 ORDER BY id DESC LIMIT 100',[sid])).rows;
   const templates=(await c.query('SELECT id,label,body FROM shop.seller_reply_templates WHERE store_id=$1 ORDER BY label,id',[sid])).rows;
   const staff=(await c.query('SELECT user_id AS id FROM shop.seller_order_staff WHERE store_id=$1 ORDER BY user_id',[sid])).rows;
   const hours=(await c.query('SELECT zone,days FROM shop.seller_business_hours WHERE store_id=$1',[sid])).rows[0]||null;
   workspace={products,movements,templates,staff,hours,evidenceAvailable:evidence!==null};
  }
  await c.query('COMMIT');return {manifest,workspace};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
// The chat composer must not load this seller's operational manifest or any other private data.
export async function sellerReplies(pool,actor){
 const {rows}=await pool.query(`SELECT t.id,t.label,t.body FROM shop.seller_reply_templates t
  JOIN shop.seller_stores s ON s.id=t.store_id JOIN shop.local_users u ON u.id=s.owner_id
  WHERE s.owner_id=$1 AND NOT u.blocked AND s.status='approved' ORDER BY t.label,t.id`,[actor]);
 return {templates:rows};
}
