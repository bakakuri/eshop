import {createHash} from 'node:crypto';
import {assertProductBrandCategory} from './category-brands.mjs';

export const sellerImportRows=25;
export const sellerImportFields=['reference','title','category_id','brand_id','price_gel','stock','description','photos'];
const fieldMax=[64,160,160,19,32,32,2000,924];
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const id=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const path=/^media\/([a-f0-9]{64})\.png$/;
const controls=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const fail=(status,message)=>Object.assign(Error(message),{status});

export function checkSellerImportInput(data){
 if(!object(data)||Object.keys(data).some(k=>!['rows','storeId'].includes(k))||typeof data.storeId!=='string'||
  !(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i).test(data.storeId)||
  !Array.isArray(data.rows)||!data.rows.length||data.rows.length>sellerImportRows||Buffer.byteLength(JSON.stringify(data))>300_000)throw fail(400,'seller_import_invalid');
 const numbers=new Set();
 for(const row of data.rows){
  if(!object(row)||Object.keys(row).some(k=>!['line',...sellerImportFields].includes(k))||!Number.isSafeInteger(row.line)||row.line<2||row.line>500||numbers.has(row.line)||
   sellerImportFields.some((k,i)=>typeof row[k]!=='string'||row[k].length>fieldMax[i]*2||controls.test(row[k])))throw fail(400,'seller_import_invalid');
  numbers.add(row.line);
 }
 // References are evaluated independently of case and row numbers for safe repeat imports.
 return data.rows;
}

function cook(row){
 const r=Object.fromEntries(sellerImportFields.map(k=>[k,row[k].trim()])),issues=[],warnings=[];
 const reference=r.reference.toLowerCase(),categoryId=r.category_id,brandId=r.brand_id||null;
 if(!reference)issues.push('reference_missing');else if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(reference))issues.push('reference_invalid');
 if(!r.title)issues.push('title_missing');else if(r.title.length>160)issues.push('title_invalid');
 if(!categoryId)issues.push('category_missing');else if(!id.test(categoryId))issues.push('category_invalid');
 if(brandId!==null&&(!/^[1-9]\d{0,18}$/.test(brandId)||BigInt(brandId)>9223372036854775807n))issues.push('brand_invalid');
 const priceText=r.price_gel.replace(',','.'),price=Number(priceText),stock=Number(r.stock);
 if(!priceText)issues.push('price_missing');else if(!/^\d+(?:\.\d{1,2})?$/.test(priceText)||price>1000000)issues.push('price_invalid');
 if(!r.stock)issues.push('stock_missing');else if(!/^\d+$/.test(r.stock)||!Number.isSafeInteger(stock)||stock>1000000)issues.push('stock_invalid');
 if(r.description.length>2000)issues.push('description_invalid');
 const photos=r.photos?r.photos.split(';').map(x=>x.trim()):[];
 if(photos.length>5||photos.some(x=>!x||x.length>180||/[\/\\:]/.test(x)&&!path.test(x)))issues.push('photo_invalid');
 return {line:row.line,reference,issues,warnings,photos,product:{title:r.title,categoryId,brandId,price,stock,description:r.description}};
}

