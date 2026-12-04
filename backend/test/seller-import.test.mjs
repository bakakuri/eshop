import assert from 'node:assert/strict';
import test from 'node:test';
import {checkSellerCatalogInput} from '../cloud/seller-catalog.mjs';
import {sellerImportPlan,sellerImportSummary} from '../cloud/seller-import.mjs';

const storeId='22222222-3333-4444-5555-666666666666',other='aaaaaaaa-3333-4444-5555-666666666666';
const ha='a'.repeat(64),hb='b'.repeat(64),hc='c'.repeat(64);
const row=(line,edit={})=>({line,reference:'t-'+line,title:'წიგნი',category_id:'leaf',brand_id:'',price_gel:'18,99',stock:'0',description:'About',photos:'',...edit});
const pack=(rows,store=storeId)=>({storeId:store,rows});
function fixture({count=0,existing=[],validBrand=true}={}){
 return {query:async(sql,args)=>{
  let rows;
  if(sql.includes('WITH RECURSIVE visible'))rows=[{id:'leaf',ancestors:['parent','leaf'],terminal:true},{id:'parent',ancestors:['parent'],terminal:false}];
  else if(sql.includes('shop.brands'))rows=[{id:'10'}];
  else if(sql.includes('shop.local_media')){assert.deepEqual(args,[storeId]);rows=[{hash:ha,filename:'red.png'},{hash:hb,filename:'red.png'}];}
  else if(sql.includes('count(*)'))rows=[{count}];
  else if(sql.includes('shop.catalog_products'))rows=existing;
  else if(sql.includes('to_regclass'))rows=[{ready:true}];
  else if(sql.includes('shop.category_brands')){assert.deepEqual(args,['10',['parent','leaf']]);rows=[{valid:validBrand}];}
  else throw Error(sql);
  return {rows};
 }};
}

test('the seller catalog accepts bounded import rows, not executable inputs or privileged fields',()=>{
 const body={entity:'seller-import',action:'preview',data:pack([row(2)])};
 assert.equal(checkSellerCatalogInput(body),body);
 for(const req of [
  {...body,action:'publish'}, {...body,data:pack([row(2,{status:'active'})])},
  {...body,data:pack([row(2,{sellerId:other})])},{...body,data:pack([row(2,{title:'bad\0'})])},
  {...body,data:pack([row(2),row(2)])},{...body,data:pack(Array.from({length:26},(_,i)=>row(i+2)))}
 ])assert.throws(()=>checkSellerCatalogInput(req),{status:400});
});

test('preview identifies every row independently, including unavailable and ambiguous photos',async()=>{
 const rows=await sellerImportPlan(fixture(),storeId,pack([
  row(2,{brand_id:'10',photos:'media/'+ha+'.png'}),row(3,{price_gel:'',stock:''}),row(4,{category_id:'parent',photos:'red.png'}),
  row(5,{photos:'media/'+hc+'.png'}),row(6,{photos:'https://example.test/unsafe.png'}),
  row(7,{reference:'t-8'}),row(8,{reference:'T-8'})
 ]));
 assert.deepEqual(rows.map(x=>x.status),['ready','invalid','invalid','invalid','invalid','invalid','invalid']);
 assert.deepEqual(rows.map(x=>x.issues),[[],['price_missing','stock_missing'],['category_not_terminal','photo_ambiguous'],['photo_unavailable'],['photo_invalid'],['reference_duplicate'],['reference_duplicate']]);
 assert.equal(rows[0].product.price,18.99);
 assert.match(rows[0].productId,/^product-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
 assert.equal(rows[1].warnings[0],'photo_missing');
 assert.equal(sellerImportSummary(rows).rows[0].productId,undefined);
 await assert.rejects(sellerImportPlan(fixture(),storeId,pack([row(2)],other)),{status:409,message:'seller_import_shop_changed'});
});

test('same shop reference is stable across file position and retries, with no visibility into a transferred listing',async()=>{
 const [fresh]=await sellerImportPlan(fixture(),storeId,pack([row(2,{reference:'AA-7'})]));
 assert.deepEqual(fresh.warnings,['photo_missing']);
 const [existing]=await sellerImportPlan(fixture({existing:[{id:fresh.productId,sellerId:storeId}]}),storeId,pack([row(3,{reference:'aa-7',title:'Changed'})]));
 assert.equal(existing.status,'existing');
 assert.equal(existing.productId,fresh.productId);
 const [foreign]=await sellerImportPlan(fixture({existing:[{id:fresh.productId,sellerId:other}]}),storeId,pack([row(3,{reference:'aa-7'})]));
 assert.equal(foreign.status,'existing');
 assert.equal(foreign.productId,undefined);
 const only=await sellerImportPlan(fixture({count:249}),storeId,pack([row(2),row(3)]));
 assert.deepEqual(only.map(x=>x.status),['ready','invalid']);
 assert.deepEqual(only[1].issues,['seller_catalog_quota']);
 const [mismatch]=await sellerImportPlan(fixture({validBrand:false}),storeId,pack([row(2,{brand_id:'10'})]));
 assert.deepEqual(mismatch.issues,['brand_category_mismatch']);
});
