import test from 'node:test';
import assert from 'node:assert/strict';
import {decoratePublicCatalog} from '../cloud/catalog-decoration.mjs';

const sellerId='a0000000-0000-4000-8000-000000000001';
const product={id:'a',sellerId,rating:5,reviews:100,variants:[{options:{colour:'pink'},stock:3}]};

test('one lookup adds rankings, stock, pickup and English title without leaking seeded ratings',async()=>{
 const log=[];
 const pool={query:async(sql,args)=>{
  log.push([sql,args]);
  return {rows:[{ratings:[{product_id:'a',rating:4.5,review_count:2}],
    stock:[{product_id:'a',variant_options:null,stock_level:3},{product_id:'a',variant_options:{colour:'pink'},stock_level:2}],
    titles:[{id:'a',title:'Test title'}],pickup:[sellerId]}]};
 }};
 assert.deepEqual(await decoratePublicCatalog(pool,[product]),[
  {...product,rating:4.5,reviews:2,stockLevel:3,variants:[{...product.variants[0],stockLevel:2}],titleEn:'Test title',pickupAvailable:true}]);
 assert.equal(log.length,1);assert.deepEqual(log[0][1],[['a'],[sellerId]]);
 assert.deepEqual(await decoratePublicCatalog(pool,[]),[]);assert.equal(log.length,1);
});

test('missing functions during rollout take the established fallback, but other failures are surfaced',async()=>{
 const missing=Object.assign(new Error('missing optional function'),{code:'42883'});
 const pool={query:async sql=>{
  if(sql.includes('jsonb_agg'))throw missing;
  if(sql.includes('catalog_pickup'))return {rows:[{stores:[]}]};
  return {rows:[]};
 }};
 assert.deepEqual(await decoratePublicCatalog(pool,[product]),[{...product,rating:null,reviews:0,stockLevel:null,
  variants:[{...product.variants[0],stockLevel:null}]}]);
 await assert.rejects(decoratePublicCatalog({query:async()=>{throw Object.assign(Error('DB error'),{code:'57014'});}},[product]),{code:'57014'});
});
