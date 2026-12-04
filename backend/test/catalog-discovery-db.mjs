import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function applyCatalogDiscoveryMigrations(root){
 for(const name of ['073_catalog_discovery','074_wishlist_collections'])await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
}
export async function assertWishlistCollections({req,root,publicPool,buyer,other,product,category}){
 const path='/api/v1/account/wishlist-collections',userId=buyer.user.id;
 const acct=body=>({userId,...body});
 await req(path,null,undefined,false,401);
 await req(path+'?userId='+other.user.id,buyer,undefined,false,409);
 await req(path,buyer,acct({action:'create',name:'Private'}),true,403);
 await req(path,buyer,{action:'create',name:'Private',userId:other.user.id},false,409);
 const {collections:[row]}=await req(path,buyer,acct({action:'create',name:'Private'}));
 assert.equal(row.name,'Private');assert.deepEqual(row.productIds,[]);
 await req(path,buyer,acct({action:'create',name:'private'}),false,409);
 const id=row.id;
 await req(path,other,acct({userId:other.user.id,action:'rename',name:'takeover',id}),false,404);
 await req(path,other,acct({userId:other.user.id,action:'add',product,id}),false,404);
 assert.deepEqual((await req(path,other)).collections,[]);
 assert.deepEqual((await req(path,buyer,acct({action:'add',id,product}))).collections[0].productIds,[product]);
 assert.deepEqual((await req(path,buyer,acct({action:'add',id,product}))).collections[0].productIds,[product]);
 await root.query('UPDATE shop.categories SET enabled=false WHERE id=$1',[category]);
 try{assert.deepEqual((await req(path,buyer)).collections[0].productIds,[]);await req(path,buyer,acct({action:'add',id,product}),false,404);}
 finally{await root.query('UPDATE shop.categories SET enabled=true WHERE id=$1',[category]);}
 assert.equal((await req(path,buyer,acct({action:'rename',id,name:'Renamed'}))).collections[0].name,'Renamed');
 assert.deepEqual((await req(path,buyer,acct({action:'remove',id,product}))).collections[0].productIds,[]);
 assert.deepEqual((await req(path,buyer,acct({action:'delete',id}))).collections,[]);
 await assert.rejects(publicPool.query('SELECT * FROM shop.wishlist_collections'),{code:'42501'});
}
export async function assertCatalogPickup({req,root,publicPool,product,store}){
 const current=async()=>Boolean((await req('/data.json?catalogPage=1')).products.find(p=>p.id===product)?.pickupAvailable);
 assert.equal(await current(),false);
 const {rows:[slot]}=await root.query(`INSERT INTO shop.purchase_pickup_slots(store_id,location,spot_address,starts_at,ends_at)
 VALUES($1,'Pickup Test','Hidden address fixture',statement_timestamp()+interval '24 hours',statement_timestamp()+interval '25 hours') RETURNING id`,[store]);
 try{
  assert.equal(await current(),true);
  assert.equal(JSON.stringify(await req('/data.json?catalogPage=1')).includes('Hidden address fixture'),false);
  await root.query('INSERT INTO shop.seller_order_pauses(store_id) VALUES($1)',[store]);
  try{assert.equal(await current(),false);}
  finally{await root.query('DELETE FROM shop.seller_order_pauses WHERE store_id=$1',[store]);}
  assert.equal(await current(),true);

  await root.query('UPDATE shop.purchase_pickup_slots SET enabled=false WHERE id=$1',[slot.id]);assert.equal(await current(),false);
  await assert.rejects(publicPool.query('SELECT * FROM shop.purchase_pickup_slots'),{code:'42501'});
 }finally{await root.query('DELETE FROM shop.purchase_pickup_slots WHERE id=$1',[slot.id]);}
}
