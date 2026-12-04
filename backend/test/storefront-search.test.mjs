import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {searchToolsQuery,storefrontSearchMatches,storefrontSearchTools} from '../cloud/storefront-search.mjs';

const buyer={id:'11111111-1111-4111-8111-111111111111'}, other={id:'22222222-2222-4222-8222-222222222222'};
const founder={id:'33333333-3333-4333-8333-333333333333',founder:true}, seller={id:'44444444-4444-4444-8444-444444444444'};
const query=v=>new URLSearchParams(v||{});

test('server search matching mirrors the live storefront Georgian, SKU, typo and multiword matcher',async()=>{
 const code=await readFile(new URL('../../catalog-upgrades.js',import.meta.url),'utf8');
 const window={};runInNewContext(code,{window,document:{getElementById:()=>null}});
 const samples=[
  {id:'one',title:'სმარტფონი საშუალო ფასი',name:'Smartphone XS',brand:'Fíxture',sku:'SKU-720X'},
  {id:'two',title:'წითელი კაბა XL',brand:'Design Lab',model:'Dress 420'},
  {id:'three',title:'ფეხსაცმელი და ჩანთები'}
 ];
 for(const item of samples)for(const term of ['','კაბა','kaba','ქაბა','ტელეფონი','smratphone','sku 720x','dress 420','sma fixture','წითელი xl','კაბა ლეპტოპი','???','საცმ','წითელ','ფეხსაცმელი']){
  assert.equal(storefrontSearchMatches(item,term),window.ShopEasyCatalogUpgrades.matches(item,term),term+' '+item.id);
 }
});
test('Georgian keyboard spelling, native typos and controlled bilingual category aliases preserve exact rank',async()=>{
 const code=await readFile(new URL('../../catalog-upgrades.js',import.meta.url),'utf8');
 const window={};runInNewContext(code,{window,document:{getElementById:()=>null}});
 const engine=window.ShopEasyCatalogUpgrades;
 const native={title:'თეთრი ფეხსაცმელი',sku:'SHOES-42'},english={title:'Black Suede Sneakers'},unrelated={title:'ტყავის სამაჯური და კამერა',sku:'SHOES-99'};
 for(const term of ['feqsacmeli','FEQSACMELI','pex sacmeli'.replace(' ',''),'ფეხსაცემლი','ფეხსაცმელი']){
  assert.ok(engine.rank(native,term)>=0,term);
  assert.equal(storefrontSearchMatches(native,term),true,term);
  assert.equal(storefrontSearchMatches(unrelated,term),false,term);
 }
 assert.equal(engine.searchTopic('feqsacmeli'),'shoes');
 assert.equal(engine.searchTopic('feqsacmeli@example.test'),null);
 assert.ok(engine.rank(native,'ფეხსაცმელი')>engine.rank(english,'ფეხსაცმელი'));
 assert.equal(storefrontSearchMatches(english,'ფეხსაცმელი'),true);
 assert.equal(storefrontSearchMatches(native,'SHOES-43'),false);
});
test('auth, ownership-shaped actions, unknown criteria and raw telemetry are denied before SQL',async()=>{
 const never={connect(){throw Error('must not touch DB');},query(){throw Error('must not touch DB');}};
 await assert.rejects(storefrontSearchTools(never,null,query({view:'saved'})),{status:401});
 await assert.rejects(storefrontSearchTools(never,buyer,query({view:'analytics'})),{status:403});
 for(const body of [
  {action:'zero',topic:'sensitive@example.invalid',category:'all',discounted:false},
  {action:'zero',topic:'laptop',category:'42 street',discounted:false},
  {action:'zero',topic:'laptop',category:'all',discounted:false,query:'42 Street'},
  {action:'save',query:'test',category:'electronics',discounted:false,alerts:false},
  {action:'save',query:'',category:'all',discounted:false,alerts:true},
  {action:'alerts',id:randomUUID(),enabled:true,accountId:other.id},
 ])await assert.rejects(storefrontSearchTools(never,buyer,query(),body),{status:400});
 assert.throws(()=>searchToolsQuery(new URLSearchParams('view=saved&view=saved'),{}),{status:400});
 assert.throws(()=>searchToolsQuery(query({view:'saved'}),{view:'analytics'}),{status:400});
 assert.throws(()=>searchToolsQuery(query({view:'saved',days:'7'})),{status:400});
 assert.throws(()=>searchToolsQuery(query({view:'analytics',days:'9'})),{status:400});
 assert.throws(()=>searchToolsQuery(query({view:'analytics',days:'7'}),{view:'analytics',days:'14'}),{status:400});
 assert.equal(searchToolsQuery(query({view:'analytics',days:'7'}),{view:'analytics',days:'7'}).get('days'),'7');
});

