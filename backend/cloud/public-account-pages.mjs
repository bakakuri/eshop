import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fields=['recipient','street','city','postal_code','country'];
function address(d){
 if(!d||fields.some((key,i)=>typeof d[key]!=='string'||!d[key].trim()||d[key].trim().length>[100,200,100,20,2][i]||d[key].includes('\0')))throw fail(400,'invalid_address');
 const values=fields.map(k=>d[k].trim());
 values[4]=values[4].toUpperCase();
 if(!/^[A-Z]{2}$/.test(values[4]))throw fail(400,'invalid_address');
 return values;
}
export async function accountPage(pool,actor,page,body){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.account_pages_actor',$1,true)",[actor]);
  let result;
  if(page==='addresses'){
   if(body){
    if(body.id&&!uuid.test(body.id))throw fail(400,'invalid_id');
    if(body.action==='save'&&body.id){
     const x=await c.query('UPDATE shop.delivery_addresses SET recipient=$3,street=$4,city=$5,postal_code=$6,country=$7 WHERE user_id=$1 AND id=$2 AND active',[actor,body.id,...address(body)]);
     if(!x.rowCount)throw fail(404,'address_not_found');
    }else if(body.action==='save'){
     await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,4178))',[actor]);
     if((await c.query('SELECT count(*)::int AS n FROM shop.delivery_addresses WHERE user_id=$1 AND active',[actor])).rows[0].n>=30)throw fail(409,'address_limit');
     await c.query('INSERT INTO shop.delivery_addresses(id,user_id,recipient,street,city,postal_code,country) VALUES($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),actor,...address(body)]);
    }else if(body.action==='archive'&&body.id){
     if(!(await c.query('UPDATE shop.delivery_addresses SET active=false WHERE user_id=$1 AND id=$2 AND active',[actor,body.id])).rowCount)throw fail(404,'address_not_found');
    }else throw fail(400,'invalid_action');
   }
   result={addresses:(await c.query('SELECT id,recipient,street,city,postal_code,country FROM shop.delivery_addresses WHERE user_id=$1 AND active ORDER BY city,street,id LIMIT 30',[actor])).rows};
  }else if(page==='notifications'){
   if(body){
    if(body.action==='read-all')await c.query('UPDATE shop.communication_notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL AND archived_at IS NULL',[actor]);
    else if(['read','archive','restore'].includes(body.action)&&typeof body.id==='string'&&/^[1-9][0-9]{0,18}$/.test(body.id)&&BigInt(body.id)<=9223372036854775807n){
     const set={read:'read_at=coalesce(read_at,now())',archive:'archived_at=coalesce(archived_at,now())',restore:'archived_at=NULL'}[body.action];
     if(!(await c.query('UPDATE shop.communication_notifications SET '+set+' WHERE user_id=$1 AND id=$2',[actor,body.id])).rowCount)throw fail(404,'notification_not_found');
    }else throw fail(400,'invalid_action');
   }
   result={notices:(await c.query('SELECT id::text,kind,created_at,read_at,archived_at FROM shop.communication_notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 200',[actor])).rows};
  }else throw fail(404,'not_found');
  await c.query('COMMIT');return result;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
