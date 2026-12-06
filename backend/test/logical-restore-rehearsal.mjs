import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {createHash,randomBytes} from 'node:crypto';
import {open,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';
import {PNG} from 'pngjs';
import {storefrontRehearsal} from '../cloud/storefront-rehearsal.mjs';

const {Client}=pg;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const name=value=>'"'+value.replaceAll('"','""')+'"';
const sourceUrl=new URL(process.env.DATABASE_URL||'invalid:');
const docker=process.env.ESHOP_RESTORE_CI_CONTAINER;
const encryptFixture=process.env.ESHOP_RESTORE_ENCRYPT_FIXTURE==='yes';
if(process.env.ESHOP_DISPOSABLE_DB!=='yes'||process.env.ESHOP_RESTORE_DISPOSABLE!=='yes'||
 sourceUrl.protocol!=='postgresql:'||sourceUrl.hostname!=='127.0.0.1'||!sourceUrl.port||sourceUrl.search||sourceUrl.hash||
 sourceUrl.username!=='eshop_ci'||!sourceUrl.password||!/^\/eshop_(?:release|rehearsal)[a-z0-9_]*$/.test(sourceUrl.pathname)||
 docker&&!/^[a-f0-9]{12,64}$/i.test(docker)){
 console.error('Restore rehearsal requires an explicitly marked loopback CI database and disposable opt-in.');
 process.exit(1);
}
const targetName='eshop_restore_check_'+randomBytes(8).toString('hex');
const targetUrl=new URL(sourceUrl);targetUrl.pathname='/'+targetName;
const admin=new Client({connectionString:sourceUrl.href});
const startedAt=Date.now();
let scratch,source,target,created=false;
function postgresProcess(tool,args,files){
 // CI uses exactly the PostgreSQL client binaries bundled in its disposable
 // service image; a local rehearsal can provide matching binaries on PATH.
 const options={stdio:files,env:{...process.env,PGPASSWORD:decodeURIComponent(sourceUrl.password),
  PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5'},timeout:120_000};
 const base=['--host=127.0.0.1','--port='+(docker?'5432':sourceUrl.port),'--username=eshop_ci','--no-password'];
 const invoked=docker?['exec','-i','-e','PGPASSWORD','-e','PGSSLMODE','-e','PGCONNECT_TIMEOUT',docker,tool,...base,...args]:[...base,...args];
 return spawn(docker?'docker':tool,invoked,options);
}
function completed(child,tool){
 return new Promise((resolve,reject)=>{
  child.once('error',()=>reject(Error(tool+' unavailable')));
  child.once('close',code=>code===0?resolve():reject(Error(tool+' failed')));
 });
}
function execute(tool,args,files){return completed(postgresProcess(tool,args,files),tool);}
function ageProcess(args,stdio){return spawn('age',args,{stdio,timeout:120_000});}
async function pipeCommands(left,leftName,right,rightName){
 try{
  await Promise.all([completed(left,leftName),completed(right,rightName),pipeline(left.stdout,right.stdin)]);
 }catch(error){left.kill();right.kill();throw error;}
}
async function inspect(client){
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 await client.query("SET LOCAL statement_timeout='30s'");
 try{
  const {rows:tables}=await client.query(`SELECT relname,relrowsecurity,relforcerowsecurity, ARRAY(SELECT a::text FROM unnest(coalesce(c.relacl,acldefault('r',c.relowner))) a ORDER BY a::text) AS acl
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='shop' AND relkind IN ('r','p') ORDER BY relname`);
  for(const t of tables){
   const {rows:[result]}=await client.query('SELECT count(*)::int AS n,md5(coalesce(string_agg(h,\'\' ORDER BY h),\'\')) AS fingerprint FROM (SELECT md5(to_jsonb(x)::text) AS h FROM shop.'+name(t.relname)+' x) s');
   Object.assign(t,result);
  }
  const procedures=(await client.query(`SELECT p.proname,pg_get_function_identity_arguments(p.oid) AS args,
   md5(pg_get_functiondef(p.oid)) AS body,ARRAY(SELECT a::text FROM unnest(coalesce(p.proacl,acldefault('f',p.proowner))) a ORDER BY a::text) AS acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='shop' AND p.prokind='f' ORDER BY 1,2`)).rows;
  const protections=(await client.query("SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='shop' ORDER BY 1,2")).rows;
  const constraints=(await client.query(`SELECT t.relname, c.conname,pg_get_constraintdef(c.oid) AS def,c.convalidated
   FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
   WHERE n.nspname='shop' ORDER BY 1,2`)).rows;
  const sequences=(await client.query("SELECT sequencename,last_value,start_value,increment_by FROM pg_sequences WHERE schemaname='shop' ORDER BY 1")).rows;
  await client.query('COMMIT');
  return {tables,procedures,protections,constraints,sequences};
 }catch(e){await client.query('ROLLBACK');throw e;}
}
async function checkRestoredWorkflow(client){
 const {rows:[o]}=await client.query(`SELECT b.id,b.buyer_id,local_seller.owner_id AS seller_id,s.order_id,peer.order_id AS peer_id
  FROM shop.demo_seller_settlements s JOIN shop.demo_marketplace_checkout_orders m ON m.order_id=s.order_id
  JOIN shop.demo_marketplace_checkouts b ON b.id=m.checkout_id JOIN shop.demo_commerce_orders own ON own.id=m.order_id
  JOIN shop.seller_stores local_seller ON local_seller.id=own.store_id JOIN shop.demo_marketplace_checkout_orders peer
   ON peer.checkout_id=b.id AND peer.order_id<>s.order_id
  JOIN shop.demo_commerce_orders p ON p.id=peer.order_id AND p.payment_status='refunded' LIMIT 1`);
 const {rows:[founder]}=await client.query("SELECT id FROM shop.local_users WHERE role='admin' AND is_founder LIMIT 1");
 assert.ok(o?.id&&founder?.id,'multi-store payment, refund and founder fixtures are required');
 const after=async(actor,fn)=>{
  await client.query('BEGIN READ ONLY');
  try{
   await client.query('SET LOCAL ROLE eshop_public_app');
   await client.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor||'']);
   return await fn();
  }finally{await client.query('ROLLBACK');}
 };
 const batch=async()=>((await client.query("SELECT shop.demo_marketplace_checkout('get',$1,'{}') AS r",[o.id])).rows[0]).r;
 const readOrder=async(id,role)=>((await client.query("SELECT shop.demo_commerce_settlement('get',$1,jsonb_build_object('role',$2::text)) AS r",[id,role])).rows[0]).r;
 assert.equal((await after(null,batch)).error,'unauthorized');
 assert.equal((await after(o.seller_id,batch)).error,'not_found');
 const view=(await after(o.buyer_id,batch)).order;
 assert.equal(view.paymentStatus,'paid');
 assert.equal(view.children.length,2);
 assert.equal(view.children.find(x=>x.id===o.peer_id).paymentStatus,'refunded');
 assert.equal((await after(o.seller_id,()=>readOrder(o.peer_id,'seller'))).error,'not_found');
 assert.equal((await after(o.seller_id,()=>readOrder(o.order_id,'seller'))).order.settlement.status,'released');
 assert.equal((await after(founder.id,()=>readOrder(o.peer_id,'admin'))).order.settlement.status,'refunded');
 await assert.rejects(after(o.buyer_id,()=>client.query('SELECT 1 FROM shop.demo_marketplace_checkouts LIMIT 1')),{code:'42501'});
}
// Test the latest shared order workflow and actual restored image bytes, not
// only row counts. Inject a provider that must never be reached during recovery.
async function checkRestoredStorefront(source,client,targetUrl){
 const original=(await source.query(`SELECT m.hash,m.content,m.width,m.height
  FROM shop.local_media m JOIN shop.product_images p ON p.path='media/'||m.hash||'.png'
  WHERE m.content IS NOT NULL ORDER BY m.hash,p.product_id,p.position LIMIT 1`)).rows[0];
 assert.ok(original&&Buffer.isBuffer(original.content),'missing source product photo bytes');
 const photo=(await client.query('SELECT content,width,height FROM shop.local_media WHERE hash=$1',[original.hash])).rows[0];
 assert.ok(photo&&Buffer.isBuffer(photo.content),'missing restored product photo bytes');
 assert.equal(createHash('sha256').update(photo.content).digest('hex'),createHash('sha256').update(original.content).digest('hex'),'restored photo bytes differ from source');
 const decoded=PNG.sync.read(photo.content);
 assert.deepEqual([decoded.width,decoded.height],[photo.width,photo.height],'restored photo has invalid dimensions');
 const order=(await client.query(`SELECT o.id,a.buyer_id,st.owner_id,
  (SELECT id FROM shop.local_users WHERE is_founder LIMIT 1) founder_id
  FROM shop.storefront_rehearsal_orders o JOIN shop.storefront_rehearsal_attempts a ON a.id=o.attempt_id
  JOIN shop.seller_stores st ON st.id=o.store_id
  JOIN shop.local_users u ON u.id=a.buyer_id WHERE o.stage='delivered' LIMIT 1`)).rows[0];
 assert.ok(order?.buyer_id&&order?.owner_id&&order?.founder_id,'missing recovered checkout and participating accounts');
 const db=new pg.Pool({connectionString:targetUrl.href,max:1});
 try{
  const service=storefrontRehearsal(db,db,{provider:async()=>assert.fail('provider invoked during isolated recovery')});
  for(const [role,id,founder] of [['buyer',order.buyer_id,false],['seller',order.owner_id,false],['admin',order.founder_id,true]]){
   const {order:restored}=await service.commerce({id,founder},new URLSearchParams({role,id:order.id}),null);
   assert.equal(restored.fulfillmentStatus,'delivered');
   assert.equal(restored.rehearsal,true);
   assert.ok(restored.events.some(x=>x.kind==='payment_paid'));
   assert.ok(restored.events.some(x=>x.kind==='fulfillment_delivered'));
  }
  assert.equal(await service.commerce({id:'cfffffff-0000-4000-8000-000000000000'},new URLSearchParams({role:'buyer',id:order.id}),null),null);
  await assert.rejects(service.commerce({id:order.buyer_id},new URLSearchParams({role:'admin',id:order.id}),null),{status:403});
 }finally{await db.end();}
}

try{
 scratch=await mkdtemp(join(tmpdir(),'eshop-ci-recovery-'));
 const archive=join(scratch,encryptFixture?'shop.dump.age':'shop.dump');
 const identity=join(scratch,'rehearsal-identity');
 let recipient;
 if(encryptFixture){
  execFileSync('age-keygen',['-o',identity],{stdio:'ignore',timeout:15000});
  recipient=execFileSync('age-keygen',['-y',identity],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:15000}).trim();
  assert.match(recipient,/^age1[0-9a-z]+$/,'invalid ephemeral public recipient');
  assert.equal((await stat(identity)).mode&0o077,0,'ephemeral identity permissions are not private');
 }
 const dumpArgs=['--db='+sourceUrl.pathname.slice(1),'--format=custom','--schema=shop'];
 const dump=await open(archive,'wx',0o600);
 try{
  if(encryptFixture)await pipeCommands(postgresProcess('pg_dump',dumpArgs,['ignore','pipe','ignore']),'pg_dump',
   ageProcess(['--encrypt','--recipient',recipient],['pipe',dump.fd,'ignore']),'age encrypt');
  else await execute('pg_dump',dumpArgs,['ignore',dump.fd,'ignore']);
 }finally{await dump.close();}
 const bytes=(await stat(archive)).size;
 assert.ok(bytes>0,'empty logical backup');
 await admin.connect();
 await admin.query('CREATE DATABASE '+name(targetName)+' TEMPLATE template0');
 created=true;
 const saved=await open(archive,'r');
 const restoreArgs=['--dbname='+targetName,'--exit-on-error','--single-transaction'];
 try{
  if(encryptFixture){
   const header=Buffer.alloc(22);
   await saved.read(header,0,header.length,0);
   assert.equal(header.toString(),'age-encryption.org/v1\n','archive is not an age envelope');
   await pipeCommands(ageProcess(['--decrypt','--identity',identity],[saved.fd,'pipe','ignore']),'age decrypt',
    postgresProcess('pg_restore',restoreArgs,['pipe','ignore','ignore']),'pg_restore');
  }else await execute('pg_restore',restoreArgs,[saved.fd,'ignore','ignore']);
 }finally{await saved.close();}
 source=new Client({connectionString:sourceUrl.href});target=new Client({connectionString:targetUrl.href});
 await Promise.all([source.connect(),target.connect()]);
 const [a,b]=await Promise.all([inspect(source),inspect(target)]);
 for(const area of Object.keys(a))assert.equal(hash(b[area]),hash(a[area]),'restored fixture mismatch: '+area);
 const rows=(key)=>b.tables.find(t=>t.relname===key)?.n||0;
 assert.ok(rows('local_media')>0&&rows('purchase_chat_threads')>0&&rows('demo_commerce_orders')>0);
 await checkRestoredWorkflow(target);
 await checkRestoredStorefront(source,target,targetUrl);
 console.log(JSON.stringify({logicalRestore:true,encrypted:encryptFixture,tables:b.tables.length,rows:b.tables.reduce((n,t)=>n+t.n,0),
  constraints:b.constraints.length,policies:b.protections.length,sequences:b.sequences.length,
  bytes,roleBoundaries:true,productPhotoDecoded:true,sharedOrderReadable:true,elapsedMs:Date.now()-startedAt}));
}catch(error){
 // No raw records, connection strings or provider credentials in CI logs.
 console.error('Synthetic logical restore failed:',error.name==='AssertionError'?error.message:error.code||error.message);
 process.exitCode=1;
}finally{
 await Promise.allSettled([source?.end(),target?.end()].filter(Boolean));
 if(created)await admin.query('DROP DATABASE '+name(targetName)).catch(()=>{process.exitCode=1;});
 await admin.end().catch(()=>{});
 if(scratch)await rm(scratch,{recursive:true,force:true});
}
