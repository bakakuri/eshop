import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PNG} from 'pngjs';
import {seoCatalog} from '../cloud/seo-pages.mjs';
import {safeFailureEvent} from '../cloud/safe-failure-events.mjs';
import {signedInWriteGuard} from '../cloud/public-auth-guard.mjs';

export async function assertFounderCatalogSafety({root,req,founder,buyer,publicPool}){
 const endpoint='/api/v1/admin/catalog-ops?userId='+founder.user.id+'&view=';
 const view=name=>endpoint+name;
 await req(view('diagnostics'),null,undefined,false,403);
 await req(view('diagnostics'),buyer,undefined,false,403);
 await assert.rejects(publicPool.query('SELECT * FROM shop.safe_failure_events'),{code:'42501'});
 const trace=await safeFailureEvent(publicPool,'upload',Object.assign(Error('stale private fixture'),{status:409}));
 assert.match(trace,/^[A-F0-9]{12}$/);
 assert.deepEqual(Object.keys((await req(view('diagnostics')+'&term='+trace,founder)).event).sort(),['area','classification','day']);
 const {trends}=await req(view('diagnostics'),founder);
 assert.ok(trends.some(x=>x.area==='upload'&&x.classification==='stale'&&x.count>=1));
 const actor=randomUUID();
 for(let i=0;i<8;i++)await signedInWriteGuard(publicPool,'question',actor);
 await assert.rejects(signedInWriteGuard(publicPool,'question',actor),{status:429});
 await signedInWriteGuard(publicPool,'question',randomUUID());
 const savedQuota=process.env.ESHOP_DB_QUOTA_BYTES;
 process.env.ESHOP_DB_QUOTA_BYTES='1';
 try{
  const {rows}=await req(view('storage'),founder);
  assert.ok(rows.some(x=>x.provider==='db-total'&&x.bytes>1&&x.remaining===0&&x.warning));
  assert.ok(rows.some(x=>x.provider==='database'&&x.limit===null));
 }finally{if(savedQuota===undefined)delete process.env.ESHOP_DB_QUOTA_BYTES;else process.env.ESHOP_DB_QUOTA_BYTES=savedQuota;}
 const pixel=new PNG({width:4,height:3}), uploads=[];
 for(const n of [42,51]){
  pixel.data.fill(n);
  const x=await req('/api/v1/admin',founder,{userId:founder.user.id,entity:'media',action:'upload',data:{filename:'safety'+n+'.png',base64:PNG.sync.write(pixel).toString('base64')}});
  uploads.push(x.media.find(x=>x.filename==='safety'+n+'.png'));
 }
 const [a,b]=uploads;
 const leaf='qa-safety-category';
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,NULL,$1,'Safety Old Name',$2,0,true)",[leaf,a.path]);
 const item='qa-safety-item',risky='qa-safety-risky';
 const seed=(id,title,description='')=>({id,category:leaf,title,name:title,description,image:a.path,images:[a.path],brand:'',price:13,stock:3,currency:'GEL',status:'active'});
 async function insert(p){
  await root.query('INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)',[p.id,p]);
  await root.query('INSERT INTO shop.product_details(product_id,category_id,root_id,sku,is_demo) VALUES($1,$2,$2,$1,false)',[p.id,leaf]);
  await root.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,3) ON CONFLICT DO NOTHING',[p.id]);
 }
 await insert(seed(item,'Safe item'));
 await insert(seed(risky,'Restricted item','rifle'));
 assert.equal((await root.query("SELECT status FROM shop.catalog_products WHERE id=$1",[risky])).rows[0].status,'draft');
 assert.equal(await seoCatalog.product(publicPool,risky),null);
 const moderation=await req(view('publication-review'),founder), picked=moderation.items.find(x=>x.id===risky);
 assert.ok(picked);
 await req(view('publication-review'),founder,{id:risky,fingerprint:picked.fingerprint,decision:'approved'},true,403);
 await req(view('publication-review'),founder,{id:risky,fingerprint:picked.fingerprint,decision:'approved'});
 assert.equal((await root.query('SELECT status FROM shop.catalog_products WHERE id=$1',[risky])).rows[0].status,'draft');
 await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"status\":\"active\"}'::jsonb WHERE id=$1",[risky]);
 assert.equal((await seoCatalog.product(publicPool,risky)).id,risky);
 await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"description\":\"rifle - edited\"}'::jsonb WHERE id=$1",[risky]);
 assert.equal(await seoCatalog.product(publicPool,risky),null);
 const media=await req(view('media-plan')+'&term='+a.hash+'+'+b.hash,founder);
 assert.equal(media.readOnly,true);
 assert.ok(media.items.some(x=>x.id===leaf&&x.field==='image'));
 assert.ok(media.items.some(x=>x.id===item&&x.field==='/images/0'));
 const banner=randomUUID();
 await root.query("INSERT INTO shop.home_banners(id,image_hash,eyebrow,title,description,cta,badge,theme,action_type,action_target,enabled,position) VALUES($1,$2,'test','QA Draft','notes','ქმედება','','hero-tech','offers','',false,0)",[banner,a.hash]);
 const preview=await req(view('homepage-preview'),founder);
 assert.ok(preview.items.some(x=>x.id===banner&&x.enabled===false));
 assert.ok(!(await req('/api/v1/banners')).banners.some(x=>x.id===banner));
 await root.query("UPDATE shop.home_banners SET title='QA Second' WHERE id=$1",[banner]);
 await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"description\":\"changed\",\"price\":21}'::jsonb WHERE id=$1",[item]);
 const journal=await req(view('rollback'),founder), entry=journal.items.find(x=>x.kind==='product'&&x.target===item);
 const check=await req(view('rollback')+'&term='+entry.id,founder);
 assert.equal(check.restore.description,'');
 assert.equal(check.eligible,true);
 await req(view('rollback'),founder,{id:entry.id,expected:{}} ,false,409);
 await req(view('rollback'),founder,{id:entry.id,expected:check.current});
 const {rows:[result]}=await root.query('SELECT price,payload FROM shop.catalog_products WHERE id=$1',[item]);
 assert.equal(result.price,'21');
 assert.equal(result.payload.description,'');
 const bannerEntry=journal.items.find(x=>x.kind==='banner'&&x.target===banner);
 const checkBanner=await req(view('rollback')+'&term='+bannerEntry.id,founder);
 await req(view('rollback'),founder,{id:bannerEntry.id,expected:checkBanner.current});
 assert.deepEqual((await root.query('SELECT title,enabled FROM shop.home_banners WHERE id=$1',[banner])).rows[0],{title:'QA Draft',enabled:false});
 await root.query("UPDATE shop.categories SET title='Safety New Name' WHERE id=$1",[leaf]);
 assert.equal(await seoCatalog.history(publicPool,'category','safety-old-name'),leaf);
 await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"status\":\"archived\"}'::jsonb WHERE id=$1",[item]);
 assert.equal(await seoCatalog.history(publicPool,'product',item),leaf);
 assert.equal(await seoCatalog.history(publicPool,'product',risky),null);
 await root.query('UPDATE shop.categories SET enabled=false WHERE id=$1',[leaf]);
 assert.equal(await seoCatalog.history(publicPool,'category','safety-old-name'),null);
 assert.equal(await seoCatalog.history(publicPool,'product',item),null);
 console.log('PASS founder catalog safety: trace privacy, rate limits, quota warning, private preview, moderation fingerprint, media references, bounded rollback, SEO visibility history');
}
