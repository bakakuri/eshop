const fail=(status,message)=>Object.assign(Error(message),{status});
const hash=/^[a-f0-9]{64}$/;
const id=/^[a-z0-9][a-z0-9_-]{0,159}$/i;
export const safetyViews=['diagnostics','storage','media-plan','homepage-preview','publication-review','rollback'];
const pathHash=(path,key)=>typeof path==='string'&&path.replace(/^\/?assets\/img\//,'')==='media/'+key+'.png';
const findSlots=(data,key,path=[],out=[])=>{
 if(pathHash(data,key))out.push(path.map(p=>String(p).replaceAll('~','~0').replaceAll('/','~1')).join('/'));
 else if(data&&typeof data==='object')for(const [k,v] of Object.entries(data))findSlots(v,key,[...path,k],out);
 return out;
};
const quota=(s)=>typeof s==='string'&&/^\d{1,15}$/.test(s)&&Number(s)>0?Number(s):null;
export async function founderCatalogSafety(c,actor,view,q,body,env=process.env){
 if(view==='diagnostics'){
  if(body)throw fail(400,'catalog_ops_invalid_query');
  const code=q.get('term')?.trim().toUpperCase()||null;
  if(code&&!/^[A-F0-9]{12}$/.test(code))throw fail(400,'catalog_ops_invalid_trace');
  return (await c.query('SELECT shop.founder_safe_failure_report($1,$2) AS result',[actor,code])).rows[0].result;
 }
 if(view==='storage'){
  if(body)throw fail(400,'catalog_ops_invalid_query');
  const {rows}=await c.query(`SELECT coalesce(object_provider,'database') AS provider,sum(coalesce(object_size,octet_length(content))+coalesce(object_thumb_size,0))::text AS bytes
   FROM shop.local_media GROUP BY 1 UNION ALL SELECT 'db-total',pg_database_size(current_database())::text`);
  const keys={database:null,'db-total':'ESHOP_DB_QUOTA_BYTES',supabase:'ESHOP_SUPABASE_OBJECT_QUOTA_BYTES','supabase-edge':'ESHOP_SUPABASE_OBJECT_QUOTA_BYTES',vercel:'ESHOP_VERCEL_OBJECT_QUOTA_BYTES'};
  const totals=new Map(rows.map(r=>[r.provider,Number(r.bytes)]));
  const supabaseMeasured=(totals.get('supabase')??0)+(totals.get('supabase-edge')??0);
  totals.delete('supabase-edge');totals.set('supabase',supabaseMeasured);
  for(const name of ['vercel','database'])if(!totals.has(name))totals.set(name,0);
  return {rows:[...totals].map(([provider,bytes])=>{
   // Conservative EasyShop operating targets, not a claim about real-time provider billing.
   const operating=env.VERCEL_ENV==='production'&&env.VERCEL_PROJECT_PRODUCTION_URL==='eshop-five-puce.vercel.app'
    ?({'db-total':400_000_000,supabase:750_000_000}[provider]??null):null;
   const configured=quota(env[keys[provider]]),limit=configured??operating;
   return {provider,bytes,limit,limitSource:configured?'configured':operating?'operating':null,remaining:limit===null?null:Math.max(0,limit-bytes),warning:limit!==null&&bytes/limit>=.8,
    estimate:provider==='db-total'?'project-db':'tracked-app-only'};
  })};
 }
 if(view==='homepage-preview'){
  if(body)throw fail(400,'catalog_ops_invalid_query');
  const {rows}=await c.query(`SELECT id,title,description,eyebrow,badge,cta,theme,enabled,position,
   coalesce(image_asset,'media/'||image_hash||'.png') AS image FROM shop.home_banners ORDER BY position,id LIMIT 30`);
  return {items:rows};
 }
 if(view==='media-plan'){
  if(body)throw fail(400,'catalog_ops_invalid_query');
  const [from,to,...other]=(q.get('term')||'').trim().split(/\s+/);
  if(!hash.test(from||'')||!hash.test(to||'')||from===to||other.length)throw fail(400,'catalog_ops_invalid_media_plan');
  const {rows:assets}=await c.query('SELECT hash,archived,seller_store_id IS NOT NULL AS seller FROM shop.local_media WHERE hash=ANY($1)',[[from,to]]);
  const a=assets.find(r=>r.hash===from),b=assets.find(r=>r.hash===to);
  if(!a||!b||b.archived)throw fail(404,'catalog_ops_replacement_not_found');
  const qualified=['media/'+from+'.png','assets/img/media/'+from+'.png','/assets/img/media/'+from+'.png'];
  const {rows}=await c.query(`SELECT 'product-image' AS kind, product_id||':'||position AS id,'path' AS field FROM shop.product_images WHERE path=ANY($2)
   UNION ALL SELECT 'variant', id::text, 'image_paths['||(img.n-1)||']' FROM shop.variants CROSS JOIN LATERAL unnest(image_paths) WITH ORDINALITY img(path,n) WHERE img.path=ANY($2)
   UNION ALL SELECT 'option-value',product_id||':'||group_id||':'||value,'image_paths['||(img.n-1)||']' FROM shop.option_values CROSS JOIN LATERAL unnest(image_paths) WITH ORDINALITY img(path,n) WHERE img.path=ANY($2)
   UNION ALL SELECT 'category',id,'image' FROM shop.categories WHERE image=ANY($2)
   UNION ALL SELECT 'brand',id::text,'image_hash' FROM shop.brands WHERE image_hash=$1
   UNION ALL SELECT 'banner',id::text,'image_hash' FROM shop.home_banners WHERE image_hash=$1
   UNION ALL SELECT 'banner',id::text,'image_asset' FROM shop.home_banners WHERE image_asset=ANY($2)
   UNION ALL SELECT 'seller-offer',id::text,'image_hash' FROM shop.seller_offers WHERE image_hash=$1
   LIMIT 301`,[from,qualified]);
  const {rows:payloads}=await c.query('SELECT id,payload FROM shop.catalog_products WHERE position($1 in payload::text)>0 LIMIT 201',[from]);
  for(const p of payloads.slice(0,200))for(const field of findSlots(p.payload,from))rows.push({kind:'product',id:p.id,field:'/'+field});
  const {rows:privateUses}=await c.query('SELECT kind,ref_count AS count FROM shop.founder_private_media_references($1) WHERE hash=$2',[actor,from]);
  return {from,to,items:rows.slice(0,300),privateUses,truncated:rows.length>300||payloads.length>200,scopeMismatch:a.seller||b.seller,readOnly:true};
 }
 if(view==='publication-review'){
  if(body&&(!id.test(body.id||'')||!hash.test(body.fingerprint||'')||!['approved','rejected'].includes(body.decision)||Object.keys(body).some(k=>!['id','fingerprint','decision'].includes(k))))throw fail(400,'catalog_ops_invalid_review');
  const r=(await c.query('SELECT shop.founder_publication_review($1,$2,$3,$4) AS result',[actor,body?.id??null,body?.fingerprint??null,body?.decision??null])).rows[0].result;
  if(r.error)throw fail(409,'catalog_ops_stale');
  return r;
 }
 if(view==='rollback'){
  const selection=body?.id??q.get('term')??null;
  if(selection!==null&&!/^[1-9][0-9]{0,18}$/.test(selection)||body&&(!body.expected||typeof body.expected!=='object'||Array.isArray(body.expected)||Object.keys(body).some(k=>!['id','expected'].includes(k))))throw fail(400,'catalog_ops_invalid_rollback');
  const r=(await c.query('SELECT shop.founder_selective_rollback($1,$2,$3) AS result',[actor,selection,body?.expected??null])).rows[0].result;
  if(r.error)throw fail(409,'catalog_ops_stale');
  return r;
 }
 throw fail(400,'catalog_ops_invalid_query');
}
