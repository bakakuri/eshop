const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x].length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const fields={remind:[],remind_seller:[],request_address:['address'],accept_address:['id'],reject_address:['id'],
 add_parcel:['label','carrier','tracking'],advance_parcel:['id','state'],issue_code:[],verify_code:['code']};
export function shippingWindow(value){
 if(value==null)return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||
    !Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)throw fail(400,'purchase_window_invalid');
 return value;
}
export async function purchaseShippingLifecycle(pool,actor,thread,body=null){
 if(!uuid(actor))throw fail(401,'unauthorized');
 if(!uuid(thread))throw fail(400,'purchase_shipping_invalid');
 const action=body===null?'view':body?.action;
 if(body!==null&&(!body||!Object.hasOwn(fields,action)||Array.isArray(body)||
    Object.keys(body).some(k=>k!=='action'&&!fields[action].includes(k))||
    fields[action].some(k=>!Object.hasOwn(body,k))))throw fail(400,'purchase_shipping_invalid');
 let args={};
 if(body){const {action:_,...rest}=body;args=rest;}
 if('id' in args&&!uuid(args.id)||'address' in args&&!text(args.address,300)||
    'label' in args&&(!text(args.label,120)||!text(args.carrier,80)||!text(args.tracking,100))||
    'state' in args&&!['dispatched','in_transit','delivered'].includes(args.state)||
    'code' in args&&(typeof args.code!=='string'||!/^[0-9A-Fa-f]{10}$/.test(args.code)))throw fail(400,'purchase_shipping_invalid');
 if('code' in args)args.code=args.code.toUpperCase();
 const c=await pool.connect();let result;
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.purchase_chat_actor',$1,true)",[actor]);
  result=(await c.query('SELECT shop.purchase_shipping_lifecycle($1,$2,$3) AS data',[thread,action,args])).rows[0].data;
  // A failed code verification consumes one attempt, including HTTP 409 responses.
  await c.query('COMMIT');
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
 if(result.error)throw fail(({unauthorized:401,purchase_shipping_not_found:404,purchase_shipping_invalid:400,purchase_shipping_forbidden:403})[result.error]||409,result.error);
 return result;
}
