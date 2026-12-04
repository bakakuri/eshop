import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {open,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';

const {Client}=pg;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const name=value=>'"'+value.replaceAll('"','""')+'"';
const sourceUrl=new URL(process.env.DATABASE_URL||'invalid:');
const docker=process.env.ESHOP_RESTORE_CI_CONTAINER;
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
function execute(tool,args,files){
 // CI uses exactly the PostgreSQL client binaries bundled in its disposable
 // service image; a local rehearsal can provide matching binaries on PATH.
 const options={stdio:files,env:{...process.env,PGPASSWORD:decodeURIComponent(sourceUrl.password),
  PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5'},timeout:120_000};
 const base=['--host=127.0.0.1','--port='+(docker?'5432':sourceUrl.port),'--username=eshop_ci','--no-password'];
 const invoked=docker?['exec','-i','-e','PGPASSWORD','-e','PGSSLMODE','-e','PGCONNECT_TIMEOUT',docker,tool,...base,...args]:[...base,...args];
 return new Promise((resolve,reject)=>{
  const child=spawn(docker?'docker':tool,invoked,options);
  child.once('error',()=>reject(Error(tool+' unavailable')));
  child.once('exit',code=>code===0?resolve():reject(Error(tool+' failed')));
 });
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
try{
 scratch=await mkdtemp(join(tmpdir(),'eshop-ci-recovery-'));
 const archive=join(scratch,'shop.dump');
 const dump=await open(archive,'wx',0o600);
 try{
  await execute('pg_dump',['--db='+sourceUrl.pathname.slice(1),'--format=custom','--schema=shop'],['ignore',dump.fd,'ignore']);
 }finally{await dump.close();}
 const bytes=(await stat(archive)).size;
 assert.ok(bytes>0,'empty logical backup');
 await admin.connect();
 await admin.query('CREATE DATABASE '+name(targetName)+' TEMPLATE template0');
 created=true;
 const saved=await open(archive,'r');
 try{
  await execute('pg_restore',['--dbname='+targetName,'--exit-on-error','--single-transaction'],[saved.fd,'ignore','ignore']);
 }finally{await saved.close();}
 source=new Client({connectionString:sourceUrl.href});target=new Client({connectionString:targetUrl.href});
 await Promise.all([source.connect(),target.connect()]);
 const [a,b]=await Promise.all([inspect(source),inspect(target)]);
 for(const area of Object.keys(a))assert.equal(hash(b[area]),hash(a[area]),'restored fixture mismatch: '+area);
 const rows=(key)=>b.tables.find(t=>t.relname===key)?.n||0;
 assert.ok(rows('local_media')>0&&rows('purchase_chat_threads')>0&&rows('demo_commerce_orders')>0);
 await checkRestoredWorkflow(target);
 console.log(JSON.stringify({logicalRestore:true,tables:b.tables.length,rows:b.tables.reduce((n,t)=>n+t.n,0),
  constraints:b.constraints.length,policies:b.protections.length,sequences:b.sequences.length,
  bytes,roleBoundaries:true,elapsedMs:Date.now()-startedAt}));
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
