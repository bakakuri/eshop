import assert from 'node:assert/strict';
import { PNG } from 'pngjs';

// Shared by the hosted-role release test. All writes target disposable records.
export async function assertAdminCatalogActions(req, founder, staff, customer) {
 const path='/api/v1/admin', actor=founder.user.id;
 const get=()=>req(path+'?userId='+actor, founder);
 const change=(entity,action,data,status=200,who=founder)=>req(path,who,{userId:who.user.id,entity,action,data},false,status);
 const cat='audit-catalog-root', product='audit-catalog-item';
 let d=await change('category','save',{id:cat,title:'Audit collection',enabled:true});
 assert.equal(d.categories.find(x=>x.id===cat).title,'Audit collection');
 d=await change('brand','save',{name:'Audit label',enabled:true,categoryIds:[cat]});
 const brand=d.brands.find(x=>x.name==='Audit label').id;
 const png=new PNG({width:3,height:2});
 png.data.fill(185);png.data[3]=0;png.data[7]=255;
 d=await change('media','upload',{filename:'Audit fixture alpha.png',base64:PNG.sync.write(png).toString('base64')});
 const img=d.media.find(x=>x.filename==='Audit fixture alpha.png');
 assert.ok(img.hash);
 const item={id:product,title:'Audit product',sku:'qa-admin-sku',price:15,oldPrice:15,stock:5,categoryId:cat,brandId:brand,images:[img.path],status:'active'};
 await change('product','save',item,403,customer);
 d=await change('product','save',item);
 assert.equal(d.products.find(x=>x.id===product).title,'Audit product');
 await change('category','save',{id:cat,title:'Audit collection edited',enabled:true});
 await change('brand','save',{id:brand,name:'Audit label edited',enabled:true});
 d=await change('product','save',{...item,title:'Audit product edited',price:13,stock:8});
 const saved=d.products.find(x=>x.id===product);
 assert.deepEqual([saved.title,saved.categoryLabel,saved.brand,saved.stock,saved.price],['Audit product edited','Audit collection edited','Audit label edited',8,13]);
 await change('category','save',{id:cat,title:'Audit collection edited',enabled:false},409);
 await change('brand','save',{id:brand,name:'Audit label edited',enabled:false},409);
 await change('media','archive',{hash:img.hash,archived:true},409);
 d=await change('product','archive',{id:product});
 assert.equal(d.products.find(x=>x.id===product).status,'archived');
 assert.ok(!(await req('/data.json')).products.some(x=>x.id===product));
 await change('category','save',{id:cat,title:'Audit collection edited',enabled:false});
 await change('brand','save',{id:brand,name:'Audit label edited',enabled:false});
 await change('media','archive',{hash:img.hash,archived:true},409);
 png.data[11]=0;
 const name='Audit unused alpha.png';
 d=await change('media','upload',{filename:name,base64:PNG.sync.write(png).toString('base64')});
 const unused=d.media.find(x=>x.filename===name).hash;
 d=await change('media','archive',{hash:unused,archived:true});
 assert.equal(d.media.find(x=>x.hash===unused).archived,true);
 await change('media','archive',{hash:unused,archived:false});
 d=await get();
 assert.equal(d.media.find(x=>x.hash===unused).archived,false);
 assert.equal(d.categories.find(x=>x.id===cat).enabled,false);
 assert.equal(d.brands.find(x=>x.id===brand).enabled,false);
 const audit=d.audit.map(x=>x.action);
 for(const action of ['category.save','brand.save','media.upload','media.archive','product.save','product.archive']) assert.ok(audit.includes(action),action+' is recorded');
 await change('user','block',{id:customer.user.id,blocked:true},403,staff);
 // A separate audit fixture must not revoke the caller's session.
 await change('user','block',{id:actor,blocked:true},409);
}
