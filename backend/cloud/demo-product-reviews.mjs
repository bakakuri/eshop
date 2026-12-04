import {createHash} from 'node:crypto';
import {actorTxn} from './purchase-chats.mjs';

const fail=(status,error)=>Object.assign(Error(error),{status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const slug=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(value);
export async function demoProductReviews(pool,user,query,body=null){
 if(!uuid(user?.id))throw fail(401,'demo_review_unauthorized');
 const writing=body!==null;
 const product=writing?body?.productId:query.get('productId');
 if(!slug(product))throw fail(400,'demo_review_invalid');
 if(writing&&([...query.keys()].length||!body||typeof body!=='object'||Array.isArray(body)||
   Object.keys(body).length!==4||!Object.keys(body).every(x=>['action','productId','rating','comment'].includes(x))||
   body.action!=='save'||!Number.isInteger(body.rating)||body.rating<1||body.rating>5||typeof body.comment!=='string'||
   [...body.comment].length>1000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(body.comment)))throw fail(400,'demo_review_invalid');
 const bucket=createHash('sha256').update('eshop-demo-review-v1:'+user.id+':'+Number(writing)).digest('hex');
 if(!(await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
   VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
   ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
   WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`,[bucket,writing?12:60])).rowCount)throw fail(429,'try_again_later');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('lock_timeout','3000',true)",[user.id]);
  const r=(await c.query('SELECT shop.demo_product_reviews($1,$2,$3::jsonb) AS result',
   [writing?'save':'get',product,writing?JSON.stringify({rating:body.rating,comment:body.comment.trim()}):'{}'])).rows[0]?.result;
  if(r?.error)throw fail(({unauthorized:401,invalid:400,not_eligible:403,not_found:404})[r.error]||409,'demo_review_'+r.error);
  if(!r||r.mode!=='demo')throw fail(503,'demo_review_unavailable');
  return r;
 });
}
