import {createHash} from 'node:crypto';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
export const reportReasons=Object.freeze(['misleading','counterfeit','prohibited','inappropriate','other']);
const forbiddenControls=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const statusMap={unauthorized:401,founder_required:403,report_forbidden:403,favorite_required:409,unavailable:404,watch_limit:409,report_exists:409,report_limit:429,invalid:400};
const actions=new Set(['watch','unwatch','price-read','report','resolve']);
const only=(record,keys)=>Object.keys(record).every(k=>keys.includes(k));
function text(v,max){
 if(v===undefined||v===null)return '';
 if(typeof v!=='string'||forbiddenControls.test(v)||[...v].length>max)throw fail(400,'signals_invalid');
 return v.trim();
}
const invalid=()=>fail(400,'signals_invalid');

// Normalize Vercel catch-all transport without letting conflicting query representations through.
export function signalsQuery(search,transport){
 const out=new URLSearchParams();
 for(const key of ['view','productId']){
  const values=search.getAll(key);
  if(values.length>1)throw invalid();
  if(transport&&typeof transport==='object'&&Object.hasOwn(transport,key)){
   const raw=transport[key];
   if(typeof raw==='string')values.push(raw);
   else if(Array.isArray(raw)&&raw.length===1&&typeof raw[0]==='string')values.push(raw[0]);
   else if(raw!==undefined)throw invalid();
  }
  const unique=[...new Set(values)];
  if(unique.length>1)throw invalid();
  if(unique.length)out.set(key,unique[0]);
 }
 return out;
}

async function transaction(pool,actor,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.signals_actor',$1,true)",[actor]);
  const result=await fn(c);
  await c.query('COMMIT');
  return result;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
const value=async(c,sql,args=[])=> (await c.query(sql,args)).rows[0]?.value??null;
async function rate(pool,actor,action){
 const bucket=createHash('sha256').update('eshop-storefront-signals:v1:'+action+':'+actor).digest('hex');
 const cap=action==='report'?4:25;
 const out=await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`,[bucket,cap]);
 if(!out.rowCount)throw fail(429,'try_again_later');
}

/** Caller validates method, authenticated cookie/session and write Origin, then enforces an 8 KiB JSON cap. */
export async function storefrontSignals(pool,user,query,body=null){
 if(!uuid(user?.id))throw fail(401,'signals_unauthorized');
 const actor=user.id;
 if(body!==null){
  if(typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(body,'action')||!actions.has(body.action)||[...query.keys()].length)throw invalid();
  const action=body.action;
  let call, params;
  if(action==='resolve'){
   if(!user?.founder)throw fail(403,'signals_founder_required');
   if(!only(body,['action','reportId','outcome','note'])||!uuid(body.reportId)||!['resolved','dismissed'].includes(body.outcome))throw invalid();
   call='SELECT shop.storefront_report_resolve($1,$2,$3) AS value';
   params=[body.reportId,body.outcome,text(body.note,500)];
  }else if(action==='price-read'){
   if(!only(body,['action','noticeId'])||!uuid(body.noticeId))throw invalid();
   call='SELECT shop.storefront_price_read($1) AS value';
   params=[body.noticeId];
  }else if(action==='report'){
   if(!only(body,['action','productId','reason','details'])||!slug(body.productId)||!reportReasons.includes(body.reason))throw invalid();
   const detail=text(body.details,1000);
   if(body.reason==='other'&&[...detail].length<5)throw invalid();
   call='SELECT shop.storefront_report_add($1,$2,$3) AS value';
   params=[body.productId,body.reason,detail];
  }else{
   if(!only(body,['action','productId'])||!slug(body.productId))throw invalid();
   call='SELECT shop.storefront_price_change($1,$2) AS value';
   params=[body.productId,action];
  }
  await rate(pool,actor,action);
  return transaction(pool,actor,async c=>{
   const r=await value(c,call,params);
   if(r!=='ok')throw fail(statusMap[r]??503,r?'signals_'+r:'signals_unavailable');
   return {ok:true};
  });
 }
 let call,params=[],noData=401;
 const view=query.get('view');
 if(view!==null){
  if(query.getAll('view').length!==1||[...query.keys()].some(k=>k!=='view'))throw invalid();
  if(view==='moderation'){
   if(!user?.founder)throw fail(403,'signals_founder_required');
   call='SELECT shop.storefront_report_queue() AS value';noData=403;
  }else if(view==='inbox'||view==='summary'){
   call='SELECT shop.storefront_price_inbox($1) AS value';params=[view==='summary'];
  }else if(view==='favorites'){
   call='SELECT shop.storefront_signals_favorites() AS value';
  }else throw invalid();
 }else{
  if(query.getAll('productId').length!==1||[...query.keys()].some(k=>k!=='productId')||!slug(query.get('productId')))throw invalid();
  call='SELECT shop.storefront_signals_product($1) AS value';params=[query.get('productId')];noData=404;
 }
 return transaction(pool,actor,async c=>{
  const result=await value(c,call,params);
  if(!result)throw fail(noData,noData===403?'signals_founder_required':noData===404?'signals_unavailable':'signals_unauthorized');
  return result;
 });
}
