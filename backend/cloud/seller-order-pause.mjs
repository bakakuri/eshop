const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function sellerOrderPause(pool,actor,body=null){
 if(!uuid.test(actor))throw fail(401,'unauthorized');
 if(body!==null&&(!body||Array.isArray(body)||typeof body!=='object'||
   Object.keys(body).some(k=>k!=='paused')||typeof body.paused!=='boolean'))throw fail(400,'invalid_pause_request');
 const {rows:[r]}=await pool.query('SELECT shop.seller_pause_change($1,$2) AS pause',[actor,body?.paused??null]);
 if(!r.pause)throw fail(403,'seller_not_approved');
 return r.pause;
}
export async function publicOrderAvailability(pool,query){
 const values=query.getAll('store');
 if(values.length!==1||!uuid.test(values[0]))throw fail(400,'invalid_store');
 const {rows:[r]}=await pool.query('SELECT shop.public_seller_accepts_orders($1) AS available',[values[0]]);
 if(r.available===null)throw fail(404,'store_not_found');
 return {acceptsOrders:r.available};
}
