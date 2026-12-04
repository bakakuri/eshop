import test from 'node:test';
import assert from 'node:assert/strict';
import {businessLogistics,normalizeBusinessLogistics} from '../cloud/business-logistics.mjs';
const storeId='22345678-4321-4321-8234-123456789012';
const id='12345678-4321-4321-8234-123456789012';
const founder={id,role:'customer',founder:true};
const sample={action:'save',kind:'warehouse',storeId,name:' საწყობი   1 ',country:'ge',city:'თბილისი',detail:'თბილისი 1',enabled:true};
test('validates logistics directory records; warehouses require an address',()=>{
 assert.deepEqual(normalizeBusinessLogistics(sample),{...sample,name:'საწყობი 1',country:'GE'});
 for(const patch of [{enabled:'1'},{detail:''},{country:'GEO'},{name:'\tტესტი'},{id},{extra:'unknown'}])
  assert.throws(()=>normalizeBusinessLogistics({...sample,...patch}),{status:400,message:'logistics_invalid'});
 assert.equal(normalizeBusinessLogistics({...sample,kind:'courier',detail:''}).detail,'');
});
test('directory only executes for a verified founder and returns scoped DB result',async()=>{
 let calls=0;
 const pool={query:async(sql,params)=>{
  calls++;assert.match(sql,/founder_business_logistics/);assert.deepEqual(params,[id,null]);
  return {rows:[{result:{stores:[],records:[]}}]};
 }};
 await assert.rejects(businessLogistics(pool,{id,role:'admin'}),{status:403,message:'founder_required'});
 assert.equal(calls,0);
 assert.deepEqual(await businessLogistics(pool,founder),{stores:[],records:[]});
 assert.equal(calls,1);
});
test('maps duplicate/stale records and missing migration to appropriate service statuses',async()=>{
 await assert.rejects(businessLogistics({query:async()=>({rows:[{result:{error:'logistics_stale'}}]})},founder,sample),{status:409,message:'logistics_stale'});
 for(const [code,status,message] of [['23505',409,'logistics_duplicate'],['42883',503,'logistics_unavailable']]){
  await assert.rejects(businessLogistics({query:async()=>{throw Object.assign(Error(),{code});}},founder,sample),{status,message});
 }
});
test('warehouse plans accept exact variant IDs and explicit optimistic quantity', async()=>{
 const plan={action:'allocate',storeId,warehouseId:id,productId:'test-product',variantId:'9223372036854775807',quantity:0,expectedQuantity:3};
 assert.deepEqual(normalizeBusinessLogistics(plan),{...plan,search:''});
 for(const patch of [{expectedQuantity:undefined},{quantity:-1},{variantId:12},{variantId:'9223372036854775808'},{variantId:'01'},{productId:'bad/product'}])
  assert.throws(()=>normalizeBusinessLogistics({...plan,...patch}),{status:400,message:'logistics_invalid'});
 const pool={query:async(sql,params)=>{
  assert.match(sql,/founder_warehouse_inventory/);
  assert.deepEqual(params,[id,{action:'inventory',storeId,search:'test product'}]);
  return {rows:[{result:{storeId,products:[]}}]};
 }};
 assert.deepEqual(await businessLogistics(pool,founder,{action:'inventory',storeId,search:' test  product '}),{storeId,products:[]});
});
