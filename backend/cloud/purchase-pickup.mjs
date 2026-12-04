const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const validText=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
export async function purchasePickup(pool,actor,thread,body=null){
 if(!uuid(actor))throw fail(401,'unauthorized');
 if(thread!==null&&!uuid(thread))throw fail(400,'invalid_pickup_slot');
 const action=body===null?(thread?'view':'manage'):body?.action;
 if(body!==null && (!body || typeof body!=='object'||Array.isArray(body)||
   Object.keys(body).some(k=>!['action','slot','location','address','startsAt','endsAt'].includes(k))))throw fail(400,'invalid_pickup_slot');
 if(!(thread?['view','request','confirm','reject','withdraw']:['manage','publish','remove']).includes(action)
    ||(body!==null&&['view','manage'].includes(action)))throw fail(400,'invalid_pickup_slot');
 let data={},slot=null;
 if(action==='publish'){
  if(!validText(body.location,160)||!validText(body.address,220)||!iso(body.startsAt)||!iso(body.endsAt))throw fail(400,'invalid_pickup_slot');
  data={location:body.location.trim(),address:body.address.trim(),startsAt:body.startsAt,endsAt:body.endsAt};
 }else if(!['view','manage'].includes(action)){
  if(!uuid(body.slot))throw fail(400,'invalid_pickup_slot');
  slot=body.slot;
 }
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.purchase_chat_actor',$1,true)",[actor]);
  const {rows:[result]}=await c.query('SELECT shop.purchase_pickup($1,$2,$3,$4) AS data',[action,thread,slot,data]);
  if(result.data.error){
   const code=result.data.error;
   throw fail({unauthorized:401,forbidden:403,pickup_not_found:404,invalid_pickup_slot:400}[code]||409,code);
  }
  await c.query('COMMIT');return result.data;
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
