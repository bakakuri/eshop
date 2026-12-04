import {randomUUID} from 'node:crypto';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const digest=/^[a-f0-9]{64}$/;
export const sellerOfferThemes=['violet','sunrise','linen'];
const publicFields=`b.id,b.title,b.body,b.cta,b.theme,
 CASE WHEN m.hash IS NULL THEN NULL ELSE 'media/'||m.hash||'.png' END AS image`;
const adminFields=publicFields+`,b.image_hash AS "imageHash",b.enabled,b.starts_at AS "startsAt",b.ends_at AS "endsAt",b.position`;
const platformImage=`LEFT JOIN shop.local_media m ON m.hash=b.image_hash AND NOT m.archived AND m.seller_store_id IS NULL`;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const only=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k));
function text(value,max,need=false){
 if(typeof value!=='string')throw fail(400,'seller_offer_invalid_text');
 const str=value.trim();
 if((need&&!str)||[...str].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(str))throw fail(400,'seller_offer_invalid_text');
 return str;
}
function utc(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))throw fail(400,'seller_offer_invalid_schedule');
 const d=new Date(value);
 if(!Number.isFinite(d.getTime())||d.toISOString()!==value)throw fail(400,'seller_offer_invalid_schedule');
 return value;
}
export function normalizeSellerOffer(value){
 if(!only(value,['id','title','body','cta','theme','imageHash','enabled','startsAt','endsAt'])||
  (value.id!=null&&(typeof value.id!=='string'||!uuid.test(value.id)))||
  (value.imageHash!=null&&(typeof value.imageHash!=='string'||!digest.test(value.imageHash)))||
  !sellerOfferThemes.includes(value.theme)||typeof value.enabled!=='boolean')throw fail(400,'seller_offer_invalid');
 const startsAt=utc(value.startsAt),endsAt=utc(value.endsAt);
 if(startsAt&&endsAt&&startsAt>=endsAt)throw fail(400,'seller_offer_invalid_schedule');
 return {id:value.id||null,title:text(value.title,110,true),body:text(value.body??'',280),cta:text(value.cta??'',35),
  theme:value.theme,imageHash:value.imageHash||null,enabled:value.enabled,startsAt,endsAt};
}
async function founder(c,id,lock=false){
 const r=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(lock?' FOR SHARE':''),[id]);
 if(!r.rowCount)throw fail(403,'founder_required');
}
async function adminList(c){
 const {rows:offers}=await c.query(`SELECT ${adminFields} FROM shop.seller_offers b ${platformImage} ORDER BY b.position,b.id LIMIT 30`);
 const {rows:media}=await c.query(`SELECT hash,filename,width,height FROM shop.local_media
  WHERE seller_store_id IS NULL AND NOT archived AND COALESCE(object_size,octet_length(content))<=2900000 ORDER BY created_at DESC,hash LIMIT 150`);
 return {offers,media,serverNow:new Date().toISOString()};
}

export function sellerOffers(pool){
 return {async get(actorId){
  // Approvals/schedules are checked in the same statement as delivery of the copy.
  const {rows:[result]}=await pool.query(`
   SELECT COALESCE((SELECT jsonb_agg(to_jsonb(o)-'position' ORDER BY o.position,o.id) FROM (
    SELECT ${publicFields},b.position FROM shop.seller_offers b ${platformImage}
    WHERE b.enabled AND (b.starts_at IS NULL OR b.starts_at<=statement_timestamp())
     AND (b.ends_at IS NULL OR b.ends_at>statement_timestamp())
    ORDER BY b.position,b.id LIMIT 12
   ) o),'[]'::jsonb) AS offers
   FROM shop.seller_stores s JOIN shop.local_users u ON u.id=s.owner_id
   WHERE u.id=$1 AND NOT u.blocked AND s.status='approved'`,[actorId]);
  if(!result)throw fail(403,'seller_not_approved');
  return {offers:result.offers.map(({position,...offer})=>offer)};
 }};
}

