import {publicCatalogProduct} from '../cloud/public-catalog.mjs';
import {createRequire} from 'node:module';
import {liveVariants} from './product-options.mjs';
const require=createRequire(import.meta.url),variants=require('../../variant-engine.js');
const fail=(status,message)=>Object.assign(Error(message),{status});
export function accountCommerce(pool,{publicCloud=false}={}){
 async function snapshot(c,id){
  const cart=await c.query('SELECT line_key,quantity FROM shop.user_cart WHERE user_id=$1 ORDER BY line_key',[id]);
  const wishes=await c.query('SELECT product_id FROM shop.user_wishlist WHERE user_id=$1 ORDER BY product_id',[id]);
  return {cart:Object.fromEntries(cart.rows.map(r=>[r.line_key,r.quantity])),wishes:wishes.rows.map(r=>r.product_id)};
 }
 async function transaction(id,fn){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   // Serialize all cart/wishlist changes for one account, including multiple tabs.
   if(publicCloud)await c.query("SELECT set_config('eshop.profile_actor',$1,true)",[id]);
   const actor=await c.query("SELECT id FROM shop.local_users WHERE id=$1"+(publicCloud?' AND NOT blocked':'')+' FOR NO KEY UPDATE',[id]);
   if(publicCloud&&!actor.rowCount)throw fail(403,'forbidden');
   const result=await fn(c);await c.query('COMMIT');return result;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:id=>transaction(id,c=>snapshot(c,id)),
  change:(id,body)=>transaction(id,async c=>{
   if(body.userId!==id)throw fail(409,'account_changed');
   const {action,key}=body;
   if(action==='clear-cart'){
    await c.query('DELETE FROM shop.user_cart WHERE user_id=$1',[id]);
    return snapshot(c,id);
   }
   if(typeof key!=='string'||!key.length||key.length>4096||!['add','inc','dec','remove','restore-cart-line','wish'].includes(action))throw fail(400,'invalid_action');
   const current=await snapshot(c,id);
   if(action==='remove'||action==='dec'){
    const n=Object.hasOwn(current.cart,key)?current.cart[key]:0;
    if(n){if(action==='remove'||n===1)await c.query('DELETE FROM shop.user_cart WHERE user_id=$1 AND line_key=$2',[id,key]);
    else await c.query('UPDATE shop.user_cart SET quantity=quantity-1 WHERE user_id=$1 AND line_key=$2',[id,key]);}
    const updated=await snapshot(c,id);
    return action==='remove'?{...updated,removedQuantity:n}:updated;
   }
   if(action==='restore-cart-line'&&Object.hasOwn(current.cart,key))throw fail(409,'cart_line_exists');
   if(action==='wish'&&current.wishes.includes(key)){
    await c.query('DELETE FROM shop.user_wishlist WHERE user_id=$1 AND product_id=$2',[id,key]);return snapshot(c,id);
   }
   const productId=variants.baseId(key);
   const {rows:[row]}=await c.query("SELECT p.payload,i.on_hand,i.reserved FROM shop.catalog_products p JOIN shop.product_inventory i ON i.product_id=p.id WHERE p.id=$1 AND p.status='active'"+(publicCloud?publicCatalogProduct:''),[productId]);
   if(!row)throw fail(404,'product_not_found');
   const {rows:[seller]}=await c.query('SELECT d.seller_id,s.status FROM shop.product_details d LEFT JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=$1',[productId]);if(seller?.seller_id&&seller.status!=='approved')throw fail(404,'product_not_found');
   const p=await liveVariants(c,{...row.payload,stock:Math.max(0,row.on_hand-row.reserved)});
   if(action==='wish'){
    if(key!==productId)throw fail(400,'invalid_product');
    await c.query('INSERT INTO shop.user_wishlist VALUES($1,$2) ON CONFLICT DO NOTHING',[id,productId]);return snapshot(c,id);
   }
   const groups=p.optionGroups||[],decoded=variants.decode(key),choices=Object.fromEntries(decoded);
   const pairs=groups.map(g=>[g.id,choices[g.id]]);
   if(decoded.length!==groups.length||!variants.valid(p,choices))throw fail(400,'invalid_variant');
   const canonical=groups.length?productId+'~variant~'+encodeURIComponent(JSON.stringify(pairs)):productId;
   if(key!==canonical||(action==='restore-cart-line'&&groups.length&&!variants.sharedOptions(p,JSON.stringify(pairs))))throw fail(400,'invalid_variant');
   const n=action==='inc'?1:body.quantity;
   if(!Number.isInteger(n)||n<1||n>1000000)throw fail(400,'invalid_quantity');
   if(variants.remaining(p,pairs,current.cart)<n)throw fail(409,'stock_limit');
   await c.query('INSERT INTO shop.user_cart(user_id,line_key,product_id,quantity) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,line_key) DO UPDATE SET quantity=shop.user_cart.quantity+EXCLUDED.quantity',[id,key,productId,n]);
   return snapshot(c,id);
  })
 };
}
