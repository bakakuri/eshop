import test from 'node:test';
import assert from 'node:assert/strict';
import {createPool} from '../src/db.mjs';
import {readTaxonomy} from '../src/taxonomy.mjs';
import {createAuth} from '../src/supabase-auth.mjs';
import {createAuthClient} from '../auth-client.mjs';
test('normalized catalog preserves taxonomy and inventory',async()=>{
 const p=createPool();try{
  const {roots,nodes}=await readTaxonomy();
  const count=async(table,where='')=>Number((await p.query('SELECT count(*) FROM shop.'+table+' '+where)).rows[0].count);
  assert.equal(roots.length,39);assert.equal(await count('categories'),roots.length+nodes.length);
  assert.equal(await count('product_details'),250);assert.equal(await count('option_groups'),1310);
  assert.equal(await count('product_inventory'),250);assert.equal(await count('product_inventory','WHERE verified'),0);
  assert.equal(await count('variants'),0);assert.equal(await count('variant_inventory'),0);
  await assert.rejects(p.query("INSERT INTO shop.variants(product_id,options) VALUES('portable-speaker','{\"color\":\"invalid\"}')"),e=>e.code==='23514');
  await assert.rejects(p.query("UPDATE shop.product_inventory SET reserved=on_hand+1 WHERE product_id='portable-speaker'"),e=>e.code==='23514');
 }finally{await p.end();}
});
test('profiles isolate users and catalog writes are not public',async()=>{
 const p=createPool(),c=await p.connect(),a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
 try{
  await c.query('BEGIN');await c.query('INSERT INTO auth.users VALUES($1),($2)',[a,b]);
  assert.equal((await c.query('SELECT count(*) FROM public.eshop_profiles WHERE id IN ($1,$2)',[a,b])).rows[0].count,'2');
  await c.query('SET LOCAL ROLE authenticated');await c.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[a]);
  assert.deepEqual((await c.query('SELECT id FROM public.eshop_profiles')).rows,[{id:a}]);
  assert.equal((await c.query("UPDATE public.eshop_profiles SET display_name='Changed' WHERE id=$1",[b])).rowCount,0);
  assert.equal((await c.query("UPDATE public.eshop_profiles SET display_name='Own' WHERE id=$1",[a])).rowCount,1);
  assert.equal((await c.query("SELECT has_column_privilege(current_user,'public.eshop_profiles','id','UPDATE') AS ok")).rows[0].ok,false);
  assert.equal((await c.query("SELECT has_schema_privilege(current_user,'shop','USAGE') AS ok")).rows[0].ok,false);
  await c.query('RESET ROLE');await c.query('SET LOCAL ROLE anon');
  assert.equal((await c.query("SELECT has_table_privilege(current_user,'public.eshop_profiles','SELECT') AS ok")).rows[0].ok,false);
 }finally{await c.query('ROLLBACK');c.release();await p.end();}
});
test('Auth adapter rejects invalid/unconfirmed/anonymous tokens and never trusts metadata',async()=>{
 const key='sb_publishable_test',url='https://example.test';
 let user={id:'u1',email:'a@example.test',email_confirmed_at:'2026-01-01',user_metadata:{role:'admin'}};
 const a=createAuth({url,key,fetcher:async(path,init)=>{assert.equal(path,url+'/auth/v1/user');assert.equal(init.headers.Authorization,'Bearer a.b.c');return Response.json(user);}});
 assert.equal(await a.verify('invalid'),null);assert.deepEqual(await a.verify('a.b.c'),{id:'u1',email:'a@example.test'});
 user.email_confirmed_at=null;assert.equal(await a.verify('a.b.c'),null);user.email_confirmed_at='yes';user.is_anonymous=true;assert.equal(await a.verify('a.b.c'),null);
 assert.throws(()=>createAuth({url,key:'service_role'}));
 const calls=[];const client=createAuthClient({url,key,fetcher:async(path,init)=>{calls.push([path,init]);return Response.json({access_token:'test'});}});
 await assert.rejects(client.signUp('a@example.test','short'));
 assert.deepEqual(await client.signUp('a@example.test','long-password-123'),{confirmationRequired:true});
 await client.signIn('a@example.test','long-password-123');await client.refresh('refresh');await client.signOut('token');await client.recover('a@example.test');
 assert.equal(calls.length,5);assert.equal(calls[3][1].headers.Authorization,'Bearer token');
});
