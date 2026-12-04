import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { sellerMediaLibraryLimit, uploadMedia } from '../src/local-media.mjs';

const MiB=1024*1024;
const actor='10000000-0000-0000-0000-000000000001';
const store='20000000-0000-0000-0000-000000000001';
const uploaded=PNG.sync.write(new PNG({width:1,height:1}),{colorType:6,inputColorType:6});
const file={filename:'quota-test.png',base64:uploaded.toString('base64')};
const size=uploaded.length;
function fakeDb({files=0,bytes=0,total=bytes,existing=false}={}){
 const commands=[];
 return {commands,async query(sql,params){
  commands.push(sql);
  if(sql.startsWith('SELECT hash'))return {rows:existing?[{hash:params[0],seller_store_id:store}]:[]};
  if(sql.includes('count(*)')){assert.deepEqual(params,[store]);assert.doesNotMatch(sql,/NOT archived/);return {rows:[{files,bytes:String(bytes)}]};}
  if(sql.includes('coalesce(sum'))return {rows:[{bytes:String(total)}]};
  if(sql.startsWith('INSERT INTO')||sql.startsWith('UPDATE shop.local_media'))return {rowCount:1};
  assert.fail('Unexpected SQL: '+sql);
 }};
}
const put=(db,max=2900000)=>uploadMedia(db,actor,file,max,store);
const rejection=(message,status=409)=>error=>error.message===message&&error.status===status;

test('a seller may use exactly 600 assets and 320 MiB, but not exceed either',async()=>{
 assert.deepEqual(sellerMediaLibraryLimit,{files:600,bytes:320*MiB});
 assert.match(await put(fakeDb({files:599,bytes:320*MiB-size})),/^[0-9a-f]{64}$/);
 await assert.rejects(put(fakeDb({files:600})),rejection('seller_media_quota'));
 await assert.rejects(put(fakeDb({bytes:320*MiB-size+1})),rejection('seller_media_quota'));
});
test('existing identical photos can be reused without increasing quota',async()=>{
 const db=fakeDb({files:600,bytes:320*MiB,total:512*MiB,existing:true});
 await put(db);
 assert.equal(db.commands.length,2);
 assert.match(db.commands.at(-1),/UPDATE shop\.local_media SET archived=false/);
});
test('independent platform storage and individual upload limit still protect the service',async()=>{
 await assert.rejects(put(fakeDb({total:512*MiB-size+1})),rejection('media_quota'));
 assert.match(await put(fakeDb({total:512*MiB-size})),/^[0-9a-f]{64}$/);
 const db=fakeDb();
 await assert.rejects(put(db,size-1),rejection('png_size',413));
 assert.equal(db.commands.length,0);
});
