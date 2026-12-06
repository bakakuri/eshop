import {catalogStockEvidence} from './catalog-stock-evidence.mjs';
import {founderCatalogSafety,safetyViews} from './founder-catalog-safety.mjs';
import {createHash,timingSafeEqual} from 'node:crypto';
import {stat} from 'node:fs/promises';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/i.test(v);
const mediaPattern=/^media\/([a-f0-9]{64})[.]png$/;
const assetPattern=/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+[.]png$/;
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const PAGE=35, MAX_ROWS=12000, MAX_IMPACTS=150, EVIDENCE_MAX_AGE_DAYS=30;
const text=v=>typeof v==='string'?v:'';
const normalizePath=v=>text(v).replace(/^\/?assets\/img\//,'');
const shorten=(v,n=160)=>[...text(v)].slice(0,n).join('');
const realPhoto=v=>!['','brand-bags.png','placeholder.png','product-placeholder.png'].includes(v);
const simple=v=>text(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const pages=(arr,offset)=>({rows:arr.slice(offset,offset+PAGE),total:arr.length,next:offset+PAGE<arr.length?offset+PAGE:null});
function rowLimit(rows){if(rows.length>MAX_ROWS)throw fail(409,'catalog_ops_report_limit');return rows;}
const reportProducts=`SELECT p.id,p.title,p.status,p.payload->>'image' AS image,
 coalesce(p.payload->'images','[]'::jsonb) AS images,coalesce(p.payload->'variants','[]'::jsonb) AS variants,
 coalesce(p.payload->'optionGroups','[]'::jsonb) AS groups,d.sku,d.category_id AS "categoryId",
 jsonb_build_array(p.payload->'modelNumber',p.payload->'modelCode',p.payload->'model',p.payload->'mpn',
 p.payload->'manufacturerPartNumber',p.payload->'specifications'->'Model',
 p.payload->'specifications'->'Model number',p.payload->'specifications'->'მოდელი',p.payload->'specifications'->'მოდელის ნომერი') AS models,
 (NOT coalesce(d.is_demo,false)
  AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND NOT (p.payload ? 'testBatch')
  AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb
  AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
  AND btrim(p.title) !~* '^\\[(სატესტო|test|demo)\\]') AS "physicalListing",
 d.brand_id::text AS "brandId", d.seller_id::text AS "sellerId" FROM shop.catalog_products p
 LEFT JOIN shop.product_details d ON d.product_id=p.id WHERE p.status<>'archived' ORDER BY p.id LIMIT ${MAX_ROWS+1}`;

export function duplicateSignals(products){
 const signals=new Map();
 for(const p of products){
  if(p.status==='archived')continue;
  const image=normalizePath(p.image)||(Array.isArray(p.images)?normalizePath(p.images[0]):'');
  const keys=[['name',simple(p.title)],['code',simple(p.sku).replaceAll(' ','')],['image',realPhoto(image)?image:''],
   ...[...new Set((Array.isArray(p.models)?p.models:[]).map(x=>simple(x).replaceAll(' ','')))].map(code=>['model',code])];
  for(const [type,key] of keys)if(key&&key.length>=3){
   const code=type+':'+key;
   let g=signals.get(code);
   if(!g){g={type,value:shorten(key),items:[]};signals.set(code,g);}
   g.items.push({id:p.id,title:shorten(p.title),sku:shorten(p.sku),status:p.status});
  }
 }
 return [...signals.values()].filter(g=>g.items.length>1).map(g=>({...g,total:g.items.length,items:g.items.slice(0,30)}))
   .sort((a,b)=>b.total-a.total||a.type.localeCompare(b.type)||a.value.localeCompare(b.value));
}

const referencesSql=`SELECT 'product' AS kind,p.id,p.title, ('media/'||r.a[1]||'.png') AS path FROM shop.catalog_products p
 CROSS JOIN LATERAL regexp_matches(p.payload::text,'media/([a-f0-9]{64})[.]png','g') r(a)
 UNION SELECT 'product',i.product_id,p.title,i.path FROM shop.product_images i JOIN shop.catalog_products p ON p.id=i.product_id
 UNION SELECT 'product',v.product_id,p.title,a FROM shop.variants v JOIN shop.catalog_products p ON p.id=v.product_id CROSS JOIN LATERAL unnest(v.image_paths) a
 UNION SELECT 'product',v.product_id,p.title,a FROM shop.option_values v JOIN shop.catalog_products p ON p.id=v.product_id CROSS JOIN LATERAL unnest(v.image_paths) a
 UNION SELECT 'category',id,title,image FROM shop.categories
 UNION SELECT 'brand',id::text,name,'media/'||image_hash||'.png' FROM shop.brands WHERE image_hash IS NOT NULL
 UNION SELECT 'banner',id::text,title,COALESCE(image_asset,'media/'||image_hash||'.png') FROM shop.home_banners
 UNION SELECT 'offer',id::text,title,'media/'||image_hash||'.png' FROM shop.seller_offers WHERE image_hash IS NOT NULL
 LIMIT ${MAX_ROWS+1}`;
const mediaSql=`SELECT hash, filename, archived, seller_store_id::text AS "sellerId",
 COALESCE(object_size,octet_length(content)) AS bytes FROM shop.local_media ORDER BY hash LIMIT ${MAX_ROWS+1}`;
const mediaMetaSql=`SELECT hash, archived,seller_store_id::text AS "sellerId" FROM shop.local_media ORDER BY hash LIMIT ${MAX_ROWS+1}`;

async function mediaAudit(c,actor,offset,filter){
 const assets=rowLimit((await c.query(mediaSql)).rows);
 const refs=rowLimit((await c.query(referencesSql)).rows);
 const privateRows=rowLimit((await c.query('SELECT * FROM shop.founder_private_media_references($1) LIMIT '+(MAX_ROWS+1),[actor])).rows);
 const byHash=new Map();
 const push=(hash,row)=>{
  if(!byHash.has(hash))byHash.set(hash,[]);
  byHash.get(hash).push(row);
 };
 for(const {kind,id,title,path} of refs){
  const found=normalizePath(path).match(mediaPattern);
  if(found)push(found[1],{kind,id,title:shorten(title),count:1});
 }
 for(const {hash,kind,ref_count} of privateRows)push(hash,{kind,count:Number(ref_count)});
 const rows=assets.map(({hash,filename,bytes,archived,sellerId})=>{
  const refs=byHash.get(hash)||[];
  return {hash,filename:shorten(filename),bytes,archived,scope:sellerId?'seller':'staff',references:refs.slice(0,30),count:refs.reduce((a,b)=>a+b.count,0)};
 });
 const totalBytes=rows.reduce((acc,r)=>acc+r.bytes,0), sellerBytes=rows.reduce((acc,r)=>acc+(r.scope==='seller'?r.bytes:0),0);
 const unused=rows.filter(r=>!r.count);
 rows.sort((a,b)=>b.bytes-a.bytes||a.hash.localeCompare(b.hash));
 const db=(await c.query("SELECT pg_total_relation_size('shop.local_media')::text AS relation_bytes, pg_database_size(current_database())::text AS database_bytes")).rows[0];
 return {...pages(filter==='unused'?rows.filter(r=>!r.count):rows,offset),stats:{totalBytes,sellerBytes,staffBytes:totalBytes-sellerBytes,count:rows.length,
  unusedCount:unused.length,unusedBytes:unused.reduce((a,b)=>a+b.bytes,0),dbBytes:Number(db.database_bytes),relationBytes:Number(db.relation_bytes)}};
}
function linkedProductPhotos(p){
 const arr=value=>Array.isArray(value)?value:[];
 return [...new Set([p.image,...arr(p.images),...arr(p.variants).flatMap(v=>arr(v?.images)),...arr(p.groups).flatMap(g=>Object.values(g?.imagesByValue||g?.images||{}).flatMap(v=>Array.isArray(v)?v:[v]))].map(normalizePath).filter(Boolean))];
}
async function catalogHealth(c,actor,offset,filter,exists){
 const products=rowLimit((await c.query(reportProducts)).rows);
 const cats=rowLimit((await c.query('SELECT id,parent_id,root_id,title,image,enabled FROM shop.categories ORDER BY id LIMIT '+(MAX_ROWS+1))).rows);
 const edges=rowLimit((await c.query('SELECT category_id,brand_id::text AS "brandId" FROM shop.category_brands LIMIT '+(MAX_ROWS+1))).rows);
 const brands=rowLimit((await c.query('SELECT id::text,name,enabled,image_hash FROM shop.brands ORDER BY id LIMIT '+(MAX_ROWS+1))).rows);
 const refs=rowLimit((await c.query(referencesSql)).rows);
 const media=new Map(rowLimit((await c.query(mediaMetaSql)).rows).map(r=>[r.hash,r]));
 const byId=new Map(cats.map(x=>[x.id,x])), byBrand=new Map(brands.map(x=>[x.id,x])), associations=new Set(edges.map(x=>x.category_id+':'+x.brandId));
 const effective=new Map();
 function visible(category,visited=new Set()){
  if(effective.has(category))return effective.get(category);
  const c=byId.get(category);if(!c?.enabled||visited.has(category))return false;
  visited.add(category);
  const valid=!c.parent_id||visible(c.parent_id,visited);
  effective.set(category,valid);return valid;
 }
 const hasProduct=new Set(), broken=new Map(), anomalies=[];
 const photo=(record,path,sellerId)=>{
  const v=normalizePath(path),key=record.kind+':'+record.id+':'+v;
  if(!v||broken.has(key))return;
  const mediaId=v.match(mediaPattern);
  if(mediaId){
   const m=media.get(mediaId[1]);
   if(!m||m.archived||(m.sellerId&&m.sellerId!==sellerId))broken.set(key,{type:'image',...record,value:shorten(v)});
  }else if(!assetPattern.test(v)||v.length>300){broken.set(key,{type:'image',...record,value:shorten(v)});}
  else staticPaths.set(key,{type:'image',...record,value:v});
 };
 const staticPaths=new Map(), pMap=new Map(products.map(p=>[p.id,p]));
 for(const p of products){
  const ancestor=[];let cursor=byId.get(p.categoryId);
  while(cursor&&!ancestor.includes(cursor.id)){ancestor.push(cursor.id);cursor=byId.get(cursor.parent_id);}
  if(p.status==='active'&&visible(p.categoryId))for(const cid of ancestor)hasProduct.add(cid);
  if(p.status==='active'&&p.brandId&&(!byBrand.get(p.brandId)?.enabled||!ancestor.some(x=>associations.has(x+':'+p.brandId)))){
   anomalies.push({type:'brand',kind:'product',id:p.id,title:shorten(p.title),value:shorten(byBrand.get(p.brandId)?.name||p.brandId)});
  }
  for(const v of linkedProductPhotos(p))photo({kind:'product',id:p.id,title:shorten(p.title)},v,p.sellerId);
  if(p.status==='active'&&!linkedProductPhotos(p).length)anomalies.push({type:'image',kind:'product',id:p.id,title:shorten(p.title),value:''});
 }
 for(const x of cats)if(visible(x.id)&&!hasProduct.has(x.id))anomalies.push({type:'empty',kind:'category',id:x.id,title:shorten(x.title),value:''});
 for(const r of refs)if(r.kind!=='product'||pMap.has(r.id))photo({kind:r.kind,id:r.id,title:shorten(r.title)},r.path,pMap.get(r.id)?.sellerId);
 const checkCache=new Map();
 const staticList=[...staticPaths.entries()];
 for(let i=0;i<staticList.length;i+=40)await Promise.all(staticList.slice(i,i+40).map(async([key,entry])=>{
  if(!checkCache.has(entry.value))checkCache.set(entry.value,Promise.resolve().then(()=>exists(entry.value)));
  if(!await checkCache.get(entry.value))broken.set(key,entry);
 }));
 const listings=products.filter(p=>p.status==='active'&&p.physicalListing&&p.sellerId&&visible(p.categoryId));
 const evidence=await catalogStockEvidence(c,actor,null,listings.map(x=>x.id));
 if(evidence!==null&&listings.length){
  const cutoff=Date.now()-EVIDENCE_MAX_AGE_DAYS*86400000;
  const {rows:stock}=await c.query(`SELECT i.product_id,i.verified,
   EXISTS (SELECT 1 FROM shop.variants v JOIN shop.variant_inventory vi ON vi.variant_id=v.id AND vi.product_id=v.product_id
    WHERE v.product_id=i.product_id AND v.enabled AND vi.on_hand>0 AND NOT vi.verified) AS "unverifiedVariants"
   FROM shop.product_inventory i WHERE i.product_id=ANY($1::text[])`,[listings.map(x=>x.id)]);
  const byProduct=new Map(stock.map(row=>[row.product_id,row]));
  for(const p of listings){
   const at=evidence.get(p.id)?.at??null,item=byProduct.get(p.id);
   const reason=!at?'missing':!item?.verified||item.unverifiedVariants?'changed':new Date(at).getTime()<cutoff?'aged':null;
   if(reason)anomalies.push({type:'evidence',kind:'product',id:p.id,title:shorten(p.title),reason,verifiedAt:at,value:''});
  }
 }
 const all=[...anomalies,...broken.values()].sort((a,b)=>a.type.localeCompare(b.type)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id)||a.value.localeCompare(b.value));
 return {...pages(filter==='all'?all:all.filter(x=>x.type===filter),offset),stats:{images:all.filter(x=>x.type==='image').length,empty:all.filter(x=>x.type==='empty').length,brands:all.filter(x=>x.type==='brand').length,evidence:all.filter(x=>x.type==='evidence').length},evidenceAvailable:evidence!==null,evidenceMaxAgeDays:EVIDENCE_MAX_AGE_DAYS};
}

// Commercial evidence (supplier stock, image rights, policies) stays manual.
export async function saleReadiness(c,offset,filter,exists,actor){
 const products=rowLimit((await c.query(`SELECT p.id,p.title,p.price::text,p.currency,
  (p.payload->'testBatch' IS NOT NULL AND p.payload->'testBatch' <> 'null'::jsonb) OR coalesce(p.payload->'demo' = 'true'::jsonb,false) OR coalesce(d.is_demo,false)
    OR lower(btrim(p.title)) LIKE '[სატესტო]%' AS demo,
  p.payload->>'description' AS description,p.payload->>'sellerWarrantyPolicy' AS warranty,
  i.verified AS "stockVerified",
  EXISTS (SELECT 1 FROM shop.variants v JOIN shop.variant_inventory vi ON (vi.variant_id,vi.product_id)=(v.id,v.product_id)
    WHERE v.product_id=p.id AND v.enabled AND vi.on_hand>0 AND NOT vi.verified) AS "unverifiedVariants",
  coalesce(p.payload->>'image',p.payload->'images'->>0) AS image,
  d.sku,d.category_id AS category,s.name AS store,s.status='approved' AS approved,d.seller_id,
  (i.on_hand-i.reserved)::int AS available
  FROM shop.catalog_products p LEFT JOIN shop.product_details d ON d.product_id=p.id
  LEFT JOIN shop.product_inventory i ON i.product_id=p.id
  LEFT JOIN shop.seller_stores s ON s.id=d.seller_id WHERE p.status='active'
  AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb ORDER BY p.id LIMIT ${MAX_ROWS+1}`)).rows);
 const categories=new Map(rowLimit((await c.query('SELECT id,parent_id,title,enabled FROM shop.categories LIMIT '+(MAX_ROWS+1))).rows).map(x=>[x.id,x]));
 const media=new Map(rowLimit((await c.query(mediaMetaSql)).rows).map(x=>[x.hash,x]));
 function categoryIsVisible(id){
  const touched=new Set();
  while(id){
   const cat=categories.get(id);
   if(!cat?.enabled||touched.has(id))return false;
   touched.add(id);id=cat.parent_id;
  }
  return touched.size>0;
 }
 const candidates=products.filter(p=>!p.demo);
 const evidence=actor?await catalogStockEvidence(c,actor,null,candidates.map(p=>p.id)):null;
 const cutoff=Date.now()-EVIDENCE_MAX_AGE_DAYS*86400000;
 const checked=[];
 const staticCache=new Map();
 for(let i=0;i<candidates.length;i+=40)checked.push(...await Promise.all(candidates.slice(i,i+40).map(async p=>{
  const issues=[];
  if([...text(p.description).trim()].length<40)issues.push('description');
  if(!text(p.sku).trim())issues.push('sku');
  if(!(Number(p.price)>0))issues.push('price');
  if(p.currency!=='GEL')issues.push('currency');
  if(!Number.isInteger(p.available)||p.available<=0)issues.push('stock');
  const verifiedAt=evidence?.get(p.id)?.at??null;
  if(evidence!==null&&(!verifiedAt||!p.stockVerified||p.unverifiedVariants||Date.parse(verifiedAt)<cutoff))issues.push('stock_evidence');
  if(!text(p.warranty).trim())issues.push('warranty');
  if(!p.approved)issues.push('store');
  if(!categoryIsVisible(p.category))issues.push('category');
  const path=normalizePath(p.image),matched=path.match(mediaPattern);
  if(!realPhoto(path)||!assetPattern.test(path)||path.length>300)issues.push('photo');
  else if(matched){
   const m=media.get(matched[1]);
   if(!m||m.archived||(m.sellerId&&m.sellerId!==p.seller_id))issues.push('photo');
  }else{
   if(!staticCache.has(path))staticCache.set(path,Promise.resolve().then(()=>exists(path)));
   if(!await staticCache.get(path))issues.push('photo');
  }
  return {id:p.id,title:shorten(p.title),sku:shorten(p.sku),category:shorten(categories.get(p.category)?.title),
   store:shorten(p.store),price:p.price,currency:p.currency,stock:p.available,verifiedAt,issues};
 })));
 checked.sort((a,b)=>b.issues.length-a.issues.length||a.id.localeCompare(b.id));
 const needsWork=checked.filter(p=>p.issues.length);
 const filtered=filter==='issues'?needsWork:filter==='clean'?checked.filter(p=>!p.issues.length):checked;
 return {...pages(filtered,offset),stats:{listed:checked.length,issues:needsWork.length,technicalClear:checked.length-needsWork.length,
  demoExcluded:products.length-checked.length},readOnly:true,supplierVerified:false,evidenceAvailable:evidence!==null};
}

function cleanBatch(body){
 const keys=Object.keys(body);
 if(!['preview','apply'].includes(body.action)||!['product','category','price','banner'].includes(body.entity)||!Array.isArray(body.edits)||
    body.edits.length<1||body.edits.length>20||keys.some(k=>!['action','entity','edits','token','confirm'].includes(k))||
    (body.action==='apply'&&(body.confirm!==true||typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))))throw fail(400,'catalog_ops_invalid_batch');
 const edits=body.edits.map(e=>{
  const title=text(e?.title).normalize('NFC').trim();
  if(body.entity==='price'){
   if(!e||Object.keys(e).sort().join()!=='id,price'||!id(e.id)||typeof e.price!=='number'||!Number.isFinite(e.price)||e.price<0.01||e.price>1000000||Math.abs(e.price*100-Math.round(e.price*100))>1e-7)throw fail(400,'catalog_ops_invalid_batch');
   return {id:e.id,price:Math.round(e.price*100)/100};
  }
  if(!e||Object.keys(e).sort().join()!=='id,title'||!(body.entity==='banner'?uuid(e.id):id(e.id))||!title||[...title].length>(body.entity==='banner'?110:120)||/[\u0000-\u001f\u007f]/.test(title))throw fail(400,'catalog_ops_invalid_batch');
  return {id:body.entity==='banner'?e.id.toLowerCase():e.id,title};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(edits.map(e=>e.id)).size!==edits.length)throw fail(400,'catalog_ops_duplicate_rows');
 return edits;
}
// Bulk base prices never rewrite option/variant pricing. Those prices have their
// own structured editor and may differ by selection.
const simplePriceGuard=`NOT EXISTS(SELECT 1 FROM shop.option_groups g WHERE g.product_id=shop.catalog_products.id)
 AND NOT EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=shop.catalog_products.id)`;
async function editableItems(c,q){
 const entity=q.get('entity'),term=(q.get('term')||'').trim();
 if(!['product','category','price','banner'].includes(entity)||[...term].length>80)throw fail(400,'catalog_ops_invalid_query');
 const table=entity==='banner'?'shop.home_banners':entity==='category'?'shop.categories':'shop.catalog_products';
 const priceGuard=entity==='price'?" AND status IN ('active','draft') AND "+simplePriceGuard:'';
 const {rows}=await c.query(`SELECT id::text,title${entity==='price'?',price::text AS price,currency':''} FROM ${table}
 WHERE ($1='' OR strpos(lower(title),lower($1))>0 OR strpos(lower(id::text),lower($1))>0)${priceGuard}
 ORDER BY (id::text=$1) DESC,lower(title),id LIMIT 20`,[term]);
 return {items:rows.map(r=>({id:r.id,title:shorten(r.title),...(entity==='price'?{price:Number(r.price),currency:r.currency}:{})}))};
}
const defaultExists=async path=>{try{return (await stat(new URL('../../assets/img/'+path,import.meta.url))).isFile();}catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return false;throw e;}};
async function specialBatch(c,actor,body,edits){
 const prices=body.entity==='price',writing=body.action==='apply';
 const entries=new Map(edits.map(e=>[e.id,e]));
 const {rows}=await c.query(prices?
  `SELECT id,title,price::text AS price,currency,status,payload,(${simplePriceGuard}) AS editable
    FROM shop.catalog_products WHERE id=ANY($1::text[]) ORDER BY id${writing?' FOR UPDATE':''}`:
  `SELECT id::text,title,enabled,audit_version::text AS version FROM shop.home_banners WHERE id=ANY($1::uuid[]) ORDER BY id${writing?' FOR UPDATE':''}`,
  [[...entries.keys()]]);
 if(rows.length!==edits.length)throw fail(404,'catalog_ops_row_missing');
 if(prices&&rows.some(r=>!r.editable||!['active','draft'].includes(r.status)||!['GEL','EUR','GBP','USD'].includes(r.currency)))
  throw fail(409,'catalog_ops_variant_price');
 const changes=rows.map(r=>{
  const e=entries.get(r.id);
  if(!prices)return {id:r.id,before:r.title,after:e.title,enabled:r.enabled};
  const before=Number(r.price),after=e.price, old=Number(r.payload.oldPrice);
  const oldAfter=after>=old||!Number.isFinite(old)?after:old;
  return {id:r.id,title:r.title,before,after,beforeOldPrice:Number.isFinite(old)?old:before,afterOldPrice:oldAfter,currency:r.currency};
 }).filter(x=>x.before!==x.after);
 if(!changes.length)throw fail(400,'catalog_ops_no_changes');
 const token=sha([actor,body.entity,edits,changes,rows.map(r=>prices?[r.id,r.payload,r.status,r.editable]:[r.id,r.version])]);
 if(!writing)return {entity:body.entity,changes,impacts:[],token};
 if(!timingSafeEqual(Buffer.from(body.token,'hex'),Buffer.from(token,'hex')))throw fail(409,'catalog_ops_stale');
 await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actor]);
 for(const x of changes){
  if(prices)await c.query(`UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('price',$2::numeric,'oldPrice',$3::numeric) WHERE id=$1`,[x.id,x.after,x.afterOldPrice]);
  else await c.query('UPDATE shop.home_banners SET title=$2 WHERE id=$1',[x.id,x.after]);
  await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,prices?'product.batch_price':'banner.batch_title',x.id]);
 }
 return {changed:changes.length,impacted:0};
}
async function batch(c,actor,body,edits){
 if(['price','banner'].includes(body.entity))return specialBatch(c,actor,body,edits);
 const ids=edits.map(e=>e.id),byId=new Map(edits.map(e=>[e.id,e.title]));
 const doWrite=body.action==='apply';
 const product=body.entity==='product';
 const {rows}=await c.query(product?
  `SELECT p.id,p.title,p.payload->>'name' AS name,p.status FROM shop.catalog_products p WHERE id=ANY($1::text[]) ORDER BY id${doWrite?' FOR UPDATE':''}`:
  `SELECT id,title,enabled FROM shop.categories WHERE id=ANY($1::text[]) ORDER BY id${doWrite?' FOR UPDATE':''}`,[ids]);
 if(rows.length!==edits.length)throw fail(404,'catalog_ops_row_missing');
 const changes=rows.map(({id,title,name,status,enabled})=>({id,before:title,after:byId.get(id),
  ...(product?{beforeName:name,afterName:byId.get(id),status}:{enabled})})).filter(x=>x.before!==x.after||(product&&x.beforeName!==x.afterName));
 if(!changes.length)throw fail(400,'catalog_ops_no_changes');
 const labels=new Map(changes.map(r=>[r.id,r.after]));
 const impacts=[];
 if(!product){
  const result=await c.query(`SELECT id,title,category,payload->'taxonomyPathIds' AS ids,payload->'taxonomyPath' AS path,payload->>'categoryLabel' AS label
    FROM shop.catalog_products WHERE payload->'taxonomyPathIds' ?| $1::text[] OR category=ANY($1::text[])
    ORDER BY id LIMIT ${MAX_IMPACTS+1}${doWrite?' FOR UPDATE':''}`,[[...labels.keys()]]);
  if(result.rowCount>MAX_IMPACTS)throw fail(409,'catalog_ops_batch_too_large');
  for(const p of result.rows){
   const consistent=Array.isArray(p.ids)&&Array.isArray(p.path)&&p.ids.length===p.path.length;
   const afterPath=consistent?p.ids.map((cid,i)=>labels.get(cid)??p.path[i]):p.path;
   const afterLabel=labels.get(p.category)??p.label;
   if(p.label!==afterLabel||JSON.stringify(p.path)!==JSON.stringify(afterPath)){
    impacts.push({id:p.id,title:shorten(p.title),beforeLabel:p.label,afterLabel,beforePath:p.path,afterPath});
   }
  }
 }
 const token=sha([actor,body.entity,edits,changes,impacts]);
 if(!doWrite)return {entity:body.entity,changes,impacts,token};
 if(!timingSafeEqual(Buffer.from(body.token,'hex'),Buffer.from(token,'hex')))throw fail(409,'catalog_ops_stale');
 await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actor]);
 for(const x of changes){
  if(product)await c.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('title',$2::text,'name',$2::text) WHERE id=$1",[x.id,x.after]);
  else await c.query('UPDATE shop.categories SET title=$2 WHERE id=$1',[x.id,x.after]);
  await c.query("INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)",[actor,body.entity+'.batch_title',x.id]);
 }
 for(const x of impacts){
  await c.query(`UPDATE shop.catalog_products SET payload=payload
  ||CASE WHEN $2::jsonb IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('taxonomyPath',$2::jsonb) END
  ||CASE WHEN $3::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('categoryLabel',$3::text) END
  WHERE id=$1`,[x.id,x.afterPath===null?null:JSON.stringify(x.afterPath),x.afterLabel]);
 }
 return {changed:changes.length,impacted:impacts.length};
}

