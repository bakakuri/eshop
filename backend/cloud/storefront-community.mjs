import {signedInWriteGuard} from './public-auth-guard.mjs';
const slug=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=(status,message)=>Object.assign(Error(message),{status});
const states={unauthorized:401,forbidden:403,unavailable:404,invalid:400,follow_limit:409,question_limit:429,question_duplicate:409};
const actionFields={
 ask:['product','text'],reply:['product','id','text'],report:['product','id'],follow:['store'],unfollow:['store'],
 publish_question:['id'],hide_question:['id'],publish_answer:['id'],hide_answer:['id'],dismiss_reports:['id']
};
export async function storefrontCommunity(pool,user,q,body=null){
 let action,p=null,store=null,id=null,value=null;
 if(body===null){
  action=q.get('view');
  if(action==='questions'){p=q.get('product');if(!p||!slug.test(p))throw fail(400,'community_invalid');}
  else if(action==='store'){store=q.get('store');if(!store||!uuid.test(store))throw fail(400,'community_invalid');}
  else if(!['feed','moderation'].includes(action))throw fail(400,'community_invalid');
 }else{
  action=body.action;
  if(!Object.hasOwn(actionFields,action)||Object.keys(body).some(k=>k!=='action'&&!actionFields[action].includes(k))||
   actionFields[action].some(k=>typeof body[k]!=='string'))throw fail(400,'community_invalid');
  p=body.product??null;store=body.store??null;id=body.id??null;value=body.text?.trim()??null;
  if(p&&!slug.test(p)||store&&!uuid.test(store)||id&&!uuid.test(id)||actionFields[action].some(k=>!body[k].trim()))
   throw fail(400,'community_invalid');
  // Keep purchase/support content in their private channels, never in the public question queue.
  if(value!==null&&(value.length>800||/[\u0000-\u001f\u007f<>]/.test(value)||/@|https?:|www\.|(?:\d[ \-().]*){7,}/i.test(value)))throw fail(400,'community_public_text_only');
 }
 if((body||action==='feed'||action==='moderation')&&!user?.id)throw fail(401,'community_unauthorized');
 if(action==='ask')await signedInWriteGuard(pool,'question',user.id);
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user?.id||'']);
  const {rows:[row]}=await c.query('SELECT shop.storefront_community($1,$2,$3,$4,$5) AS result',[action,p,store,id,value]);
  if(row?.result?.error)throw fail(states[row.result.error]||400,'community_'+row.result.error);
  let result=row.result;
  if(action==='store'){
   const {rows:[metrics]}=await c.query('SELECT shop.storefront_store_metrics($1) AS stats',[store]);
   result={...result,stats:metrics?.stats??null};
  }
  await c.query('COMMIT');
  return result;
 }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
}