export async function sellerImportPlan(c,sellerId,data){
 const input=checkSellerImportInput(data);
 if(data.storeId!==sellerId)throw fail(409,'seller_import_shop_changed');
 const rows=input.map(cook);
 const refs=new Set(),dupes=new Set();
 for(const row of rows)if(row.reference){if(refs.has(row.reference))dupes.add(row.reference);refs.add(row.reference);}
 const productId=ref=>{
  const h=createHash('sha256').update('eshop:seller-import:v1:'+sellerId+':'+ref).digest('hex');
  // Deterministic UUID-style catalog ID keeps the established short ES- product code.
  return 'product-'+[h.slice(0,8),h.slice(8,12),'8'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-');
 };
 const ids=rows.map(r=>productId(r.reference));
 const [{rows:cats},{rows:brands},{rows:media},{rows:existing},{rows:[{count}]}]=await Promise.all([
  c.query(`WITH RECURSIVE visible AS (
    SELECT id,ARRAY[id] AS ancestors FROM shop.categories WHERE parent_id IS NULL AND enabled
    UNION ALL SELECT x.id,v.ancestors||x.id FROM shop.categories x JOIN visible v ON x.parent_id=v.id WHERE x.enabled AND NOT x.id=ANY(v.ancestors)
   ) SELECT id,ancestors,NOT EXISTS (SELECT 1 FROM shop.categories c WHERE c.parent_id=visible.id) AS terminal FROM visible WHERE id=ANY($1::text[])`,
   [[...new Set(rows.map(r=>r.product.categoryId).filter(x=>id.test(x)))]]),
  c.query('SELECT id::text FROM shop.brands WHERE enabled AND id::text=ANY($1::text[])',[[...new Set(rows.map(r=>r.product.brandId).filter(x=>x!==null))]]),
  c.query('SELECT hash,filename FROM shop.local_media WHERE seller_store_id=$1 AND NOT archived',[sellerId]),
  c.query('SELECT p.id,d.seller_id AS "sellerId" FROM shop.catalog_products p LEFT JOIN shop.product_details d ON d.product_id=p.id WHERE p.id=ANY($1::text[])',[ids]),
  c.query('SELECT count(*)::int AS count FROM shop.product_details WHERE seller_id=$1',[sellerId])
 ]);
 const categories=new Map(cats.map(x=>[x.id,x])),brandIds=new Set(brands.map(x=>x.id)),byHash=new Set(media.map(x=>x.hash)),byFile=new Map();
 for(const m of media){if(!byFile.has(m.filename))byFile.set(m.filename,[]);byFile.get(m.filename).push(m.hash);}
 const known=new Map(existing.map(x=>[x.id,x.sellerId])),pairs=new Map();
 let available=Math.max(0,250-count);
 for(const [index,row] of rows.entries()){
  const p=row.product,category=categories.get(p.categoryId),itemId=ids[index];
  if(dupes.has(row.reference))row.issues.push('reference_duplicate');
  if(known.has(itemId)&&!row.issues.some(x=>x.startsWith('reference_'))){
   // Import requests only create drafts, never modify an existing, archived or transferred listing.
   row.status='existing';
   row.issues=[];row.warnings=[];
   if(known.get(itemId)===sellerId)row.productId=itemId;
   continue;
  }
  if(!row.issues.some(x=>x.startsWith('category_'))&&!category?.terminal)row.issues.push(category?'category_not_terminal':'category_invalid');
  if(p.brandId!==null&&!row.issues.includes('brand_invalid')){
   if(!brandIds.has(p.brandId))row.issues.push('brand_invalid');
   else if(category?.terminal){
    const key=p.brandId+':'+p.categoryId;
    if(!pairs.has(key)){
     let valid=true;
     try{await assertProductBrandCategory(c,p.brandId,category.ancestors);}catch(error){if(error.message!=='brand_category_mismatch')throw error;valid=false;}
     pairs.set(key,valid);
    }
    if(!pairs.get(key))row.issues.push('brand_category_mismatch');
   }
  }
  const images=[];
  if(!row.issues.includes('photo_invalid')){
   for(const photo of row.photos){
    const hash=photo.match(path)?.[1];
    const matched=hash?(byHash.has(hash)?[hash]:[]):byFile.get(photo)||[];
    if(matched.length!==1){row.issues.push(matched.length?'photo_ambiguous':'photo_unavailable');continue;}
    images.push('media/'+matched[0]+'.png');
   }
   if(new Set(images).size!==images.length)row.issues.push('photo_duplicate');
  }
  p.images=images;
  if(!row.photos.length)row.warnings.push('photo_missing');
  if(!row.issues.length&&available<=0)row.issues.push('seller_catalog_quota');
  row.issues=[...new Set(row.issues)];
  row.status=row.issues.length?'invalid':'ready';
  if(row.status==='ready'){available--;row.productId=itemId;}
 }
 return rows;
}

export function sellerImportSummary(rows){
 return {rows:rows.map(({line,issues,warnings,status,productId})=>({line,issues,warnings,status,...(productId&&['created','existing'].includes(status)?{productId}:{})}))};
}
