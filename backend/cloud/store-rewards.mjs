const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const content=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x.trim()].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const invalid=()=>fail(400,'store_rewards_invalid');
const forms={
 credit_grant:{storeId:uuid,requestId:uuid,amountMinor:x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000,reason:x=>content(x,180)},
 campaign_create:{storeId:uuid,title:x=>content(x,100),description:x=>content(x,400)},
 campaign_set_enabled:{storeId:uuid,campaignId:uuid,enabled:x=>typeof x==='boolean'}
};

export function storeRewardsAction(user,q,body){
 if(!uuid(user?.id))throw fail(401,'store_rewards_unauthorized');
 if(body!=null){
  if(q.size||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(forms,body.action))throw invalid();
  const action=body.action;
  let shape=forms[action];
  if(action==='credit_grant'){
   if(Object.hasOwn(body,'buyerEmail')===Object.hasOwn(body,'buyerId'))throw invalid();
   shape={...shape,...(Object.hasOwn(body,'buyerEmail')?{buyerEmail:email}:{buyerId:uuid})};
  }
  const keys=Object.keys(shape);
  if(keys.length+1!==Object.keys(body).length||!keys.every(k=>Object.hasOwn(body,k)&&shape[k](body[k])))throw invalid();
  const params=Object.fromEntries(keys.map(k=>[k,typeof body[k]==='string'?body[k].trim():body[k]]));
  if(params.buyerEmail)params.buyerEmail=params.buyerEmail.toLowerCase();
  return {action,params};
 }
 const action=q.get('view')??'summary';
 const storeId=q.get('storeId');
 if(!['summary','manage'].includes(action)||q.getAll('view').length>1||q.getAll('storeId').length>1||
   [...q.keys()].some(k=>k!=='view'&&k!=='storeId')||(storeId!==null&&(action!=='manage'||!uuid(storeId))))throw invalid();
 return {action,params:storeId?{storeId}:{}};
}

export async function storeRewards(pool,user,q,body){
 const {action,params}=storeRewardsAction(user,q,body);
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user.id]);
  const {rows:[row]}=await client.query('SELECT shop.store_rewards($1,$2::jsonb) AS result',[action,JSON.stringify(params)]);
  const result=row?.result;
  if(!result)throw fail(503,'store_rewards_unavailable');
  if(result.error)throw fail(({unauthorized:401,forbidden:403,invalid:400,unavailable:404,account_not_found:404,duplicate:409})[result.error]||503,'store_rewards_'+result.error);
  await client.query('COMMIT');
  return result;
 }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
}
