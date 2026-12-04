import {createHash,randomUUID} from 'node:crypto';
import {publicCatalogProduct} from './public-catalog.mjs';
import {scopedSellerImages,assertSellerPhotoLimit} from './seller-catalog.mjs';
import {gallery} from '../src/product-options.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const skuKey=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const sha=/^[a-f0-9]{64}$/;
export function checkSellerRevisionInput(action,d){
 if(!d||!skuKey.test(typeof d.id==='string'?d.id:'')||
   !['read','save','publish','discard','qr'].includes(action))throw fail(400,'seller_revision_invalid');
 const fields=['id',...(['save','publish','discard'].includes(action)?['revision']:[]),...(action==='save'?['base','description','images']:[])];
 if(Object.keys(d).some(k=>!fields.includes(k)))throw fail(400,'seller_revision_invalid');
 const rev=d.revision;
 if((action==='save'&&rev!==null&&!(typeof rev==='string'&&uuid.test(rev)))||
   (['publish','discard'].includes(action)&&!(typeof rev==='string'&&uuid.test(rev))))throw fail(400,'seller_revision_invalid');
 if(action==='save'&&(!sha.test(typeof d.base==='string'?d.base:'')||typeof d.description!=='string'||
   d.description.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(d.description)||
   !Array.isArray(d.images)||d.images.length<1||d.images.length>5||d.images.some(x=>typeof x!=='string'||x.length>300)))throw fail(400,'seller_revision_invalid');
 return d;
}
const productImages=x=>Array.isArray(x.images)&&x.images.length?x.images:x.image?[x.image]:[];
const view=x=>x?{revision:x.revision,base:x.base_hash,description:x.description,images:x.images,updatedAt:x.updated_at}:null;
const liveData=(p,base)=>({base,description:String(p.description||'').slice(0,2000),images:productImages(p)});
export async function sellerLiveRevision(c,sellerId,actor,action,d){
 checkSellerRevisionInput(action,d);
 await c.query("SELECT set_config('eshop.live_revision_actor',$1,true),set_config('eshop.live_revision_store',$2,true)",[actor,sellerId]);
 const {rows:[row]}=await c.query(`SELECT p.payload,d.category_id,d.brand_id::text,d.sku
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 WHERE p.id=$1 AND d.seller_id=$2 AND p.status='active'`+publicCatalogProduct+
 (['read','qr'].includes(action)?'':' FOR UPDATE OF p, d'),[d.id,sellerId]);
 if(!row)throw fail(404,'not_found');
 if(action==='qr')return {url:'https://eshop-five-puce.vercel.app/#/detail?id='+encodeURIComponent(d.id)};
 const old=row.payload;
 const base=createHash('sha256').update(JSON.stringify([old,row.category_id,row.brand_id,row.sku,sellerId])).digest('hex');
 const {rows:[existing]}=await c.query('SELECT revision,base_hash,description,images,updated_at FROM shop.seller_live_revisions WHERE product_id=$1',[d.id]);
 const state=revision=>({productId:d.id,current:liveData(old,base),draft:revision,stale:!!revision&&revision.base!==base});
 if(action==='read')return state(view(existing));
 if((existing?.revision||null)!==d.revision)throw fail(409,'seller_revision_changed');
 if(action==='discard'){
  await c.query('DELETE FROM shop.seller_live_revisions WHERE product_id=$1',[d.id]);
  return state(null);
 }
 const candidate=action==='publish'?existing:d;
 if((action==='publish'?existing?.base_hash:d.base)!==base||existing&&existing.base_hash!==base)throw fail(409,'seller_revision_stale');
 const images=await gallery(c,candidate.images,scopedSellerImages(sellerId,old));
 assertSellerPhotoLimit({...old,image:images[0],images},old);
 if(action==='save'){
  const values=[d.id,sellerId,actor,randomUUID(),base,d.description.trim(),images];
  const {rows:[saved]}=await c.query(`INSERT INTO shop.seller_live_revisions(product_id,seller_store_id,owner_id,revision,base_hash,description,images)
   VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(product_id) DO UPDATE SET revision=EXCLUDED.revision,
   base_hash=EXCLUDED.base_hash,description=EXCLUDED.description,images=EXCLUDED.images,updated_at=statement_timestamp()
   RETURNING revision,base_hash,description,images,updated_at`,values);
  return state(view(saved));
 }
 const description=existing.description;
 await c.query(`UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('description',$2::text,'images',to_jsonb($3::text[]),'image',$3[1]) WHERE id=$1`,[d.id,description,images]);
 await c.query('DELETE FROM shop.product_images WHERE product_id=$1',[d.id]);
 for(const [i,image] of images.entries())await c.query('INSERT INTO shop.product_images VALUES($1,$2,$3)',[d.id,i,image]);
 await c.query('DELETE FROM shop.seller_live_revisions WHERE product_id=$1',[d.id]);
 await c.query("INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,'seller.product.publish_revision',$2)",[actor,d.id]);
 return {productId:d.id,published:true};
}
