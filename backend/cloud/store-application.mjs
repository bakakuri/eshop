import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const fields='id,name,description,status,created_at AS "createdAt",updated_at AS "updatedAt"';
const getSql='SELECT '+fields+' FROM shop.seller_stores WHERE owner_id=$1';
function parse(body){
 if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(k=>!['userId','name','description'].includes(k)))throw fail(400,'invalid_store_application');
 const name=typeof body.name==='string'?body.name.trim():'';
 const description=body.description===undefined?'':typeof body.description==='string'?body.description.trim():null;
 if([...name].length<2||[...name].length>100||/[\u0000-\u001f\u007f]/u.test(name)||description===null||[...description].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(description))throw fail(400,'invalid_store_application');
 return {name,description};
}
export async function storeApplication(pool,id,body=null){
 const input=body===null?null:parse(body);
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.store_applicant',$1,true),set_config('eshop.profile_actor',$1,true)",[id]);
  if(body===null){
   const {rows:[store]}=await c.query(getSql,[id]);
   if(store?.status==='rejected'){
    const {rows:[decision]}=await c.query('SELECT rejection_reason FROM shop.store_application_decisions WHERE store_id=$1',[store.id]);
    if(decision)store.rejectionReason=decision.rejection_reason;
   }
   await c.query('COMMIT');
   return {store:store||null};
  }
  const {name,description}=input;
  const actor=await c.query('SELECT id FROM shop.local_users WHERE id=$1 AND NOT blocked FOR NO KEY UPDATE',[id]);
  if(!actor.rowCount)throw fail(403,'forbidden');
  const {rows:[created]}=await c.query('INSERT INTO shop.seller_stores(id,owner_id,name,description) VALUES($1,$2,$3,$4) ON CONFLICT(owner_id) DO NOTHING RETURNING '+fields,[randomUUID(),id,name,description]);
  const store=created||(await c.query(getSql,[id])).rows[0];
  if(!store||(!created&&(store.name!==name||store.description!==description)))throw fail(409,'store_application_exists');
  if(store.status==='rejected'){
   const {rows:[decision]}=await c.query('SELECT rejection_reason FROM shop.store_application_decisions WHERE store_id=$1',[store.id]);
   if(decision)store.rejectionReason=decision.rejection_reason;
  }
  await c.query('COMMIT');
  return {store,created:!!created};
 }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
}