test('PostgreSQL: first publication only, no historical/duplicate alert; private saved filters and analytics thresholds',
 {skip:!process.env.ESHOP_EMBEDDED_POSTGRES_MODULE,timeout:60000},async()=>{
 const {default:EmbeddedPostgres}=await import(process.env.ESHOP_EMBEDDED_POSTGRES_MODULE);
 const base=await mkdtemp('/tmp/eshop-search-db-');
 const db=new EmbeddedPostgres({databaseDir:base+'/data',user:'postgres',password:'isolated-test-only',
  port:Number(process.env.LOCAL_PGPORT||55493),persistent:false,
  postgresFlags:['-c','unix_socket_directories=','-c','listen_addresses=127.0.0.1'],onLog:()=>{},onError:console.error});
 let root;
 try{
  await db.initialise();await db.start();root=db.getPgClient();await root.connect();
  console.log('Isolated PostgreSQL '+(await root.query("SHOW server_version")).rows[0].server_version);
  await root.query("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE SCHEMA shop; CREATE TABLE shop.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
  for(const directory of ['migrations','cloud']){
   const dir=fileURLToPath(new URL('../'+directory+'/',import.meta.url));
   for(const name of (await readdir(dir)).filter(n=>n.endsWith('.sql')&&!n.includes('supabase_auth')&&!['002_clean_catalog.sql','030_purchase_chat_expiration_hosted.sql','038_search_insights.sql','049_founder_search_periods.sql'].includes(n)).sort()){
    await root.query(await readFile(dir+name,'utf8'));
   }
  }
  const storeId=randomUUID();
  await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash,role,is_founder) VALUES ($1,'buyer@example.invalid','Buyer','not-a-password','customer',false),($2,'other@example.invalid','Other','not-a-password','customer',false),($3,'founder@example.invalid','Founder','not-a-password','admin',true),($4,'seller@example.invalid','Seller Fixture','not-a-password','customer',false)",[buyer.id,other.id,founder.id,seller.id]);
  await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,status) VALUES($1,$2,'Isolated Fixture Store','approved')",[storeId,seller.id]);
  await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,position) VALUES('electronics',NULL,'electronics','ელექტრონიკა',0),('fashion',NULL,'fashion','ტანსაცმელი',1)");
  const item=async(id,title,status,discount=false,testBatch=false)=>{
   const p={id,title,category:'electronics',brand:'Fixture',sku:'sku-'+id,currency:'GBP',status,price:50,stock:3,oldPrice:discount?75:50,...(testBatch?{testBatch:'qa'}:{})};
   await root.query("INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)",[id,p]);
   await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id) VALUES($1,'electronics','electronics',$2,false,$3)",[id,p.sku,storeId]);
   await root.query("INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,3)",[id]);
  };
  const draft=(id,newFields)=>root.query("UPDATE shop.catalog_products SET payload=payload||$2::jsonb WHERE id=$1",[id,newFields]);
  await item('existing','ძველი სმარტფონი','active',true);
  await item('historical-draft','ახალი სმარტფონი','draft',true);
  await item('historical-archive','ძველი სმარტფონი','archived',true);
  await item('archived-as-draft','ძველი სმარტფონი','draft',true);
  await root.query("INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,'seller.product.publish','archived-as-draft')",[seller.id]);
  const migration=await readFile(new URL('../cloud/038_search_insights.sql',import.meta.url),'utf8');
  await root.query(migration);await root.query(migration);
  const periods=await readFile(new URL('../cloud/049_founder_search_periods.sql',import.meta.url),'utf8');
  await root.query(periods);await root.query(periods);
  const runtime=async fn=>{const c=db.getPgClient();await c.connect();try{await c.query('SET ROLE eshop_public_app');return await fn(c);}finally{await c.end();}};
  const pool={query:(...args)=>runtime(c=>c.query(...args)),async connect(){const c=db.getPgClient();await c.connect();await c.query('SET ROLE eshop_public_app');return {query:c.query.bind(c),release:()=>void c.end()};}};
  const api=(user,q,body)=>storefrontSearchTools(pool,user,query(q),body);
  const mutate=(user,body)=>api(user,null,body);
  const clean=()=>root.query('DELETE FROM shop.public_auth_rate_limits');
  const get=async(user,view='saved')=>{if(view==='saved')await clean();return api(user,{view});};
  const save=(user,q,category='all',discounted=false,alerts=true)=>mutate(user,{action:'save',query:q,category,discounted,alerts});
  await assert.rejects(runtime(c=>c.query('SELECT * FROM shop.saved_storefront_search')),{code:'42501'});
  await assert.rejects(runtime(c=>c.query('SELECT * FROM shop.storefront_zero_result_days')),{code:'42501'});
  await save(buyer,'  სმარტფონი  ');
  await assert.rejects(save(buyer,'სმარტფონი'),{message:'search_tools_already_saved'});
  await save(buyer,'','electronics',true,true);
  await save(other,'სმარტფონი','all',false,false);
  const initial=await get(buyer);assert.equal(initial.saved.length,2);assert.equal(initial.unread,0);
  await assert.rejects(mutate(other,{action:'remove',id:initial.saved[0].id}),{status:404});
  await draft('historical-draft',{status:'active'});
  await draft('historical-archive',{status:'active'});await draft('archived-as-draft',{status:'active'});
  await item('synthetic','სმარტფონი','active',true,true);
  await item('later-edit','სკანერი','active',false);
  await draft('later-edit',{title:'სმარტფონი',oldPrice:75}); // Listing edits must not invent a publication match.
  await draft('existing',{status:'archived'});await draft('existing',{status:'active'});
  const triggered=await get(buyer);
  assert.deepEqual(triggered.notices.map(x=>x.productId),['historical-draft']);assert.equal(triggered.unread,1);
  assert.equal((await get(other)).unread,0); // Save with alerts off.
  assert.doesNotMatch(JSON.stringify(triggered),new RegExp(other.id));
  const n=triggered.notices[0];
  await assert.rejects(mutate(other,{action:'seen',id:n.searchId,productId:n.productId}),{status:404});
  await mutate(buyer,{action:'seen',id:n.searchId,productId:n.productId});
  assert.equal((await get(buyer)).unread,0); // Distinct listing across matching searches.
  await draft('historical-draft',{status:'archived'});await draft('historical-draft',{status:'active'});
  assert.equal((await get(buyer)).unread,0);
  const otherId=(await get(other)).saved[0].id;
  await mutate(other,{action:'alerts',id:otherId,enabled:true});
  assert.equal((await get(other)).unread,0);
  await root.query('BEGIN');await item('rolled-back','სმარტფონი','active');await root.query('ROLLBACK');
  await item('genuinely-new','სმარტფონი','active',true);
  assert.equal((await get(other)).unread,1);
  assert.equal((await get(buyer)).unread,1);
  await mutate(other,{action:'alerts',id:otherId,enabled:false});
  assert.equal((await get(other)).notices.length,0);
  await mutate(other,{action:'alerts',id:otherId,enabled:true});
  assert.equal((await get(other)).unread,0); // Re-enable does not replay old alerts.
  await clean();
  await mutate(buyer,{action:'zero',topic:'smartphone',category:'all',discounted:false}); // Server verifies a match exists.
  await mutate(buyer,{action:'zero',topic:'laptop',category:'all',discounted:false}); // Same account/day throttle.
  assert.equal((await root.query('SELECT * FROM shop.storefront_zero_result_days')).rowCount,0);
  await mutate(other,{action:'zero',topic:'laptop',category:'all',discounted:false});
  assert.equal((await root.query('SELECT * FROM shop.storefront_zero_result_days')).rows[0].topic,'laptop');
  await assert.rejects(get(buyer,'analytics'),{status:403});assert.deepEqual((await get(founder,'analytics')).topics,[]);
  await root.query("INSERT INTO shop.storefront_zero_result_days VALUES ((now() AT TIME ZONE 'UTC')::date-1,'laptop','all',false,4),((now() AT TIME ZONE 'UTC')::date,'camera','all',false,25)");
  const analytics=await get(founder,'analytics');
  assert.deepEqual(analytics.topics,[{topic:'laptop',category:'all',discounted:false,total:5}]);
  assert.doesNotMatch(JSON.stringify(analytics),/@|reporter|account|postal|query/);
  await root.query("INSERT INTO shop.storefront_zero_result_days VALUES ((now() AT TIME ZONE 'UTC')::date-9,'shoes','all',false,2),((now() AT TIME ZONE 'UTC')::date-8,'shoes','all',false,4)");
  await assert.rejects(api(buyer,{view:'analytics',days:'7'}),{status:403});
  const seven=await api(founder,{view:'analytics',days:'7'});
  const fortnight=await api(founder,{view:'analytics',days:'14'});
  assert.equal(seven.days,7);assert.equal(fortnight.days,14);
  assert.equal((Date.parse(seven.to)-Date.parse(seven.from))/86400000,6);
  assert.deepEqual(seven.topics.map(x=>[x.topic,x.total]),[['laptop',5]]);
  assert.deepEqual(fortnight.topics.map(x=>[x.topic,x.total]),[['shoes',6],['laptop',5]]);
  await assert.rejects(api(founder,{view:'analytics',days:'90'}),{status:400});
 }finally{
  try{await root?.end();}finally{try{await db.stop();}finally{await rm(base,{recursive:true,force:true});}}
 }
});
