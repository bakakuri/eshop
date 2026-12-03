import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeSellerOffer,sellerOffers,sellerOffersAdmin} from '../cloud/seller-offers.mjs';

const base={title:'<ზუსტი ტექსტი>',body:'ტექსტი\nმეორე ხაზი',theme:'violet',enabled:true};
test('preserves literal copy and validates range, media and owned fields',()=>{
 assert.deepEqual(normalizeSellerOffer(base),{...base,id:null,cta:'',imageHash:null,startsAt:null,endsAt:null});
 assert.throws(()=>normalizeSellerOffer({...base,endsAt:'2026-03-05T05:30Z'}),{status:400,message:'seller_offer_invalid_schedule'});
 assert.throws(()=>normalizeSellerOffer({...base,startsAt:'2026-05-01T00:00:00.000Z',endsAt:'2026-01-01T00:00:00.000Z'}),{status:400,message:'seller_offer_invalid_schedule'});
 assert.throws(()=>normalizeSellerOffer({...base,title:'\0'}),{status:400,message:'seller_offer_invalid_text'});
 assert.throws(()=>normalizeSellerOffer({...base,price:0}),{status:400,message:'seller_offer_invalid'});
 assert.throws(()=>normalizeSellerOffer({...base,imageHash:'https://example.com/image.png'}),{status:400,message:'seller_offer_invalid'});
});
test('approved delivery checks approval, account, schedule and returns no admin-only fields',async()=>{
 const rows=[{offers:[{id:'one',title:'Exact',position:1}]}];
 const pool={query:async(sql,params)=>{
  assert.deepEqual(params,['seller']);
  assert.match(sql,/s\.status='approved'/);
  assert.match(sql,/NOT u\.blocked/);
  assert.match(sql,/b\.ends_at>statement_timestamp/);
  assert.match(sql,/m\.seller_store_id IS NULL/);
  return {rows};
 }};
 assert.deepEqual(await sellerOffers(pool).get('seller'),{offers:[{id:'one',title:'Exact'}]});
 await assert.rejects(sellerOffers({query:async()=>({rows:[]})}).get('seller'),{status:403,message:'seller_not_approved'});
});
test('founder role rechecked before offers administration',async()=>{
 let call=0;
 const pool={query:async(sql,params)=>{
  call++;assert.match(sql,/role='admin' AND is_founder AND NOT blocked/);
  assert.deepEqual(params,['ordinary']);return {rowCount:0};
 }};
 await assert.rejects(sellerOffersAdmin(pool).get('ordinary'),{status:403,message:'founder_required'});
 assert.equal(call,1);
});
