const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const code=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(x);
const string=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x.trim()].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const whole=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const date=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const productId=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)&&x===x.toLowerCase();
const actionShape=Object.freeze({
 coupon_preview:{code,productId,quantity:x=>whole(x,1,99)},
 coupon_create:{code,name:x=>string(x,100),percent:x=>whole(x,1,75),minimumMinor:x=>whole(x,0,100000000),endsAt:date},
 coupon_set_enabled:{code,enabled:x=>typeof x==='boolean'},
 credit_grant:{id:uuid,email,amountMinor:x=>whole(x,1,1000000),note:x=>string(x,120)},
 credit_revoke:{id:uuid}
});
const adminActions=new Set(['admin','coupon_create','coupon_set_enabled','credit_grant','credit_revoke']);
export function rewardsAction(user,q,body){
 if(!uuid(user?.id))throw fail(401,'rewards_unauthorized');
 let action,params;
 if(body!==null&&body!==undefined){
  if(q.size||Array.isArray(body)||typeof body!=='object'||!Object.hasOwn(actionShape,body.action))throw fail(400,'rewards_invalid');
  action=body.action;
  const shape=actionShape[action],keys=Object.keys(shape);
  if(keys.length+1!==Object.keys(body).length||!keys.every(k=>Object.hasOwn(body,k)&&shape[k](body[k])))throw fail(400,'rewards_invalid');
  params=Object.fromEntries(keys.map(k=>[k,typeof body[k]==='string'?body[k].trim():body[k]]));
 }else{
  if(q.getAll('view').length>1||[...q.keys()].some(k=>k!=='view'))throw fail(400,'rewards_invalid');
  action=q.get('view')??'summary';params={};
  if(!['summary','admin'].includes(action))throw fail(400,'rewards_invalid');
 }
 if(adminActions.has(action)&&user.founder!==true)throw fail(403,'rewards_forbidden');
 return {action,params};
}
export async function businessRewards(pool,user,q,body){
 const {action,params}=rewardsAction(user,q,body);
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user.id]);
  const {rows:[row]}=await client.query('SELECT shop.business_rewards($1,$2::jsonb) AS result',[action,JSON.stringify(params)]);
  const result=row?.result;
  if(!result)throw fail(503,'rewards_unavailable');
  if(result.error)throw fail(({unauthorized:401,forbidden:403,invalid:400,unavailable:404,account_not_found:404,duplicate:409})[result.error]||503,'rewards_'+result.error);
  await client.query('COMMIT');return result;
 }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}
