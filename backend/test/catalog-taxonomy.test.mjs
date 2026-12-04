import test from 'node:test';
import assert from 'node:assert/strict';
import {readCatalogTaxonomy} from '../cloud/catalog-taxonomy.mjs';

const root={id:'root',parent_id:null,position:0};
const leaf={id:'leaf',parent_id:'root',position:1};
const brand={categoryId:'leaf',id:'1',name:'Sample',image:null};
test('catalog taxonomy is loaded in one fresh database query, with the public photo scope',async()=>{
 const calls=[];
 const pool={query:async sql=>{
  calls.push(sql);
  return {rows:[{categories:[root,leaf],categoryBrands:[brand],popularity:[{root_id:'root',popularity:String(calls.length)}],usesGel:true}]};
 }};
 const one=await readCatalogTaxonomy(pool,{publicCloud:true});
 assert.deepEqual(one,{categories:[{...root,popularity:1},leaf],categoryBrands:[brand],usesGel:true});
 assert.equal(calls.length,1);
 assert.match(calls[0],/NOT bm.archived AND bm.seller_store_id IS NULL/);
 const two=await readCatalogTaxonomy(pool,{publicCloud:true});
 assert.equal(two.categories[0].popularity,2);
 assert.equal(calls.length,2);
});

test('older schemas retain cloud fallback but unexpected errors propagate',async()=>{
 const calls=[];
 const pool={query:async sql=>{
  calls.push(sql);
  if(sql.includes('json_agg'))throw Object.assign(Error('schema not ready'),{code:'42703'});
  if(sql.includes('ORDER BY position,id'))return {rows:[root,leaf]};
  if(sql.includes('catalog_category_popularity'))return {rows:[{root_id:'root',popularity:2}]};
  if(sql.includes("to_regclass('shop.category_brands')"))return {rows:[{ready:true}]};
  if(sql.includes('attisdropped'))return {rows:[{installed:false,scoped_media:false}]};
  if(sql.includes('FROM effective'))return {rows:[brand]};
  return {rows:[{gel:true}]};
 }};
 assert.deepEqual(await readCatalogTaxonomy(pool,{publicCloud:true}),{categories:[{...root,popularity:2},leaf],categoryBrands:[brand],usesGel:true});
 assert.equal(calls.length,7); // one failed fast path followed by six original round trips
 await assert.rejects(readCatalogTaxonomy({query:async()=>{throw Object.assign(Error('timeout'),{code:'57014'});}}, {publicCloud:true}),{code:'57014'});
});
