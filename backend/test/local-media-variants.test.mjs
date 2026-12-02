import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {PNG} from 'pngjs';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('PNG validation, deduplication, gallery, variant orders and atomic import',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];
  const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 try{
  const a=await account('media-v407@example.test','catalog_manager'),b=await account('variant-v407@example.test');
  const route='/api/v1/admin',change=(u,entity,action,data)=>req(route,{userId:u.id,entity,action,data},u.cookie);
  const png=new PNG({width:2,height:2});png.data.fill(0);png.data[0]=255;png.data[3]=128;
  const raw=PNG.sync.write(png),upload={filename:'sample.png',base64:raw.toString('base64')};
  assert.equal((await change(b,'media','upload',upload)).status,403);
  assert.equal((await change(a,'media','upload',{...upload,base64:Buffer.from('not PNG').toString('base64')})).status,400);
  const r=await change(a,'media','upload',upload);assert.equal(r.status,200);const d=await r.json(),m=d.media.find(x=>x.filename==='sample.png');
  assert.ok(m);assert.equal((await change(a,'media','upload',upload)).status,200);
  assert.equal((await pool.query('SELECT count(*) FROM shop.local_media WHERE hash=$1',[m.hash])).rows[0].count,'1');
  const served=await req('/assets/img/'+m.path);assert.equal(served.status,200);assert.equal(served.headers.get('content-type'),'image/png');assert.equal(PNG.sync.read(Buffer.from(await served.arrayBuffer())).data[3],128);
  const p={id:'qa-v407-variant',title:'Variant QA',sku:'V407',price:10,oldPrice:15,stock:5,categoryId:'electronics',brandId:d.brands[0].id,image:m.path,images:[m.path,'brand-bags.png'],status:'active',optionGroups:[{id:'color',label:'Color',values:['red','blue']},{id:'size',label:'Size',values:['M','L']}],variants:[{options:{color:'red',size:'M'},price:12.34,stock:2,images:[m.path]}]};
  const saved=await change(a,'product','save',p);assert.equal(saved.status,200,await saved.text());
  assert.equal((await change(a,'media','archive',{hash:m.hash,archived:true})).status,409);
  assert.equal((await change(a,'product','save',{...p,variants:[p.variants[0],p.variants[0]]})).status,400);
  const key=p.id+'~variant~'+encodeURIComponent(JSON.stringify([['color','red'],['size','M']]));
  const cart='/api/v1/account/commerce',order='/api/v1/account/orders';
  assert.equal((await req(cart,{userId:b.id,action:'add',key,quantity:3},b.cookie)).status,409);
  assert.equal((await req(cart,{userId:b.id,action:'add',key,quantity:2},b.cookie)).status,200);
  const o=await req(order,{userId:b.id,requestId:randomUUID(),lines:[{key,quantity:2}],shipping:'courier',expectedTotal:2468},b.cookie);assert.equal(o.status,200,await o.text().then(x=>x));
  const orderId=(await pool.query('SELECT id FROM shop.local_orders WHERE user_id=$1',[b.id])).rows[0].id;
  const heldEdit=await change(a,'product','save',{...p,variants:[{...p.variants[0],stock:1}]});assert.equal(heldEdit.status,409,await heldEdit.text());
  const publicData=await (await req('/data.json')).json();assert.equal(publicData.products.find(x=>x.id===p.id).variants[0].stock,0);
  assert.equal((await req(order+'/cancel',{userId:b.id,orderId},b.cookie)).status,200);
  const updated=await change(a,'product','save',{...p,title:'Variant QA updated',price:11});assert.equal(updated.status,200,await updated.text());
  const stored=(await pool.query('SELECT payload FROM shop.catalog_products WHERE id=$1',[p.id])).rows[0].payload;assert.equal(stored.currency,'GBP');assert.equal(stored.id,p.id);assert.equal(stored.variants.length,1);
  const bad={...p,id:'zz-qa-invalid',price:-1};
  const good={...p,id:'aa-qa-rollback'};
  assert.equal((await change(a,'import','save',{products:[good,bad]})).status,400);
  assert.equal((await pool.query('SELECT count(*) FROM shop.catalog_products WHERE id=$1',[good.id])).rows[0].count,'0');
  assert.equal((await change(a,'import','save',{products:[good]})).status,200);
  assert.equal((await pool.query('SELECT count(*) FROM shop.catalog_products WHERE id=$1',[good.id])).rows[0].count,'1');
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
