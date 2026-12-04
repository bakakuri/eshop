import assert from 'node:assert/strict';
import {measurements} from '../cloud/product-guides.mjs';

export async function assertProductGuides({root,req,owners,publicPool,founder,buyer,catalog,store}) {
 const admin='/api/v1/admin/product-guides', shopper='/api/v1/storefront/product-guides';
 const ids=['guides-test-primary','guides-test-case','guides-test-other'];
 const get=id=>req(shopper+'?productId='+id);
 const post=(type,data,who=founder,cross=false,status=200)=>req(admin,who,{type,userId:who.user.id,...data},cross,status);
 const brand=(await root.query("INSERT INTO shop.brands(name) VALUES('Guides fixture') RETURNING id::text")).rows[0].id;
 const rootId='guides-cat',leaf='guides-cat-child';
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,NULL,$1,'Guides fixture root','',0,true),($2,$1,$1,'Guides fixture leaf','',0,true)",[rootId,leaf]);
 for(let i=0;i<ids.length;i++){
  const id=ids[i],seller=i===2?null:store;
  await root.query('BEGIN');
  try {
   await root.query('INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2::jsonb)',[id,JSON.stringify({id,title:'Fixture '+id,brand:'Guides fixture',category:rootId,status:'active',price:100+i,currency:'GEL',stock:10})]);
   await root.query('INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo,seller_id) VALUES($1,$2,$3,$4,$1,false,$5)',[id,rootId,leaf,brand,seller]);
   await root.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,10) ON CONFLICT(product_id) DO NOTHING',[id]);
   await root.query('COMMIT');
  }catch(e){await root.query('ROLLBACK');throw e;}
 }
 const first=await get(ids[0]);assert.deepEqual(first.history.map(x=>[x.kind,x.price,x.currency]),[['baseline',100,'GEL']]);
 assert.equal(first.components.length,0);assert.equal(first.sizeGuide,null);
 const path=admin+'?type=options&userId='+founder.user.id;
 await req(admin,null,undefined,false,401);
 await req(admin+'?userId='+catalog.user.id,catalog,undefined,false,403);
 await req(admin+'?userId='+buyer.user.id,buyer,undefined,false,403);
 assert.ok((await req(path,founder)).categories.some(x=>x.id===leaf));
 assert.ok((await req(path,founder)).brands.some(x=>x.id===brand));
 const bundle={productId:ids[0],componentIds:[ids[1]]};
 await post('bundle',bundle,founder,true,403);
 await post('bundle',{...bundle,componentIds:[ids[2]]},founder,false,409);
 await post('bundle',{...bundle,componentIds:[ids[1],ids[1]]},founder,false,400);
 await post('bundle',bundle);
 const item=(await get(ids[0])).components[0];assert.equal(item.id,ids[1]);assert.equal(item.inStock,true);
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{price}','90') WHERE id=$1",[ids[0]]);
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{stock}','9') WHERE id=$1",[ids[0]]);
 assert.deepEqual((await get(ids[0])).history.map(x=>[x.kind,x.price]),[['price_change',90],['baseline',100]]);
 await root.query("INSERT INTO shop.catalog_price_observations(product_id,observed_at,price,currency,kind) VALUES($1,now()-interval '31 days',77,'GEL','baseline')",[ids[0]]);
 assert.ok(!(await get(ids[0])).history.some(x=>x.price===77));
 const size={categoryId:rootId,brandId:brand,rows:[{size:'  40 ',foot:25.5},{size:'41',foot:26}]};
 await post('size',{...size,rows:[{size:'40'}]},founder,false,400);
 await post('size',size);
 assert.deepEqual((await get(ids[0])).sizeGuide.rows,measurements(size.rows));
 await post('size',{...size,categoryId:leaf,rows:[{size:'M',chest:91}]});
 assert.deepEqual((await get(ids[0])).sizeGuide.rows,[{size:'M',chest:91}]);
 await post('size',{categoryId:leaf,brandId:brand,remove:true});
 assert.deepEqual((await get(ids[0])).sizeGuide.rows,measurements(size.rows));
 assert.equal((await owners.query('SELECT * FROM shop.catalog_brand_size_guides')).rowCount,0);
 await assert.rejects(publicPool.query('SELECT * FROM shop.catalog_price_observations'),{code:'42501'});
 await root.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{currency}','\"EUR\"') WHERE id=$1",[ids[1]]);
 assert.deepEqual((await get(ids[0])).components,[]);
 await root.query('UPDATE shop.categories SET enabled=false WHERE id=$1',[rootId]);
 await req(shopper+'?productId='+ids[0],null,undefined,false,404);
 await req(shopper+'?productId='+ids[0]+'&productId='+ids[2],null,undefined,false,400);
 console.log('PASS product guides: actual 30-day price history, same-store/currency compatibility, founder size sections, and public visibility.');
}
