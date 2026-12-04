import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePurchaseShipment} from '../cloud/purchase-chats.mjs';

test('shipment tracking accepts legacy numbers or ordinary carrier links or both',()=>{
 assert.deepEqual(normalizePurchaseShipment({carrier:'Carrier',tracking:' GE-123 / 9 '}),{carrier:'Carrier',tracking:'GE-123 / 9'});
 assert.deepEqual(normalizePurchaseShipment({carrier:'Carrier',trackingUrl:' https://carrier.example/track?ref=123&lang=ka '}),{carrier:'Carrier',tracking:'',trackingUrl:'https://carrier.example/track?ref=123&lang=ka'});
 assert.deepEqual(normalizePurchaseShipment({carrier:'Carrier',tracking:'GE-123',trackingUrl:'HTTP://Carrier.Example/',eta:'2026-03-04'}),{carrier:'Carrier',tracking:'GE-123',trackingUrl:'http://carrier.example/',eta:'2026-03-04'});
});

test('shipment tracking rejects incomplete data and non-carrier link formats',()=>{
 const bad=['//carrier.example','https:///carrier.example','mailto:carrier@example.invalid','https://user:pass@carrier.example','https://@carrier.example','https://carrier.example\\foo','https://carrier.example/a b'];
 for(const trackingUrl of bad) assert.throws(()=>normalizePurchaseShipment({carrier:'C',tracking:'GE-1',trackingUrl}),{status:400,message:'purchase_chat_invalid_tracking'});
 for(const value of [{carrier:'C'},{carrier:'',tracking:'GE-1'},{carrier:'C',tracking:'<invalid>'},{carrier:'x'.repeat(81),tracking:'GE-1'}])assert.throws(()=>normalizePurchaseShipment(value),{status:400,message:'purchase_chat_invalid_tracking'});
 assert.throws(()=>normalizePurchaseShipment({carrier:'C',tracking:'GE-1',unexpected:true}),{status:400,message:'purchase_chat_invalid_request'});
});
