import {mediaObjectColumns,readMediaObject} from './private-media-objects.mjs';
import {checkSellerImportInput} from './seller-import.mjs';
import {checkSellerBulk} from './seller-bulk.mjs';
import {checkSellerEditorRevision} from './seller-editor-drafts.mjs';
import {adminCategoryBrands,storefrontCategoryBrands} from './category-brands.mjs';
import {createHash} from 'node:crypto';
import {mediaPattern,sellerMediaLibraryLimit,validateImage} from '../src/local-media.mjs';
import {liveProducts} from '../src/product-options.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
export const sellerMediaMax=2900000;
const skuKey=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const sha=/^[a-f0-9]{64}$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const fields={
 'product:save':['id','title','sku','price','oldPrice','stock','categoryId','brandId','image','images','description','optionGroups','variants','weightGrams','specifications','editorDraftRevision','sellerReturnsPolicy','sellerWarrantyPolicy'],
 'bulk:update':['rows'],'bulk:preview':['rows'],
 'seller-import:preview':['rows','storeId'],'seller-import:create':['rows','storeId'],
 'draft:save':['revision','form'],'draft:discard':['revision'],
 'revision:read':['id'],'revision:save':['id','base','revision','description','images'],
 'revision:publish':['id','revision'],'revision:discard':['id','revision'],'revision:qr':['id'],
 'product:stock':['id','stock'],'product:archive':['id'],'product:publish':['id'],'product:quality':['id'],'product:duplicate':['id'],'product:schedule':['id','publishAt'],'product:unschedule':['id'],
 'media:upload':['filename','base64'],'media:archive':['hash','archived']
};
export function checkSellerCatalogInput(body){
 if(!object(body)||Object.keys(body).some(k=>!['entity','action','data'].includes(k))||!object(body.data))throw fail(400,'seller_invalid_catalog_request');
 const key=body.entity+':'+body.action, allowed=Object.hasOwn(fields,key)?fields[key]:null;
 if(!allowed||Object.keys(body.data).some(k=>!allowed.includes(k)))throw fail(400,'seller_invalid_catalog_request');
 if(body.entity==='bulk')checkSellerBulk(body.data);
 if(body.entity==='seller-import')checkSellerImportInput(body.data);
 if(body.entity==='draft')checkSellerEditorRevision(body.data.revision,body.action==='save');
 if(body.entity==='product'){
  if(Object.hasOwn(body.data,'editorDraftRevision')){if(body.action!=='save'||Object.hasOwn(body.data,'id'))throw fail(400,'seller_invalid_catalog_request');checkSellerEditorRevision(body.data.editorDraftRevision);}
  if(body.action!=='save'&&!skuKey.test(typeof body.data.id==='string'?body.data.id:''))throw fail(400,'seller_invalid_catalog_request');
  if(body.data.id!==undefined&&(typeof body.data.id!=='string'||!skuKey.test(body.data.id)))throw fail(400,'seller_invalid_catalog_request');
 }else if(body.entity==='media'&&body.action==='archive'&&(typeof body.data.hash!=='string'||!sha.test(body.data.hash)||typeof body.data.archived!=='boolean'))throw fail(400,'seller_invalid_catalog_request');
 return body;
}

const rateSql=`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/$3)*$3),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`;
export async function sellerCatalogRate(pool,actor,verb){
 const [limit,seconds]={read:[40,60],preview:[40,10],importPreview:[15,60],importCreate:[5,60],write:[20,60],draft:[30,60],upload:[10,600]}[verb];
 const key=createHash('sha256').update('eshop-seller-catalog-rate:v1:'+verb+':'+actor).digest('hex');
 if(!(await pool.query(rateSql,[key,limit,seconds])).rowCount)throw fail(429,'try_again_later');
}

