import assert from 'node:assert/strict';

export async function assertSellerRevisions({root,req,sellerCatalog,buyer,other,publicPool,listing,leaf,photo,foreign,assetGet}){
 const write=(action,data,status=200,actor=buyer,crossOrigin=false)=>req(sellerCatalog,actor,{entity:'revision',action,data},crossOrigin,status);
 const start=await req(sellerCatalog,buyer,{entity:'product',action:'save',data:{...listing,title:'Public revision fixture',description:'Original text',categoryId:leaf,brandId:null}});
 const id=start.productId;
 const publicItem=async()=> (await req('/data.json')).products.find(p=>p.id===id);
 await write('qr',{id},404);
 await req(sellerCatalog,buyer,{entity:'product',action:'publish',data:{id}});
 const uri=(await write('qr',{id})).liveRevision.url;
 assert.equal(uri,'https://eshop-five-puce.vercel.app/#/detail?id='+id);
 await write('qr',{id},404,other);
 await write('read',{id},401,null);
 await write('read',{id},403,buyer,true);
 const initial=(await write('read',{id})).liveRevision;
 assert.equal(initial.current.description,'Original text');assert.equal(initial.draft,null);
 const now={id,revision:null,base:initial.current.base,description:'Draft text <plain>',images:[photo]};
 await write('save',{...now,images:[foreign]},400);
 assert.equal((await assetGet('/assets/img/'+photo)).status,404);
 const saved=(await write('save',now)).liveRevision;
 assert.ok(saved.draft.revision);
 assert.equal((await publicItem()).description,'Original text');
 assert.notEqual((await publicItem()).image,photo);
 assert.equal((await assetGet('/assets/img/'+photo)).status,404);
 await write('read',{id},404,other);
 await write('publish',{id,revision:saved.draft.revision},404,other);
 await write('save',now,409);
 await assert.rejects(publicPool.query('SELECT description FROM shop.seller_live_revisions'),{code:'42501'});
 // A concurrently edited active listing requires a new draft rather than replacing newer work.
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{description}',to_jsonb('Concurrent live change'::text)) WHERE id=$1",[id]);
 assert.equal((await write('read',{id})).liveRevision.stale,true);
 await write('publish',{id,revision:saved.draft.revision},409);
 await write('discard',{id,revision:saved.draft.revision});
 const newer=(await write('read',{id})).liveRevision;
 const fresh=(await write('save',{...now,base:newer.current.base,description:'Verified published text'})).liveRevision;
 // Inventory may change while this media-only revision is pending; it is never overwritten.
 await root.query('UPDATE shop.product_inventory SET on_hand=7 WHERE product_id=$1',[id]);
 assert.equal((await write('publish',{id,revision:fresh.draft.revision})).liveRevision.published,true);
 assert.equal((await publicItem()).description,'Verified published text');
 assert.equal((await publicItem()).image,photo);
 assert.equal((await publicItem()).stock,7);
 assert.equal((await assetGet('/assets/img/'+photo)).status,200);
 await write('publish',{id,revision:fresh.draft.revision},409);
 assert.equal((await write('read',{id})).liveRevision.draft,null);
 await req(sellerCatalog,buyer,{entity:'product',action:'archive',data:{id}});
 await write('qr',{id},404);
 console.log('PASS private listing revision, fresh/ownership checks, immutable live inventory, photo ACL and canonical QR URL');
}
