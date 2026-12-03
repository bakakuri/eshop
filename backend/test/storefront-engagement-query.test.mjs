import test from 'node:test';
import assert from 'node:assert/strict';
import {engagementQuery} from '../cloud/storefront-engagement.mjs';
test('only recognized Vercel query fields are forwarded, with no ambiguity',()=>{
 assert.equal(engagementQuery(new URLSearchParams('path=v1%2Fstorefront%2Fengagement'),{productId:'listed-product',path:'routing'}).toString(),'productId=listed-product');
 assert.equal(engagementQuery(new URLSearchParams('path=internal&view=inbox&view=inbox'),{view:['inbox','inbox']}).toString(),'view=inbox');
 assert.throws(()=>engagementQuery(new URLSearchParams('view=inbox'),{view:'moderation'}),{status:400});
});
