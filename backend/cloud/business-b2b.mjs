const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const text=(min,max)=>x=>typeof x==='string'&&[...x.trim()].length>=min&&[...x.trim()].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const choice=(...values)=>x=>values.includes(x);
const num=(min,max)=>x=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const shapes={
 company_create:{name:text(2,120)},
 company_review:{id:uuid,status:choice('approved','rejected','suspended')},
 budget_set:{minor:num(0,1000000000)},
 invite_create:{role:choice('buyer','approver','viewer')},
 invite_revoke:{id:uuid},
 invite_accept:{id:uuid},
 member_update:{id:uuid,role:choice('buyer','approver','viewer','revoked')},
 rfq_create:{product:x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x),quantity:num(1,100000),note:text(0,500)},
 rfq_quote:{id:uuid,minor:num(1,100000000)},
 rfq_decline:{id:uuid},
 request_create:{id:uuid},
 request_review:{id:uuid,status:choice('approved','rejected')},
 request_cancel:{id:uuid}
};
export function normalizeBusinessB2B(body){
 if(body===null)return ['view',{}];
 if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(shapes,body.action))throw fail(400,'business_b2b_invalid');
 const shape=shapes[body.action],keys=Object.keys(shape);
 if(Object.keys(body).length!==keys.length+1||!keys.every(k=>Object.hasOwn(body,k)&&shape[k](body[k])))throw fail(400,'business_b2b_invalid');
 return [body.action,Object.fromEntries(keys.map(k=>[k,typeof body[k]==='string'?body[k].trim():body[k]]))];
}
export async function businessB2B(pool,user,body=null){
 if(!uuid(user?.id))throw fail(401,'business_b2b_login');
 const [action,values]=normalizeBusinessB2B(body);
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user.id]);
  const {rows:[row]}=await c.query('SELECT shop.business_b2b($1,$2::jsonb) AS result',[action,JSON.stringify(values)]);
  await c.query('COMMIT');
  if(row?.result?.error){
   const code=row.result.error;
   throw fail(({forbidden:403,unavailable:404,conflict:409,budget:409,limit:429,invalid:400})[code]||503,'business_b2b_'+code);
  }
  if(!row?.result)throw fail(503,'business_b2b_unavailable');
  return row.result;
 }catch(e){try{await c.query('ROLLBACK');}catch{}if(e.code==='42883')throw fail(503,'business_b2b_unavailable');throw e;}finally{c.release();}
}
