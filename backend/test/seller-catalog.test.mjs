import assert from 'node:assert/strict';
import test from 'node:test';
import {checkSellerCatalogInput,scopedSellerImages,sellerCatalogRate} from '../cloud/seller-catalog.mjs';

test('seller accepts only catalog edits, explicit publish/stock and media operations',()=>{
 const save={entity:'product',action:'save',data:{title:'Picture',sku:'qa-sku',categoryId:'home',brandId:'1',stock:4}};
 assert.equal(checkSellerCatalogInput(save),save);
 for(const body of [
  {...save,data:{...save.data,sellerId:null}},
  {...save,data:{...save.data,status:'active'}},
  {entity:'seller',action:'review',data:{id:'qa-product'}},
  {entity:'product',action:'stock',data:{id:'qa-product',stock:3,price:2}},
  {entity:'product',action:'publish',data:{id:'../bad'}}
 ])assert.throws(()=>checkSellerCatalogInput(body),{status:400,message:'seller_invalid_catalog_request'});
 assert.doesNotThrow(()=>checkSellerCatalogInput({entity:'product',action:'publish',data:{id:'qa-product'}}));
});

test('rejects foreign, unavailable and new platform photo references; own and inherited platform allowed',async()=>{
 const own='a'.repeat(64),foreign='b'.repeat(64),global='c'.repeat(64),notLinked='d'.repeat(64);
 const image=h=>'media/'+h+'.png',rows={ [own]:{store_id:'seller-a'},[foreign]:{store_id:'seller-b'},[global]:{store_id:null},[notLinked]:{store_id:null}};
 const c={query:async(_,[hash])=>({rows:rows[hash]?[rows[hash]]:[]})};
 const validate=scopedSellerImages('seller-a',{image:image(global),images:[image(foreign),'brand-bags.png']});
 assert.equal(await validate(c,image(own)),image(own));
 assert.equal(await validate(c,image(global)),image(global));
 assert.equal(await validate(c,'brand-bags.png'),'brand-bags.png');
 await assert.rejects(validate(c,image(foreign)),{status:400,message:'seller_image_unavailable'});
 await assert.rejects(validate(c,image(notLinked)),{status:400});
 await assert.rejects(validate(c,'../../secret.png'),{status:400});
});

test('separates rate buckets per account/operation and reports 429',async()=>{
 const calls=[],pool={query:async(_sql,args)=>{calls.push(args);return {rowCount:calls.length<4?1:0};}};
 await sellerCatalogRate(pool,'actor-1','read');
 await sellerCatalogRate(pool,'actor-1','write');
 await sellerCatalogRate(pool,'actor-2','read');
 await assert.rejects(sellerCatalogRate(pool,'actor-1','upload'),{status:429,message:'try_again_later'});
 assert.equal(new Set(calls.map(x=>x[0])).size,4);
 assert.deepEqual(calls.map(x=>x.slice(1)),[[40,60],[20,60],[40,60],[10,600]]);
});
