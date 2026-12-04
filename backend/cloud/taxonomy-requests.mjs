import {assertBrandCategory,linkCategoryBrand} from './category-brands.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {mediaPattern,validateImage} from '../src/local-media.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const cat=/^[a-zA-Z0-9_-]{1,160}$/;
const brandId=/^[1-9][0-9]{0,18}$/;
const queueFilter=query=>{
 if(!query?.has('queueStatus'))return null;
 const status=query.get('queueStatus'),kind=query.get('queueKind')??'all',raw=query.get('queueOffset')??'0';
 if(!['all','pending','approved','rejected'].includes(status)||!['all','category','brand'].includes(kind)||!/^\d{1,5}$/.test(raw)||Number(raw)>10000)throw fail(400,'invalid_taxonomy_filter');
 return {status,kind,offset:Number(raw)};
};
const clean=(value,max)=>{
 if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/u.test(value))throw fail(400,'invalid_taxonomy_request');
 return value.normalize('NFC').trim().replace(/\s+/gu,' ');
};
const noteText=value=>clean(typeof value==='string'?value.replace(/[\r\n\t]+/g,' '):value,1000);
const normalized=value=>value.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
const projection=`r.id,r.seller_id AS "sellerId",s.name AS "storeName",r.parent_id AS "parentId",r.segments,r.brand,r.note,r.status,r.category_id AS "categoryId",r.brand_id::text AS "brandId",r.review_note AS "reviewNote",r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt"`;
const categoriesSql=`WITH RECURSIVE visible AS (
 SELECT id,title,parent_id,image,position,ARRAY[id] AS visited FROM shop.categories WHERE parent_id IS NULL AND enabled
 UNION ALL SELECT c.id,c.title,c.parent_id,c.image,c.position,p.visited||c.id FROM shop.categories c JOIN visible p ON c.parent_id=p.id
 WHERE c.enabled AND NOT c.id=ANY(p.visited)
) SELECT id,title AS name,parent_id AS "parentId",image FROM visible ORDER BY position,id`;
const optionalCat=value=>{
 if(value===undefined||value===null||value==='')return null;
 if(typeof value!=='string'||!cat.test(value))throw fail(400,'invalid_taxonomy_request');
 return value;
};
const ensureKeys=(body,keys)=>{
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!keys.includes(k)))throw fail(400,'invalid_taxonomy_request');
};
export function taxonomyRequests(pool){
 async function run(actor,scope,mutating,operation){
  if(typeof actor!=='string'||!uuid.test(actor)||!['seller','founder'].includes(scope))throw fail(403,'forbidden');
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await c.query("SELECT set_config('eshop.taxonomy_actor',$1,true)",[actor]);
   if(mutating&&scope==='founder')await c.query('SELECT pg_advisory_xact_lock(406000)');
   let seller=null;
   if(scope==='founder'){
    const allowed=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(mutating?' FOR SHARE':''),[actor]);
    if(!allowed.rowCount)throw fail(403,'founder_required');
   }else{
    const result=await c.query("SELECT s.id FROM shop.seller_stores s JOIN shop.local_users u ON u.id=s.owner_id WHERE s.owner_id=$1 AND s.status='approved' AND NOT u.blocked ORDER BY s.id LIMIT 1"+(mutating?' FOR UPDATE OF s':''),[actor]);
    seller=result.rows[0]?.id;
    if(!seller)throw fail(403,'seller_not_approved');
   }
   const result=await operation(c,seller,scope==='founder'?actor:null);await c.query('COMMIT');return result;
  }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
 }
 async function snapshot(c,seller,founderActor,filter=null){
  let result;
  if(founderActor){
   const {rows}=filter?await c.query('SELECT shop.founder_taxonomy_queue($1,$2,$3,30,$4) AS inbox',[founderActor,filter.status,filter.kind,filter.offset]):
    await c.query('SELECT shop.founder_taxonomy_inbox($1) AS inbox',[founderActor]);
   result=rows[0].inbox;
  }else{
   const {rows}=await c.query(`WITH selected AS (
   SELECT ${projection} FROM shop.taxonomy_requests r JOIN shop.seller_stores s ON s.id=r.seller_id
   WHERE ($1::uuid IS NULL OR r.seller_id=$1) ORDER BY (r.status='pending') DESC,r.created_at DESC,r.id LIMIT 100
  ) SELECT (SELECT count(*)::int FROM shop.taxonomy_requests WHERE status='pending' AND ($1::uuid IS NULL OR seller_id=$1)) AS pending,
   coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY (a.status='pending') DESC,a."createdAt" DESC,a.id) FROM selected a),'[]'::jsonb) AS requests`,[seller]);
   result=rows[0];
  }
  const {rows:categories}=await c.query(categoriesSql);
  const {rows:brands}=await c.query('SELECT id::text,name FROM shop.brands WHERE enabled ORDER BY name,id');
  return {...result,categories:categories.map(({image,...publicCategory})=>publicCategory),brands};
 }
 return {
  get(actor,scope,query){return run(actor,scope,false,(c,seller,founder)=>snapshot(c,seller,founder,founder?queueFilter(query):null));},
  change(actor,scope,body){return run(actor,scope,true,async(c,seller,founderActor)=>{
   if(scope==='seller'){
    ensureKeys(body,['action','parentId','segments','brand','note']);
    if(body.action!=='create'||!Array.isArray(body.segments)||body.segments.length>5)throw fail(400,'invalid_taxonomy_request');
    const parent=optionalCat(body.parentId),segments=body.segments.map(v=>clean(v,100));
    const brand=clean(body.brand??'',100),note=noteText(body.note??'');
    if(segments.some(v=>!v)||(!segments.length&&!brand))throw fail(400,'invalid_taxonomy_request');
    if(parent&&!(await c.query(`SELECT 1 FROM (${categoriesSql}) visible WHERE id=$1`,[parent])).rowCount)throw fail(409,'taxonomy_parent_unavailable');
    const fingerprint=createHash('sha256').update(JSON.stringify([parent,segments.map(normalized),normalized(brand)])).digest('hex');
    if((await c.query("SELECT 1 FROM shop.taxonomy_requests WHERE seller_id=$1 AND fingerprint=$2 AND status='pending'",[seller,fingerprint])).rowCount)return snapshot(c,seller,founderActor);
    const {rows:[{count}]}=await c.query("SELECT count(*)::int AS count FROM shop.taxonomy_requests WHERE seller_id=$1 AND (status='pending' OR created_at>now()-interval '24 hours')",[seller]);
    if(count>=15)throw fail(429,'taxonomy_request_limit');
    await c.query('INSERT INTO shop.taxonomy_requests(id,requester_id,seller_id,parent_id,segments,brand,note,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),actor,seller,parent,segments,brand,note,fingerprint]);
   }else{
    ensureKeys(body,['action','id','status','categoryId','brandId','note']);
    if(body.action!=='review'||typeof body.id!=='string'||!uuid.test(body.id)||!['approved','rejected'].includes(body.status))throw fail(400,'invalid_taxonomy_request');
    const note=noteText(body.note??''),category=optionalCat(body.categoryId),brand=body.brandId===undefined||body.brandId===null||body.brandId===''?null:body.brandId;
    if(brand!==null&&(typeof brand!=='string'||!brandId.test(brand)||BigInt(brand)>9223372036854775807n))throw fail(400,'invalid_taxonomy_request');
    if(body.status==='rejected'&&(category||brand))throw fail(400,'invalid_taxonomy_request');
    if(body.status==='rejected'&&!note)throw fail(400,'application_rejection_reason_required');
    const {rows:[request]}=await c.query('SELECT id,status,parent_id,segments,brand,category_id,brand_id::text,review_note FROM shop.taxonomy_requests WHERE id=$1',[body.id]);
    if(!request)throw fail(404,'taxonomy_request_not_found');
    if(request.status!=='pending'){
     if(request.status===body.status&&request.category_id===category&&request.brand_id===brand&&request.review_note===note)return snapshot(c,seller,founderActor);
     throw fail(409,'taxonomy_request_already_reviewed');
    }
    if(body.status==='approved'){
     if(Boolean(category)!==Boolean(request.segments.length)||Boolean(brand)!==Boolean(request.brand))throw fail(409,'taxonomy_fulfillment_required');
     if(category){
      const {rows}=await c.query(categoriesSql);const known=new Map(rows.map(v=>[v.id,v]));
      let id=category;
      for(const segment of [...request.segments].reverse()){
       const record=known.get(id);
       if(!record||normalized(record.name)!==normalized(segment))throw fail(409,'taxonomy_category_mismatch');
       try{
        await validateImage(c,record.image);
        const hash=record.image.match(mediaPattern)?.[1];
        if(hash&&!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND NOT archived AND seller_store_id IS NULL',[hash])).rowCount)throw Error();
       }catch(e){if(e.code&&e.code!=='ENOENT')throw e;throw fail(409,'taxonomy_category_png_required');}
       id=record.parentId;
      }
      if(id!==request.parent_id)throw fail(409,'taxonomy_category_mismatch');
     }
     if(brand){
      const {rows:[existing]}=await c.query('SELECT name FROM shop.brands WHERE id=$1 AND enabled',[brand]);
      if(!existing||normalized(existing.name)!==normalized(request.brand))throw fail(409,'taxonomy_brand_mismatch');
      // When the founder approves a category plus its brand, fulfill both and link them atomically.
      if(category){
       await assertBrandCategory(c,category);
       await linkCategoryBrand(c,category,brand);
      }
     }
    }
    await c.query('UPDATE shop.taxonomy_requests SET status=$2,category_id=$3,brand_id=$4,review_note=$5,reviewed_by=$6,reviewed_at=now() WHERE id=$1',[body.id,body.status,category,brand,note,actor]);
    await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'taxonomy.'+body.status,body.id]);
   }
   return snapshot(c,seller,founderActor);
  });}
 };
}
