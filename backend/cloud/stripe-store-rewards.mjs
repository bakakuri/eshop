import {createHash} from 'node:crypto';
import {actorTxn} from './purchase-chats.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const invalid=()=>fail(400,'stripe_rewards_invalid');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const code=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(x);
const integer=(min,max)=>x=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const shapes={
 coupon_create:{storeId:uuid,code,percent:integer(1,90),minMinor:integer(0,10000000),endsAt:date},
 coupon_set_enabled:{storeId:uuid,code,enabled:x=>typeof x==='boolean'},
 credit_grant:{storeId:uuid,buyerId:uuid,id:uuid,amountMinor:integer(1,1000000)}
};
const statuses={invalid:400,forbidden:403,conflict:409,unavailable:404};
export function stripeRewardsRequest(query,body=null){
 if(body!==null){
  if(query.size||!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(shapes,body.action))throw invalid();
  const shape=shapes[body.action], params={};
  if(Object.keys(body).length!==Object.keys(shape).length+1)throw invalid();
  for(const [key,validate] of Object.entries(shape)){
   if(!Object.hasOwn(body,key)||!validate(body[key]))throw invalid();
   params[key]=body[key];
  }
  return {action:body.action,params};
 }
 const view=query.get('view')??'summary',storeId=query.get('storeId');
 if(!['summary','manage'].includes(view)||query.getAll('view').length>1||query.getAll('storeId').length>1||
  [...query.keys()].some(x=>!['view','storeId'].includes(x))||(storeId!==null&&(view!=='manage'||!uuid(storeId))))throw invalid();
 return {action:view,params:storeId?{storeId}:{}};
}
export async function stripeStoreRewards(pool,user,query,body=null){
 if(!uuid(user?.id))throw fail(401,'stripe_rewards_unauthorized');
 const {action,params}=stripeRewardsRequest(query,body);
 const bucket=createHash('sha256').update('stripe-store-rewards:'+user.id+':'+(body?'write':'read')).digest('hex');
 if(!(await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
   VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
   ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
   WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`,[bucket,body?12:45])).rowCount)throw fail(429,'try_again_later');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('lock_timeout','3000',true)",[user.id]);
  const {rows:[row]}=await c.query('SELECT shop.stripe_rewards_dashboard($1,$2::jsonb) AS result',[action,JSON.stringify(params)]);
  const r=row?.result;
  if(r?.error)throw fail(statuses[r.error]??503,'stripe_rewards_'+r.error);
  if(r?.mode!=='sandbox')throw fail(503,'stripe_rewards_unavailable');
  return r;
 });
}
