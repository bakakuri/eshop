const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slug=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const fields={create:['name'],rename:['id','name'],delete:['id'],add:['id','product'],remove:['id','product']};
export async function wishlistCollections(pool,user,body=null){
 if(!user?.id||!uuid.test(user.id))throw fail(401,'wishlist_unauthorized');
 const action=body===null?'list':body.action;
 if(body!==null&&(!Object.hasOwn(fields,action)||body.userId!==user.id||
  Object.keys(body).some(k=>!['action','userId',...fields[action]].includes(k))||
  fields[action].some(k=>typeof body[k]!=='string')||
  (fields[action].includes('name')&&(!body.name.trim()||[...body.name.trim()].length>60||/[\u0000-\u001f\u007f]/.test(body.name)))||
  (fields[action].includes('id')&&!uuid.test(body.id))||
  (fields[action].includes('product')&&!slug.test(body.product))
 ))throw fail(body.userId!==user.id?409:400,body.userId!==user.id?'account_changed':'wishlist_invalid');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[user.id]);
  const {rows:[row]}=await c.query('SELECT shop.wishlist_collections_apply($1,$2,$3,$4) AS result',
   [action,body?.id??null,body?.name?.trim()??null,body?.product??null]);
  if(row.result.error)throw fail({unauthorized:401,not_found:404,duplicate:409,limit:409}[row.result.error]||400,'wishlist_'+row.result.error);
  await c.query('COMMIT');return row.result;
 }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
}
export async function catalogPickup(pool,products){
 const stores=[...new Set(products.map(row=>row.sellerId).filter(x=>typeof x==='string'&&uuid.test(x)))];
 if(!stores.length)return products;
 const {rows:[row]}=await pool.query('SELECT shop.catalog_pickup_stores($1) AS stores',[stores]);
 const offered=new Set(row.stores);
 return products.map(p=>offered.has(p.sellerId)?{...p,pickupAvailable:true}:p);
}
