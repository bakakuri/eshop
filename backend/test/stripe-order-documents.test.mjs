import test from 'node:test';
import assert from 'node:assert/strict';
import {renderStripeOrderDocument,stripeOrderDocumentHeaders} from '../cloud/stripe-order-documents.mjs';

const id='1524a935-4c28-48a5-bfeb-a0da497ab429';
const order={capturedMinor:1250,refundedMinor:200,items:[{title:'<img src=x onerror=alert(1)> & "Item"',quantity:2,unitMinor:625}]};
const state={id,mode:'sandbox',scope:'order',currency:'GEL',paidAt:'2026-12-05T05:30:12.000Z',capturedMinor:1250,refundedMinor:200,orders:[order]};
test('buyer payment record identifies Sandbox; markup is escaped and isolated',()=>{
 const html=renderStripeOrderDocument(state,id.toUpperCase());
 assert.match(html,/Stripe Sandbox/);
 assert.match(html,/ეს არ არის Stripe-ის ოფიციალური ქვითარი ან საგადასახადო ინვოისი/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;Item&quot;/);
 assert.doesNotMatch(html,/<img|<script|customerId|providerId/);
 assert.match(html,/10[.,]50/);
 assert.match(stripeOrderDocumentHeaders['Content-Security-Policy'],/default-src 'none'.*frame-ancestors 'none'.*sandbox/);
 assert.match(stripeOrderDocumentHeaders['Cache-Control'],/private, no-store/);
 assert.equal(stripeOrderDocumentHeaders['Referrer-Policy'],'no-referrer');
});
test('unknown mode, currencies and contradictory return/capture totals fail closed',()=>{
 for(const bad of [
  {...state,mode:'live'},{...state,currency:'USD'},{...state,refundedMinor:99999},
  {...state,refundedMinor:199},{...state,orders:[{...order,capturedMinor:1249}]},
  {...state,orders:[{...order,items:[{title:'unsafe',quantity:1,unitMinor:'625'}]}]}
 ])assert.throws(()=>renderStripeOrderDocument(bad,id),{status:503});
});
