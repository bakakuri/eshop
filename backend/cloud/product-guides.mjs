const fail=(status,message)=>Object.assign(Error(message),{status});
const slug=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(v);
const positiveBigint=v=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&BigInt(v)<=9223372036854775807n;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const fields=['chest','waist','hips','length','foot'];

export function measurements(rows) {
 if(!Array.isArray(rows)||rows.length<1||rows.length>25)throw fail(400,'guide_rows');
 const sizes=new Set();
 return rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>k!=='size'&&!fields.includes(k)))throw fail(400,'guide_row');
  const label=typeof row.size==='string'?row.size.normalize('NFC').trim():'';
  if(!label||label.length>36||/[\u0000-\u001f\u007f]/u.test(label)||sizes.has(label.toLowerCase()))throw fail(400,'guide_size');
  sizes.add(label.toLowerCase());
  const output={size:label};
  for(const field of fields)if(row[field]!==undefined&&row[field]!==null&&row[field]!==''){
   const value=row[field];if(typeof value!=='number'||!Number.isFinite(value)||value<0.1||value>400||Math.abs(value*10-Math.round(value*10))>1e-8)throw fail(400,'guide_measurement');
   output[field]=value;
  }
  if(Object.keys(output).length<2)throw fail(400,'guide_measurement_required');
  return output;
 });
}

export async function storefrontProductGuides(pool,id) {
 if(!slug(id))throw fail(400,'invalid_product');
 const {rows:[result]}=await pool.query('SELECT shop.storefront_product_guides($1) AS data',[id]);
 if(!result?.data)throw fail(404,'product_unavailable');
 return result.data;
}

export async function founderProductGuides(pool,actor,query,raw=null) {
 if(!uuid(actor))throw fail(403,'founder_required');
 if(raw!==null&&(!raw||Array.isArray(raw)||typeof raw!=='object'))throw fail(400,'invalid_product_guide');
 const type=raw?.type??query.get('type')??'options';
 if(!['options','bundle','size'].includes(type)||raw&&type==='options')throw fail(400,'invalid_product_guide');
 const data=raw??Object.fromEntries(query);
 let readyRows;
 if(type==='bundle'&&!slug(data.productId))throw fail(400,'invalid_product');
 if(type==='bundle'&&raw&&(!Array.isArray(data.componentIds)||data.componentIds.length>6||data.componentIds.some(id=>!slug(id)||id===data.productId)||new Set(data.componentIds).size!==data.componentIds.length))
  throw fail(400,'invalid_bundle_components');
 if(type==='size'){
  if(!slug(data.categoryId)||!positiveBigint(data.brandId))throw fail(400,'invalid_guide_assignment');
  if(raw&&raw.remove!==true)readyRows=measurements(raw.rows);
 }
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(raw?' FOR SHARE':''),[actor]);
  if(!founder)throw fail(403,'founder_required');
  await c.query("SELECT set_config('eshop.product_guides_actor',$1,true)",[actor]);
  let result;
  if(type==='options'){
   const categories=(await c.query('SELECT id,title,parent_id AS "parentId" FROM shop.categories ORDER BY position,title,id LIMIT 3000')).rows;
   const brands=(await c.query('SELECT id::text,name AS title FROM shop.brands WHERE enabled ORDER BY name,id LIMIT 3000')).rows;
   result={categories,brands};
  }
  if(type==='bundle'){
   if(raw){
    await c.query("SELECT pg_advisory_xact_lock(hashtext('product-guide-bundle:'||$1::text))",[data.productId]);
    if(data.componentIds.length){
     const valid=(await c.query('SELECT id FROM unnest($2::text[]) x(id) WHERE shop.catalog_bundle_eligible($1,x.id)',[data.productId,data.componentIds])).rows;
     if(valid.length!==data.componentIds.length)throw fail(409,'bundle_components_not_compatible');
    }else if(!(await c.query('SELECT id FROM shop.catalog_products WHERE id=$1',[data.productId])).rowCount)throw fail(404,'product_unavailable');
    await c.query('DELETE FROM shop.catalog_bundle_components WHERE product_id=$1',[data.productId]);
    await c.query('INSERT INTO shop.catalog_bundle_components (product_id,component_id,position) SELECT $1,id,pos::int FROM unnest($2::text[]) WITH ORDINALITY a(id,pos)',[data.productId,data.componentIds]);
   }
   const {rows}=await c.query('SELECT component_id AS id FROM shop.catalog_bundle_components WHERE product_id=$1 ORDER BY position',[data.productId]);
   result={productId:data.productId,componentIds:rows.map(x=>x.id)};
  }
  if(type==='size'){
   if(raw){
    if(raw.remove===true)await c.query('DELETE FROM shop.catalog_brand_size_guides WHERE category_id=$1 AND brand_id=$2',[data.categoryId,data.brandId]);
    else {
     const links=await c.query('SELECT 1 FROM shop.categories c CROSS JOIN shop.brands b WHERE c.id=$1 AND b.id=$2 AND b.enabled',[data.categoryId,data.brandId]);
     if(!links.rowCount)throw fail(409,'guide_assignment_unavailable');
     await c.query(`INSERT INTO shop.catalog_brand_size_guides(category_id,brand_id,measurements) VALUES($1,$2,$3::jsonb)
      ON CONFLICT(category_id,brand_id) DO UPDATE SET measurements=excluded.measurements,updated_at=statement_timestamp()`,[data.categoryId,data.brandId,JSON.stringify(readyRows)]);
    }
   }
   const {rows:[stored]}=await c.query('SELECT measurements AS rows,updated_at AS "updatedAt" FROM shop.catalog_brand_size_guides WHERE category_id=$1 AND brand_id=$2',[data.categoryId,data.brandId]);
   result=stored??{rows:[],updatedAt:null};
  }
  await c.query('COMMIT');return result;
 } catch(error) {
  await c.query('ROLLBACK');throw error;
 } finally { c.release(); }
}