export function sellerOffersAdmin(pool){
 return {async get(actorId){await founder(pool,actorId);return adminList(pool);},async change(actorId,request){
  if(!plain(request))throw fail(400,'seller_offer_invalid');
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await c.query('SELECT pg_advisory_xact_lock(406000)');
   await founder(c,actorId,true);
   await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actorId]);
   const {action,id}=request;
   if(action==='save'){
    if(!only(request,['action','offer']))throw fail(400,'seller_offer_invalid');
    const offer=normalizeSellerOffer(request.offer);
    if(offer.imageHash&&!(await c.query(`SELECT 1 FROM shop.local_media WHERE hash=$1
      AND seller_store_id IS NULL AND NOT archived AND COALESCE(object_size,octet_length(content))<=2900000`,[offer.imageHash])).rowCount)throw fail(400,'seller_offer_invalid_image');
    const vals=[offer.title,offer.body,offer.cta,offer.theme,offer.imageHash,offer.enabled,offer.startsAt,offer.endsAt];
    if(offer.id){
     if(!(await c.query(`UPDATE shop.seller_offers SET title=$1,body=$2,cta=$3,theme=$4,image_hash=$5,enabled=$6,
      starts_at=$7,ends_at=$8,updated_at=statement_timestamp() WHERE id=$9`,[...vals,offer.id])).rowCount)throw fail(404,'seller_offer_not_found');
    }else{
     const {rows:[usage]}=await c.query('SELECT count(*)::int AS n,coalesce(max(position)+1,0) AS next FROM shop.seller_offers');
     if(usage.n>=30)throw fail(409,'seller_offer_limit');
     await c.query(`INSERT INTO shop.seller_offers(title,body,cta,theme,image_hash,enabled,starts_at,ends_at,position,id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[...vals,usage.next,randomUUID()]);
    }
   }else if(['toggle','delete','move-up','move-down'].includes(action)){
    if(typeof id!=='string'||!uuid.test(id)||!only(request,action==='toggle'?['action','id','enabled']:['action','id']))throw fail(400,'seller_offer_invalid');
    if(action==='toggle'){
     if(typeof request.enabled!=='boolean')throw fail(400,'seller_offer_invalid');
     if(!(await c.query('UPDATE shop.seller_offers SET enabled=$2,updated_at=statement_timestamp() WHERE id=$1',[id,request.enabled])).rowCount)throw fail(404,'seller_offer_not_found');
    }else if(action==='delete'){
     if(!(await c.query('DELETE FROM shop.seller_offers WHERE id=$1',[id])).rowCount)throw fail(404,'seller_offer_not_found');
    }else{
     const {rows}=await c.query('SELECT id,(ends_at IS NOT NULL AND ends_at<=statement_timestamp()) AS ended FROM shop.seller_offers ORDER BY position,id');
     const i=rows.findIndex(x=>x.id===id);if(i<0)throw fail(404,'seller_offer_not_found');
     if(rows[i].ended)throw fail(400,'seller_offer_invalid');
     const step=action==='move-up'?-1:1;
     let j=i+step;while(j>=0&&j<rows.length&&rows[j].ended)j+=step;
     if(j>=0&&j<rows.length){
      [rows[i],rows[j]]=[rows[j],rows[i]];
      await c.query('UPDATE shop.seller_offers b SET position=(x.ord-1)::int FROM unnest($1::uuid[]) WITH ORDINALITY x(id,ord) WHERE b.id=x.id',[rows.map(x=>x.id)]);
     }
    }
   }else throw fail(400,'seller_offer_invalid');
   await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actorId,'seller-offer.'+action,id??request.offer?.id??'new']);
   const r=await adminList(c);
   await c.query('COMMIT');return r;
  }catch(e){try{await c.query('ROLLBACK');}catch{}if(e.code==='P0001'&&e.message==='campaign_schedule_managed')throw fail(409,e.message);throw e;}finally{c.release();}
 }};
}