export async function founderCatalogOps(pool,actor,q=new URLSearchParams(),body=null,{exists=defaultExists}={}){
 if(!uuid(actor))throw fail(403,'founder_required');
 const view=q.get('view')||'media',filter=q.get('filter')||'all',rawOffset=q.get('offset')||'0';
 const safety=safetyViews.includes(view);
 if(!['media','duplicates','health','readiness','batch',...safetyViews].includes(view)||!/^(?:0|[1-9][0-9]{0,4})$/.test(rawOffset)||
    !(safety?filter==='all':{media:['all','unused'],duplicates:['all','name','code','model','image'],health:['all','image','empty','brand','evidence'],readiness:['all','issues','clean'],batch:['all']}[view].includes(filter)))throw fail(400,'catalog_ops_invalid_query');
 if(view==='readiness'&&body)throw fail(405,'catalog_ops_read_only');
 const offset=Number(rawOffset),edits=body&&!safety?cleanBatch(body):null,writing=!!(safety?body:body?.action==='apply');
 const c=await pool.connect();
 try{
  await c.query(writing?'BEGIN ISOLATION LEVEL SERIALIZABLE':view==='rollback'?'BEGIN ISOLATION LEVEL REPEATABLE READ':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if(writing)await c.query('SELECT pg_advisory_xact_lock(406000)');
  const {rowCount}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(writing?' FOR SHARE':''),[actor]);
  if(!rowCount)throw fail(403,'founder_required');
  let result;
  if(safety)result=await founderCatalogSafety(c,actor,view,q,body);
  else if(body)result=await batch(c,actor,body,edits);
  else if(view==='batch')result=await editableItems(c,q);
  else if(view==='media')result=await mediaAudit(c,actor,offset,filter);
  else if(view==='health')result=await catalogHealth(c,actor,offset,filter,exists);
  else if(view==='readiness')result=await saleReadiness(c,offset,filter,exists,actor);
  else{
   const groups=duplicateSignals(rowLimit((await c.query(reportProducts)).rows));
   result=pages(filter==='all'?groups:groups.filter(g=>g.type===filter),offset);
  }
  await c.query('COMMIT');
  return result;
 }catch(error){
  await c.query('ROLLBACK');
  if(['40001','40P01'].includes(error.code))throw fail(409,'catalog_ops_stale');
  throw error;
 }finally{c.release();}
}
