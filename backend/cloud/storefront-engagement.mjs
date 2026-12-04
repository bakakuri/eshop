import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
// PostgreSQL bigints travel as strings so identifiers retain full precision.
const variantKey=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
const actions=new Set(['review','subscribe','unsubscribe','read','moderate','review-vote']);
const statusMap={unauthorized:401,founder_required:403,unavailable:404,review_unavailable:404,delivery_required:403,
 review_exists:409,already_available:409,subscription_limit:409,invalid:400};
const signature=Buffer.from('89504e470d0a1a0a','hex');
function badImage(){return fail(400,'invalid_review_photo');}

export function normalizeReviewPhoto(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='string'||input.length<92||input.length>357336||input.length%4!==0||!/^[a-zA-Z0-9+/]+={0,2}$/.test(input))throw badImage();
 const src=Buffer.from(input,'base64');
 if(src.length<67||src.length>268000||src.toString('base64')!==input||!src.subarray(0,8).equals(signature)||
    src.readUInt32BE(8)!==13||src.toString('ascii',12,16)!=='IHDR')throw badImage();
 const w=src.readUInt32BE(16),h=src.readUInt32BE(20);
 if(w<16||h<16||w>640||h>640||w*h>409600||src[24]!==8||![0,2,3,4,6].includes(src[25])||src[26]!==0||src[27]!==0||src[28]!==0)throw badImage();
 try{
  const png=PNG.sync.read(src,{checkCRC:true});
  if(png.width!==w||png.height!==h||png.data.length!==w*h*4)throw badImage();
  const result=PNG.sync.write({width:w,height:h,data:png.data},{colorType:6,bitDepth:8,deflateLevel:9});
  if(result.length>268000)throw badImage();
  return result;
 }catch{throw badImage();}
}

async function transaction(pool,actor,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor||'']);
  const data=await fn(c);
  await c.query('COMMIT');
  return data;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
const setResult=async(c,sql,args)=>(await c.query(sql,args)).rows[0]?.value??null;
const status=v=>{if(v!=='ok')throw fail(statusMap[v]??503,v?('engagement_'+v):'engagement_unavailable');};
const isBody=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(obj,allowed)=>Object.keys(obj).every(k=>allowed.includes(k));
const querySet=(query,names)=>[...query.keys()].every(k=>names.includes(k))&&names.every(k=>query.getAll(k).length<=1);
// Vercel catch-all rewrites may forward path captures or put the original
// query in req.query. Keep only the three fields this endpoint understands,
// while rejecting conflicting representations of a real input.
export function engagementQuery(search,transport){
 const out=new URLSearchParams();
 for(const key of ['view','id','productId']){
  const values=search.getAll(key);
  if(transport&&typeof transport==='object'&&Object.hasOwn(transport,key)){
   const raw=transport[key];
   if(typeof raw==='string')values.push(raw);
   else if(Array.isArray(raw)&&raw.every(v=>typeof v==='string'))values.push(...raw);
   else if(raw!==undefined)throw fail(400,'engagement_invalid');
  }
  const unique=[...new Set(values)];
  if(unique.length>1)throw fail(400,'engagement_invalid');
  if(unique.length)out.set(key,unique[0]);
 }
 return out;
}

