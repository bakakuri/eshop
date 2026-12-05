import {randomUUID} from 'node:crypto';
import {gallery,normalizeOptions,saveOptions,liveProducts} from '../src/product-options.mjs';
import {scopedSellerImages} from './seller-catalog.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
export function checkScheduleTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)throw fail(400,'seller_schedule_invalid');
 return value;
}
// Draft publication uses persisted enabled variants, not possibly stale payload copies.
export async function draftVariantIssues(c,seller,id,old,validate=scopedSellerImages(seller,old)){
 const {rows}=await c.query(`SELECT v.id::text,v.options,v.price,v.old_price,v.image_paths,i.on_hand,i.reserved,
   ARRAY(SELECT DISTINCT path FROM shop.option_values ov CROSS JOIN LATERAL unnest(ov.image_paths) path
    WHERE ov.product_id=v.product_id AND v.options->>ov.group_id=ov.value) AS value_images
   FROM shop.variants v JOIN shop.product_details d ON d.product_id=v.product_id
   LEFT JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=v.product_id
   WHERE v.product_id=$1 AND d.seller_id=$2 AND v.enabled ORDER BY v.id`,[id,seller]);
 const photoChecks=new Map();
 const validPhoto=path=>{
  if(!photoChecks.has(path))photoChecks.set(path,validate(c,path).then(()=>true,error=>{
   if(error?.status!==400)throw error;
   return false;
  }));
  return photoChecks.get(path);
 };
 const checks=await Promise.all(rows.map(async v=>{
  const issues=[],price=Number(v.price),previous=Number(v.old_price);
  if(v.price===null||v.old_price===null||!Number.isFinite(price)||price<=0||price>1000000||!Number.isFinite(previous)||previous<price||previous>1000000)issues.push('variant_price');
  if(!Number.isInteger(v.on_hand)||!Number.isInteger(v.reserved)||v.on_hand<v.reserved||v.on_hand<0||v.reserved<0)issues.push('variant_stock');
  const paths=[...new Set(v.image_paths?.length?v.image_paths:v.value_images??[])];
  if(!paths.length)issues.push('variant_photo');
  else if(!(await Promise.all(paths.map(validPhoto))).every(Boolean))issues.push('variant_photo_invalid');
  return {options:v.options,issues};
 }));
 return checks.filter(x=>x.issues.length);
}
export async function inspectSellerListing(c,seller,id,old){
 const {rows:[result]}=await c.query('SELECT shop.seller_listing_quality($1,$2) AS issues',[seller,id]);
 if(result?.issues===null||!result)throw fail(404,'not_found');
 const issues=[...result.issues],validate=scopedSellerImages(seller,old);
 const images=old.images?.length?old.images:old.image?[old.image]:[];
 if(images.length)try{await gallery(c,images,validate);}catch{if(!issues.includes('photo_invalid'))issues.push('photo_invalid');}
 try{await normalizeOptions(c,old.optionGroups??[],old.variants??[],validate);}
 catch(e){if(!issues.includes('variant_invalid'))issues.push(e.message==='seller_image_unavailable'?'photo_invalid':'variant_invalid');}
 if(old.specifications!==undefined&&old.specifications!==null&&
  (typeof old.specifications!=='object'||Array.isArray(old.specifications)||Object.keys(old.specifications).length>30||
   Object.entries(old.specifications).some(([k,v])=>!k.trim()||k.length>60||typeof v!=='string'||!v.trim()||v.length>250)))issues.push('specifications_invalid');
 if(old.oldPrice!==undefined&&(typeof old.oldPrice!=='number'||old.oldPrice<old.price||old.oldPrice>1000000||Math.abs(old.oldPrice*100-Math.round(old.oldPrice*100))>0.00001))issues.push('price');
 const variantIssues=old.status==='draft'?await draftVariantIssues(c,seller,id,old,validate):[];
 issues.push(...variantIssues.flatMap(row=>row.issues));
 const suggestions=[];
 if(!String(old.description??'').trim())suggestions.push('description');
 if(!old.specifications||!Object.keys(old.specifications).length)suggestions.push('specifications');
 return {issues:[...new Set(issues)],suggestions,...(variantIssues.length?{variantIssues}: {})};
}
export async function copySellerListing(c,seller,id,old){
 if(!old||old.demo===true)throw fail(404,'not_found');
 if((await c.query('SELECT count(*)::int AS n FROM shop.product_details WHERE seller_id=$1',[seller])).rows[0].n>=250)throw fail(409,'seller_catalog_quota');
 const current=(await liveProducts(c,[{...old,id}],{available:false}))[0],nextId='product-'+randomUUID(),sku='ES-'+nextId.slice(8).toUpperCase();
 const validate=scopedSellerImages(seller,old);
 const images=[];
 for(const image of [...new Set(old.images?.length?old.images:old.image?[old.image]:[])].slice(0,5)){
  try{images.push(await validate(c,image));}catch(e){if(e.status!==400)throw e;}
 }
 // Drop stock caps, checkout state, identifiers, metrics and promotions from the new draft.
 const groups=(current.optionGroups??[]).map(({id,label,values,priceDeltaByValue})=>({id,label,values,...(priceDeltaByValue?{priceDeltaByValue}:{})}));
 const options=await normalizeOptions(c,groups,current.variants.map(({options,price,oldPrice})=>({options,price,oldPrice,stock:0})),validate);
 const title=String(old.title||old.name||'').slice(0,145)+' (ასლი)';
 const draft={id:nextId,slug:nextId,sku,title,name:title,status:'draft',demo:false,stock:0,price:old.price,oldPrice:old.oldPrice??old.price,currency:old.currency,rating:0,reviews:0,
  optionMode:'custom',images,image:images[0]??null,...options};
 for(const k of ['brand','category','categoryLabel','taxonomyNodeId','subcategoryId','taxonomyPathIds','taxonomyPath','description','weightGrams','specifications','sellerReturnsPolicy','sellerWarrantyPolicy'])if(Object.hasOwn(old,k))draft[k]=old[k];
 await c.query('INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)',[nextId,JSON.stringify(draft)]);
 await c.query(`INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo,seller_id)
 SELECT $1,root_id,category_id,brand_id,$2,false,seller_id FROM shop.product_details WHERE product_id=$3 AND seller_id=$4`,[nextId,sku,id,seller]);
 await c.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,0)',[nextId]);
 for(const [i,image] of images.entries())await c.query('INSERT INTO shop.product_images VALUES($1,$2,$3)',[nextId,i,image]);
 await saveOptions(c,nextId,options);
 return nextId;
}
export async function scheduleSellerListing(c,actor,seller,id,value){
 checkScheduleTime(value);
 const {rowCount}=await c.query(`INSERT INTO shop.seller_scheduled_publications(product_id,seller_id,actor_id,publish_at,fingerprint,state,error)
 SELECT p.id,$2,$3,$4::timestamptz,md5(p.payload::text),'pending',NULL FROM shop.catalog_products p
 WHERE p.id=$1 AND $4::timestamptz BETWEEN clock_timestamp()+interval '2 min' AND clock_timestamp()+interval '180 days'
 ON CONFLICT(product_id) DO UPDATE SET seller_id=EXCLUDED.seller_id,actor_id=EXCLUDED.actor_id,publish_at=EXCLUDED.publish_at,fingerprint=EXCLUDED.fingerprint,state='pending',error=NULL`,[id,seller,actor,value]);
 if(!rowCount)throw fail(400,'seller_schedule_invalid');
}
