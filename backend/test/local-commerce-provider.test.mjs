import test from 'node:test';
import assert from 'node:assert/strict';
import {localCommerceRequest} from '../cloud/local-commerce.mjs';
import {parseDemoCheckout} from '../cloud/demo-commerce.mjs';

const create={action:'create',items:[{productId:'model-one',quantity:1,options:[]}],delivery:'pickup',
 id:'00000000-0000-4000-8000-000000000001',expected:'a'.repeat(64)};
test('local provider determines the outcome and preserves the verified request',()=>{
 const body=localCommerceRequest(create);
 assert.equal(body.outcome,'approve');
 assert.equal(body.useCredit,false);
 assert.equal(body.id,create.id);
 assert.equal(parseDemoCheckout(body).rows[0].productId,'model-one');
 assert.equal(Object.hasOwn(create,'outcome'),false);
});
test('local provider does not accept a selected payment outcome, fabricated discount or card fields',()=>{
 for(const extra of [{outcome:'approve'},{outcome:'decline'},{coupon:'DEMO5'},{useCredit:true}])
  assert.throws(()=>localCommerceRequest({...create,...extra}),{message:'local_commerce_invalid'});
 for(const extra of [{cardNumber:'1111111111111111'},{cvv:'000'},{amount:1}])
  assert.throws(()=>parseDemoCheckout(localCommerceRequest({...create,...extra})),{message:'demo_commerce_invalid'});
 assert.equal(localCommerceRequest(null),null);
});