const array=x=>Array.isArray(x)?x:[];
const imagePath=x=>typeof x==='string'&&x.length<=300&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(x);
function imageReferences(p){
 return [p?.image,...array(p?.images),...array(p?.variants).flatMap(v=>array(v?.images)),
  ...array(p?.optionGroups).flatMap(g=>Object.values(g?.imagesByValue||{}).flat())].filter(imagePath);
}
const paths=(values,visible)=>Array.isArray(values)?values.filter(x=>typeof x==='string'&&visible(x)):[];
function sanitizeProductPhotos(product,visible){
 const images=paths([product.image,...array(product.images)],visible);
 return {...product,image:images[0]||null,images:[...new Set(images)],
  variants:array(product.variants).map(v=>({...v,...(v.images?{images:paths(v.images,visible)}:{})})),
  optionGroups:array(product.optionGroups).map(g=>({...g,...(g.imagesByValue?{imagesByValue:Object.fromEntries(
   Object.entries(g.imagesByValue).map(([v,imgs])=>[v,paths(imgs,visible)]).filter(([,imgs])=>imgs.length))}:{})}))};
}
export function scopedSellerImages(sellerId,oldProduct){
 const inherited=new Set(imageReferences(oldProduct));
 return async(c,value)=>{
  if(!imagePath(value))throw fail(400,'seller_image_unavailable');
  const match=value.match(mediaPattern);
  if(!match){if(inherited.has(value)){try{return await validateImage(c,value);}catch{}}throw fail(400,'seller_image_unavailable');}
  const {rows:[asset]}=await c.query('SELECT seller_store_id AS store_id FROM shop.local_media WHERE hash=$1 AND NOT archived',[match[1]]);
  if(!asset||!(asset.store_id===sellerId||(asset.store_id===null&&inherited.has(value))))throw fail(400,'seller_image_unavailable');
  return value;
 };
}
// Allow legacy galleries to retain/remove already-attached images, never grow past five.
export function assertSellerPhotoLimit(candidate,previous){
 const next=new Set(imageReferences(candidate)),old=new Set(imageReferences(previous));
 if(next.size>5&&[...next].some(path=>!old.has(path)))throw fail(400,'seller_photo_limit');
}
export async function assertSellerListingMedia(c,product,productId,sellerStoreId,hasFreshOptions){
 const refs=imageReferences(product);
 if(!hasFreshOptions){
  const {rows}=await c.query(`SELECT image_paths FROM shop.variants WHERE product_id=$1 AND enabled AND image_paths IS NOT NULL
   UNION ALL SELECT image_paths FROM shop.option_values WHERE product_id=$1 AND image_paths IS NOT NULL`,[productId]);
  for(const row of rows)refs.push(...array(row.image_paths));
 }
 const hashes=[...new Set(refs.map(x=>typeof x==='string'&&x.match(mediaPattern)?.[1]).filter(Boolean))];
 if(hashes.length&&(await c.query('SELECT 1 FROM shop.local_media WHERE hash=ANY($1::text[]) AND seller_store_id IS NOT NULL AND seller_store_id IS DISTINCT FROM $2::uuid LIMIT 1',[hashes,sellerStoreId??null])).rowCount)throw fail(409,'seller_product_media_conflict');
}
export async function sellerCatalogRead(c,sellerId){
 const {rows:[store]}=await c.query("SELECT id,name,status FROM shop.seller_stores WHERE id=$1 AND status='approved'",[sellerId]);
 if(!store)throw fail(403,'seller_not_approved');
 const {rows}=await c.query(`SELECT p.payload,p.created_at,i.on_hand,i.reserved,d.category_id,d.brand_id::text,d.sku
 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id JOIN shop.product_inventory i ON i.product_id=d.product_id
 WHERE d.seller_id=$1 ORDER BY p.created_at DESC,p.id LIMIT 251`,[sellerId]);
 const hasMore=rows.length>250;
 const products=await liveProducts(c,rows.slice(0,250).map(r=>({...r.payload,sku:r.sku,stock:r.on_hand,reserved:r.reserved,
  categoryId:r.category_id,brandId:r.brand_id,createdAt:r.created_at})),{available:false});
 const hashes=[...new Set(products.flatMap(imageReferences).map(x=>x.match(mediaPattern)?.[1]).filter(Boolean))];
 const {rows:references}=hashes.length?await c.query('SELECT hash,seller_store_id FROM shop.local_media WHERE hash=ANY($1::text[]) AND NOT archived',[hashes]):{rows:[]};
 const visible=new Set(references.filter(x=>x.seller_store_id===null||x.seller_store_id===sellerId).map(x=>x.hash));
 const canView=value=>imagePath(value)&&(!value.startsWith('media/')||visible.has(value.match(mediaPattern)?.[1]));
 const {rows:categories}=await c.query(`WITH RECURSIVE visible AS (
  SELECT id,title,parent_id,position,ARRAY[id] AS visited FROM shop.categories WHERE parent_id IS NULL AND enabled
  UNION ALL SELECT c.id,c.title,c.parent_id,c.position,p.visited||c.id FROM shop.categories c JOIN visible p ON c.parent_id=p.id
  WHERE c.enabled AND NOT c.id=ANY(p.visited)
 ) SELECT v.id,v.title,v.parent_id,NOT EXISTS(SELECT 1 FROM shop.categories child WHERE child.parent_id=v.id) AS terminal
 FROM visible v ORDER BY v.position,v.id`);
 const brands=(await adminCategoryBrands(c)).filter(b=>b.enabled).map(({enabled,...publicBrand})=>publicBrand);
 const categoryBrands=await storefrontCategoryBrands(c);
 const {rows:assets}=await c.query(`SELECT hash,filename,width,height,COALESCE(object_size,octet_length(content)) AS bytes,archived,created_at FROM shop.local_media
 WHERE seller_store_id=$1 ORDER BY created_at DESC,hash`,[sellerId]);
 const mediaQuota={fileLimit:sellerMediaLibraryLimit.files,byteLimit:sellerMediaLibraryLimit.bytes,filesUsed:assets.length,
  bytesUsed:assets.reduce((sum,m)=>sum+m.bytes,0)};
 const {rows:scheduled}=await c.query('SELECT product_id,publish_at,state,error FROM shop.seller_scheduled_publications WHERE seller_id=$1',[sellerId]);
 const schedules=new Map(scheduled.map(({product_id,publish_at,state,error})=>[product_id,{publishAt:publish_at,state,error}]));
 const media=assets.map(m=>({...m,path:'media/'+m.hash+'.png',previewUrl:'/api/v1/seller/catalog/media?hash='+m.hash}));
 return {store,products:products.map(p=>({...sanitizeProductPhotos(p,canView),...(schedules.has(p.id)?{schedule:schedules.get(p.id)}:{})})),categories,brands,categoryBrands,media,mediaQuota,hasMore};
}
export async function sellerMediaPreview(c,sellerId,hash){
 if(typeof hash!=='string'||!sha.test(hash))throw fail(404,'not_found');
 const {rows:[r]}=await c.query(`SELECT ${mediaObjectColumns.split(',').map(col=>'m.'+col).join(',')} FROM shop.local_media m JOIN shop.seller_stores s ON s.id=m.seller_store_id WHERE m.hash=$1 AND m.seller_store_id=$2 AND NOT m.archived AND s.status='approved'`,[hash,sellerId]);
 if(!r)throw fail(404,'not_found');return await readMediaObject(r);
}
export async function founderSellerMediaPreview(pool,actor,hash){
 if(typeof hash!=='string'||!sha.test(hash))throw fail(404,'not_found');
 const {rows:[r]}=await pool.query(`SELECT ${mediaObjectColumns.split(',').map(col=>'m.'+col).join(',')} FROM shop.local_media m WHERE m.hash=$2 AND m.seller_store_id IS NOT NULL AND NOT m.archived
 AND EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=$1 AND u.role='admin' AND u.is_founder AND NOT u.blocked)`,[actor,hash]);
 if(!r)throw fail(404,'not_found');return await readMediaObject(r);
}

export const publicSellerMediaCondition=' AND shop.public_media_asset_allowed(m.hash,m.seller_store_id,m.archived)';
