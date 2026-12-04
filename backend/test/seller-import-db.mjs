import assert from 'node:assert/strict';

/** Called by the disposable public-release suite with actual seller sessions and runtime DB roles. */
export async function assertSellerImport({req,root,sellerCatalog,buyer,other,firstStore,secondStore,leaf,ownImage,otherImage}){
 const row=(line,changes={})=>({line,reference:'inventory-'+line,title:'Seller import '+line,category_id:leaf,brand_id:'',price_gel:'18.99',stock:'4',description:'Warehouse fixture',photos:ownImage.filename,...changes});
 const rows=[row(2),row(3,{price_gel:'',stock:''}),row(4,{photos:otherImage.path}),row(5,{photos:''})];
 const batch=(action,lines=rows,storeId=firstStore.id)=>({entity:'seller-import',action,data:{storeId,rows:lines}});
 const endpoint=sellerCatalog+'?userId='+buyer.user.id;
 await req(endpoint,null,batch('preview'),false,401);
 await req(endpoint,buyer,batch('preview'),true,403);
 await req(sellerCatalog+'?userId='+other.user.id,other,batch('preview'),false,409);
 await req(endpoint,buyer,batch('create',[row(2,{status:'active'})]),false,400);
 const pre=await req(endpoint,buyer,batch('preview'));
 assert.deepEqual(pre.rows.map(x=>[x.status,x.issues,x.warnings]),[
  ['ready',[],[]],['invalid',['price_missing','stock_missing'],[]],['invalid',['photo_unavailable'],[]],['ready',[],['photo_missing']]
 ]);
 assert.equal((await root.query("SELECT 1 FROM shop.catalog_products WHERE title LIKE 'Seller import %'")).rowCount,0);
 const saved=await req(endpoint,buyer,batch('create'));
 const [withPhoto,withoutPhoto]=saved.rows.filter(r=>r.status==='created').map(x=>x.productId);
 assert.equal(saved.rows.filter(x=>x.status==='invalid').length,2);
 assert.ok(withPhoto&&withoutPhoto);
 const mine=(await req(endpoint,buyer)).products;
 assert.deepEqual(mine.find(x=>x.id===withPhoto).images,[ownImage.path]);
 assert.equal(mine.find(x=>x.id===withPhoto).currency,'GEL');
 assert.equal(mine.find(x=>x.id===withPhoto).stock,4);
 assert.deepEqual(mine.find(x=>x.id===withoutPhoto).images,[]);
 assert.equal(mine.find(x=>x.id===withoutPhoto).status,'draft');
 assert.ok(!(await req('/data.json')).products.some(p=>[withPhoto,withoutPhoto].includes(p.id)));
 assert.ok(!(await req('/api/v1/marketplace/stores/'+firstStore.id)).products.some(p=>[withPhoto,withoutPhoto].includes(p.id)));
 assert.ok(!(await req(sellerCatalog,other)).products.some(p=>[withPhoto,withoutPhoto].includes(p.id)));
 await req(sellerCatalog,other,{entity:'product',action:'publish',data:{id:withPhoto}},false,404);
 await req(endpoint,buyer,{entity:'product',action:'publish',data:{id:withoutPhoto}},false,400);
 const repeated=await req(endpoint,buyer,batch('create',[row(2,{line:30,title:'Do not overwrite'})]));
 assert.deepEqual(repeated.rows,[{line:30,status:'existing',issues:[],warnings:[],productId:withPhoto}]);
 assert.equal((await req(endpoint,buyer)).products.find(x=>x.id===withPhoto).title,'Seller import 2');
 const otherRow=row(2,{photos:otherImage.path});
 const independent=await req(sellerCatalog+'?userId='+other.user.id,other,batch('create',[otherRow],secondStore.id));
 assert.notEqual(independent.rows[0].productId,withPhoto);
 // Reruns only read; all new product work was recorded once per exact created listing.
 const ids=[withPhoto,withoutPhoto,independent.rows[0].productId];
 assert.equal((await root.query("SELECT 1 FROM shop.admin_audit WHERE action='seller.product.save' AND target=ANY($1::text[])",[ids])).rowCount,3);
 // Scope cleanup to the three deliberately created records on the disposable database.
 await root.query('DELETE FROM shop.catalog_products WHERE id=ANY($1::text[])',[ids]);
 await root.query("DELETE FROM shop.admin_audit WHERE action='seller.product.save' AND target=ANY($1::text[])",[ids]);
}
