const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const errors={unauthorized:401,invalid:400,not_found:404,conflict:409,limit:429};

export function demoPaymentArgs(body){
 if(body===null)return ['list',null,null,null];
 if(!body||typeof body!=='object'||Array.isArray(body)||!uuid(body.id))throw fail(400,'demo_payment_invalid');
 const {action,id,amountMinor,outcome}=body, keys=Object.keys(body);
 if(action==='create'&&keys.length===4&&keys.every(k=>['action','id','amountMinor','outcome'].includes(k))
  &&Number.isInteger(amountMinor)&&amountMinor>=1&&amountMinor<=10000000&&['approve','decline'].includes(outcome))
  return [action,id,amountMinor,outcome];
 if(['pay','refund'].includes(action)&&keys.length===2&&keys.every(k=>['action','id'].includes(k)))
  return [action,id,null,null];
 throw fail(400,'demo_payment_invalid');
}

// HTTP boundary verifies the session and same-origin JSON POST, and never forwards card fields.
export async function demoPayment(pool,user,body=null){
 if(!uuid(user?.id))throw fail(401,'demo_payment_unauthorized');
 const args=demoPaymentArgs(body),client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user.id]);
  const result=(await client.query('SELECT shop.demo_payment_action($1,$2,$3,$4) AS value',args)).rows[0]?.value;
  if(!result||result.error){
   const code=result?.error;
   throw Object.hasOwn(errors,code)?fail(errors[code],'demo_payment_'+code):fail(503,'demo_payment_unavailable');
  }
  await client.query('COMMIT');
  return result;
 }catch(e){try{await client.query('ROLLBACK');}catch{}throw e;}finally{client.release();}
}