async function rate(pool,actor,action){
 const bucket=createHash('sha256').update('eshop-engagement-rate:v1:'+action+':'+actor).digest('hex');
 const limit=action==='review'?4:action==='review-vote'?32:12;
 const result=await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`,[bucket,limit]);
 if(!result.rowCount)throw fail(429,'try_again_later');
}

/** Match a single URL. The HTTP boundary validates same-origin and the cookie before calling this function. */
export async function storefrontEngagement(pool,user,query,body=null){
 const actor=uuid(user?.id)?user.id:null;
 if(body!==null){
  if(!actor)throw fail(401,'engagement_unauthorized');
  if(!isBody(body)||!actions.has(body.action)||!querySet(query,[]))throw fail(400,'engagement_invalid');
  if(body.action==='review-vote'){
   if(!keys(body,['action','reviewId','direction'])||!uuid(body.reviewId)||!['up','down','clear'].includes(body.direction))throw fail(400,'engagement_invalid');
   await rate(pool,actor,body.action);
   return transaction(pool,actor,async c=>{
    const vote=await setResult(c,'SELECT shop.storefront_review_vote($1,$2) AS value',[body.reviewId,body.direction]);
    if(!vote||vote.error)status(vote?.error||'unavailable');
    return {vote};
   });
  }
  if(body.action==='moderate'){
   if(!user?.founder)throw fail(403,'engagement_founder_required');
   if(!keys(body,['action','reviewId','decision'])||!uuid(body.reviewId)||!['approve','reject'].includes(body.decision))throw fail(400,'engagement_invalid');
   await rate(pool,actor,body.action);
   return transaction(pool,actor,async c=>{status(await setResult(c,'SELECT shop.storefront_review_moderate($1,$2) AS value',[body.reviewId,body.decision]));return {ok:true};});
  }
  if(!slug(body.productId))throw fail(400,'engagement_invalid');
  if(body.action==='review'){
   const t=typeof body.text==='string'?body.text.trim():'';
   if(!keys(body,['action','productId','rating','text','photo'])||!Number.isInteger(body.rating)||body.rating<1||body.rating>5||
      !t||[...t].length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t))throw fail(400,'engagement_invalid');
   await rate(pool,actor,body.action);
   return transaction(pool,actor,async c=>{
    const current=await setResult(c,'SELECT shop.storefront_product_engagement($1) AS value',[body.productId]);
    if(!current)throw fail(404,'engagement_unavailable');
    if(!current.canReview)throw fail(403,'engagement_delivery_required');
    if(current.myReview)throw fail(409,'engagement_review_exists');
    status(await setResult(c,'SELECT shop.storefront_review_add($1,$2,$3,$4) AS value',[body.productId,body.rating,t,normalizeReviewPhoto(body.photo)]));
    return {ok:true,review:'pending'};
   });
  }
  const exact=Object.hasOwn(body,'variantId');
  if(!keys(body,['action','productId','variantId'])||(exact&&!variantKey(body.variantId)))throw fail(400,'engagement_invalid');
  await rate(pool,actor,body.action);
  return transaction(pool,actor,async c=>{
   const args=[body.productId,body.action];
   if(exact)args.splice(1,0,body.variantId);
   status(await setResult(c,exact?'SELECT shop.storefront_restock_variant_change($1,$2::bigint,$3) AS value':'SELECT shop.storefront_restock_change($1,$2) AS value',args));
   return {ok:true};
  });
 }
 const view=query.get('view');
 if(view==='review-votes'){
  if(!querySet(query,['view','productId'])||!slug(query.get('productId')))throw fail(400,'engagement_invalid');
  return transaction(pool,actor,async c=>{
   const votes=await setResult(c,'SELECT shop.storefront_review_votes($1) AS value',[query.get('productId')]);
   if(!Array.isArray(votes))throw fail(404,'engagement_unavailable');
   return {votes};
  });
 }
 if(view==='photo-reviews'){
  if(!querySet(query,['view','productId'])||!slug(query.get('productId')))throw fail(400,'engagement_invalid');
  return transaction(pool,actor,async c=>{
   const reviews=await setResult(c,'SELECT shop.catalog_photo_reviews($1) AS value',[query.get('productId')]);
   if(!reviews)throw fail(404,'engagement_unavailable');
   return {reviews};
  });
 }
 if(view==='photo'){
  if(!querySet(query,['view','id'])||!uuid(query.get('id')))throw fail(400,'engagement_invalid');
  return transaction(pool,actor,async c=>{
   const image=await setResult(c,'SELECT shop.storefront_review_image($1) AS value',[query.get('id')]);
   if(!Buffer.isBuffer(image))throw fail(404,'engagement_unavailable');
   return image;
  });
 }
 if(view==='inbox'||view==='moderation'){
  if(!querySet(query,['view']))throw fail(400,'engagement_invalid');
  if(!actor)throw fail(401,'engagement_unauthorized');
  if(view==='moderation'&&!user?.founder)throw fail(403,'engagement_founder_required');
  return transaction(pool,actor,async c=>{
   const result=await setResult(c,view==='inbox'?'SELECT shop.storefront_restock_inbox() AS value':'SELECT shop.storefront_review_queue() AS value',[]);
   if(!result)throw fail(view==='inbox'?401:403,view==='inbox'?'engagement_unauthorized':'engagement_founder_required');
   if(view!=='inbox')return {reviews:result};
   const exact=await setResult(c,'SELECT shop.storefront_variant_restock_inbox() AS value',[]);
   if(!exact)throw fail(401,'engagement_unauthorized');
   return {
    unread:Number(result.unread||0)+Number(exact.unread||0),
    waiting:[...(result.waiting||[]),...(exact.waiting||[])],
    notices:[...(result.notices||[]),...(exact.notices||[])].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))
   };
  });
 }
 if(!querySet(query,['productId'])||!slug(query.get('productId')))throw fail(400,'engagement_invalid');
 return transaction(pool,actor,async c=>{
  const result=await setResult(c,'SELECT shop.storefront_product_engagement($1) AS value',[query.get('productId')]);
  if(!result)throw fail(404,'engagement_unavailable');
  return {...result,variantRestock:await setResult(c,'SELECT shop.storefront_restock_variant_choices($1) AS value',[query.get('productId')])||[]};
 });
}


// Seller complaints and founder resolution share the scoped storefront actor.
export async function reviewComplaints(pool,user,query,body=null){
 const actor=uuid(user?.id)?user.id:null;
 if(!actor)throw fail(401,'unauthorized');
 let product=null,id=null,action,scope=null,reason=null;
 if(body===null){
  if(querySet(query,['queue'])&&query.get('queue')==='1'){
   if(!user?.founder)throw fail(403,'founder_required');
   action='queue';
  }else if(querySet(query,['productId'])&&slug(query.get('productId'))){
   action='store';product=query.get('productId');
  }else throw fail(400,'invalid');
 }else{
  if(!querySet(query,[])||!isBody(body))throw fail(400,'invalid');
  action=body.action;
  reason=typeof body.reason==='string'?body.reason.trim():'';
  if([...reason].length<8||[...reason].length>600||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(reason))throw fail(400,'invalid');
  if(action==='submit'){
   if(!keys(body,['action','productId','reviewId','scope','reason'])||!slug(body.productId)||!uuid(body.reviewId)||!['rating','comment','both'].includes(body.scope))throw fail(400,'invalid');
   product=body.productId;id=body.reviewId;scope=body.scope;
  }else if(action==='uphold'||action==='dismiss'){
   if(!user?.founder)throw fail(403,'founder_required');
   if(!keys(body,['action','complaintId','reason'])||!uuid(body.complaintId))throw fail(400,'invalid');
   id=body.complaintId;
  }else throw fail(400,'invalid');
  await rate(pool,actor,'review-complaint-'+action);
 }
 const result=await transaction(pool,actor,c=>setResult(c,'SELECT shop.review_complaints($1,$2,$3,$4,$5) AS value',[product,id,action,scope,reason]));
 const errors={invalid:400,unauthorized:401,founder_required:403,seller_required:403,review_unavailable:404,complaint_unavailable:404,complaint_exists:409};
 if(result?.error)throw fail(errors[result.error]||503,result.error);
 if(!result)throw fail(503,'unavailable');
 return result;
}
