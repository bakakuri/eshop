import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {demoPayment,demoPaymentArgs} from '../cloud/demo-payment.mjs';
test('sandbox accepts only named actions, test IDs, integer amounts and known outcomes',()=>{
 const id=randomUUID(),create={action:'create',id,amountMinor:2500,outcome:'approve'};
 assert.deepEqual(demoPaymentArgs(null),['list',null,null,null]);
 assert.deepEqual(demoPaymentArgs(create),['create',id,2500,'approve']);
 assert.deepEqual(demoPaymentArgs({action:'refund',id}),['refund',id,null,null]);
 for(const body of [[],{}, {...create,amountMinor:0}, {...create,amountMinor:10000001}, {...create,amountMinor:1.9},
   {...create,amountMinor:'2500'}, {...create,outcome:'other'}, {...create,card:'not accepted'}, {action:'pay',id,amountMinor:3},
   {action:'pay',id:'order-123'}, {action:'list',id}])
  assert.throws(()=>demoPaymentArgs(body),{status:400,message:'demo_payment_invalid'});
});
test('sandbox requires an authenticated actor before connecting',async()=>{
 await assert.rejects(demoPayment({connect(){assert.fail('unexpected connection');}},null),{status:401});
});
test('sandbox page renders explicit demo warning, synthetic histories and only valid buttons',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const ready=Promise.withResolvers(),id=randomUUID(),demos=['pending','paid','declined','refunded'];
 const api={safe:x=>String(x).replaceAll('<','&lt;'),state:{localUserId:randomUUID()},views:{},
  pound:n=>n+' ₾',referenceCompactHeading:t=>'<h1>'+t+'</h1>',render:()=>ready.resolve()};
 const location={hash:'#/demo-payment'},doc={addEventListener(){}};
 runInNewContext(await readFile(new URL('../../demo-payment-ui.js',import.meta.url),'utf8'),{
  window:{ShopEasyStudio:api,ShopEasyPublicStore:{},addEventListener(){}},location,document:doc,
  queueMicrotask,AbortController,URLSearchParams,fetch:async(url,options)=>{
   assert.equal(url,'/api/v1/account/demo-payment');assert.equal(options.cache,'no-store');
   return {ok:true,json:async()=>({mode:'demo',scenarios:demos.map(state=>({id,amountMinor:2500,state,events:[{kind:'created'}]}))})};
  }
 });
 assert.match(api.views['demo-payment'](),/იტვირთება/);
 await ready.promise;
 const page=api.views['demo-payment']();
 assert.match(page,/თანხა არ ჩამოგეჭრება/);
 assert.equal(page.match(/data-demo-action="pay"/g)?.length,1);
 assert.equal(page.match(/data-demo-action="refund"/g)?.length,1);
 assert.match(page,/სატესტო გადახდა უარყოფილია/);
 assert.match(page,/თანხის დაბრუნება სიმულირებულია/);
 assert.doesNotMatch(page,/name="(?:card|pan|cvv)"/i);
});
