import {createHash} from 'node:crypto';
import {buildInquirySnapshot,normalizeInquiryOptions} from './purchase-chats.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const slug=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(value);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const rootsSql=`SELECT id,title,enabled FROM shop.categories
 WHERE parent_id IS NULL AND ($1::text IS NULL OR id=$1) ORDER BY position,id`;
const candidatesSql=`WITH RECURSIVE visible AS (
 SELECT id,root_id FROM shop.categories WHERE parent_id IS NULL AND ($1::text IS NULL OR id=$1)
 UNION SELECT c.id,c.root_id FROM shop.categories c JOIN visible p ON c.parent_id=p.id AND c.root_id=p.root_id WHERE c.enabled
) SELECT p.id,p.payload,d.sku,d.root_id,cat.title AS category_label,(i.on_hand-i.reserved) AS available_stock,
 EXISTS (SELECT 1 FROM shop.variants v WHERE v.product_id=p.id) AS has_variants
 FROM visible v JOIN shop.categories cat ON cat.id=v.id
 JOIN shop.product_details d ON d.category_id=v.id AND d.root_id=v.root_id
 JOIN shop.catalog_products p ON p.id=d.product_id AND p.status='active'
 JOIN shop.product_inventory i ON i.product_id=p.id AND i.on_hand>i.reserved
 JOIN shop.seller_stores s ON s.id=d.seller_id AND s.status='approved'
 JOIN shop.local_users u ON u.id=s.owner_id AND NOT u.blocked
 WHERE (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder))
  AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND NOT (p.payload ? 'testBatch') AND lower(btrim(p.title)) !~ '^\\[(სატესტო|test|demo)\\]'
  AND p.id ~ '^[a-z0-9][a-z0-9_-]{0,159}$'
 ORDER BY p.id`;
const variantsSql=`SELECT v.product_id,v.id::text,v.enabled,v.options,v.price,v.old_price,v.image_paths,
 (i.on_hand-i.reserved) AS stock FROM shop.variants v
 JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=v.product_id
 WHERE v.product_id=ANY($1::text[]) AND v.enabled AND i.on_hand>i.reserved ORDER BY v.product_id,v.id`;

export function isOrderable(row,variants){
 const product=row.payload;
 const groups=Array.isArray(product?.optionGroups)?product.optionGroups:[];
 const expectsExact=Boolean(row.has_variants||groups.length||(Array.isArray(product?.variants)&&product.variants.length));
 if(!Number.isSafeInteger(row.available_stock)||row.available_stock<1)return false;
 const usable=variants.filter(v=>v.enabled===true&&Number.isSafeInteger(v.stock)&&v.stock>0);
 const physicalSelection=options=>{
  try{
   const selection=normalizeInquiryOptions(Object.entries(options));
   const snapshot=buildInquirySnapshot(row.id,row,usable,selection,1);
   return snapshot.availableStock>=1&&(!expectsExact||snapshot.variantId!==null);
  }catch{return false;} // A malformed legacy payload cannot make an empty category publishable.
 };
 return expectsExact?usable.some(v=>physicalSelection(v.options)):physicalSelection({});
}

export async function founderCategoryReadiness(pool,actor,body=null){
 if(!uuid(actor))throw fail(403,'founder_required');
 const write=body!==null;
 if(write&&(
  typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['categoryId','confirm','previewToken'].includes(k))
  ||!slug(body.categoryId)||body.confirm!==true||typeof body.previewToken!=='string'||!/^[a-f0-9]{64}$/.test(body.previewToken)
 ))throw fail(400,'category_readiness_invalid_confirmation');
 const id=write?body.categoryId:null;
 const c=await pool.connect();
 try{
  await c.query(write?'BEGIN ISOLATION LEVEL SERIALIZABLE':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if(write)await c.query('SELECT pg_advisory_xact_lock(406000)');
  const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(write?' FOR SHARE':''),[actor]);
  if(!founder)throw fail(403,'founder_required');
  const {rows:roots}=await c.query(rootsSql+(write?' FOR UPDATE':''),[id]);
  if(write&&!roots.length)throw fail(404,'category_readiness_not_found');
  if(write&&roots[0].enabled)throw fail(409,'category_readiness_already_enabled');
  // On publish, lock stock, exact variant inventory, seller and product rows until the root update commits.
  // The same advisory lock as legacy admin writes protects moves/edits to the category tree.
  const {rows:candidates}=await c.query(candidatesSql+(write?' FOR SHARE OF p,d,i,s,u,cat':''),[id]);
  const variantsByProduct=new Map(),productsByRoot=new Map();
  const withVariants=candidates.filter(r=>r.has_variants).map(r=>r.id);
  if(withVariants.length){
   const {rows:variants}=await c.query(variantsSql+(write?' FOR SHARE OF v,i':''),[withVariants]);
   for(const v of variants){
    if(!variantsByProduct.has(v.product_id))variantsByProduct.set(v.product_id,[]);
    variantsByProduct.get(v.product_id).push(v);
   }
  }
  for(const p of candidates){
   if(!isOrderable(p,variantsByProduct.get(p.id)||[]))continue;
   if(!productsByRoot.has(p.root_id))productsByRoot.set(p.root_id,[]);
   productsByRoot.get(p.root_id).push(p.id);
  }
  // Match a reviewed root and eligible product set; never disclose the candidate product IDs.
  const categories=roots.map(r=>{
   const products=productsByRoot.get(r.id)||[];
   return {id:r.id,title:r.title,enabled:r.enabled,count:products.length,previewToken:digest([actor,r.id,r.title,r.enabled,products])};
  });
  let result={categories};
  if(write){
   const [root]=categories;
   if(root.count===0)throw fail(409,'category_readiness_empty');
   if(root.previewToken!==body.previewToken)throw fail(409,'category_readiness_changed');
   await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actor]);
   await c.query('UPDATE shop.categories SET enabled=true WHERE id=$1 AND parent_id IS NULL AND NOT enabled',[id]);
   await c.query("INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,'category.publish',$2)",[actor,id]);
   result={category:{id,title:root.title,enabled:true,count:root.count}};
  }
  await c.query('COMMIT');
  return result;
 }catch(error){
  await c.query('ROLLBACK');
  if(['40001','40P01'].includes(error.code))throw fail(409,'category_readiness_changed');
  throw error;
 }finally{c.release();}
}
