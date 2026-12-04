import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {businessFinance,financeFilters,invoiceDraftFromAgreement} from '../cloud/business-finance.mjs';

const user='cccccccc-1111-4111-8111-000000000001',order='cccccccc-1111-4111-8111-000000000002';
const when='2026-02-01T22:15:00Z';
const agreement=()=>({id:order,agreed_at:when,payment_confirmed:false,
 quote:{currency:'GEL',subtotal:19.95,shippingFee:3.2,total:21.15,couponDiscount:2,couponCode:'NOT SHARED'},
 items:[{title:'<script> კლავიატურა',quantity:1,price:8.25,currency:'GEL',sku:'TH-1',itemId:'PRIVATE',
 selected:[{label:'ფერი',valueId:'თეთრი'}]}, {title:'თაგვი',currency:'GEL',quantity:3,price:'3.90'}]});
test('draft accepts only paired order scope; no untrusted account or mixed filters',()=>{
 const f=financeFilters({id:user},new URLSearchParams({draft:order,view:'seller'}));
 assert.equal(f.draft,order);
 for(const q of [{draft:'invalid'},{draft:order,days:30},{draft:order,userId:user}]){
  assert.throws(()=>financeFilters({id:user},new URLSearchParams(q)),{status:400});
 }
 assert.throws(()=>financeFilters({id:user},new URLSearchParams({draft:order,view:'founder'})),{status:403});
});
test('draft uses agreed line prices and totals with exact coupon arithmetic; no tax or money claims',()=>{
 const d=invoiceDraftFromAgreement(agreement());
 assert.deepEqual(d.items.map(x=>[x.unitMinor,x.totalMinor]),[['825','825'],['390','1170']]);
 assert.equal(d.subtotalMinor,'1995');assert.equal(d.deliveryMinor,'320');assert.equal(d.totalMinor,'2115');
 assert.equal(d.couponDiscountMinor,'200');assert.equal(d.taxInvoice,false);assert.equal(d.moneyMovedBySite,false);
 assert.equal(JSON.stringify(d).includes('PRIVATE'),false);assert.equal(JSON.stringify(d).includes('NOT SHARED'),false);
 const x=agreement();x.quote.total=21.14;assert.equal(invoiceDraftFromAgreement(x),null);
 const y=agreement();y.items[1].price=3.899;assert.equal(invoiceDraftFromAgreement(y),null);
 const z=agreement();z.items[1].currency='USD';assert.equal(invoiceDraftFromAgreement(z),null);
 const a=agreement();a.quote.total=23.15;delete a.quote.couponDiscount;assert.equal(invoiceDraftFromAgreement(a).totalMinor,'2315');
});
test('store credit is presented separately and verified against the immutable total',()=>{
 const a=agreement();delete a.quote.couponDiscount;delete a.quote.couponCode;
 a.quote.storeCreditDiscount=3.25;a.quote.total=19.9;
 const d=invoiceDraftFromAgreement(a);
 assert.equal(d.storeCreditDiscountMinor,'325');assert.equal(d.couponDiscountMinor,undefined);
 a.quote.total=20.00;assert.equal(invoiceDraftFromAgreement(a),null);
});
test('draft SQL follows actor scope and fails closed if no confirmed record was returned',async()=>{
 const log=[];let returned=agreement();
 const pool={connect:async()=>({release(){log.push('release')},query:async(sql,params)=>{
  log.push([sql,params]);return {rows:sql.includes('JOIN shop.purchase_chat_proposals p')?(returned?[returned]:[]):[]};
 }})};
 const q=new URLSearchParams({draft:order,view:'seller'});
 assert.equal((await businessFinance(pool,{id:user},q)).document.orderId,order);
 assert.equal(log[0][0],'BEGIN READ ONLY'); assert.equal(log[1][1][0],user);
 assert.match(log[2][0],/p.buyer_confirmed_at IS NOT NULL/);
 assert.match(log[2][0],/THEN t.seller_id=\$1/);
 assert.deepEqual(log[2][1],[user,'seller',order]);
 returned=null;await assert.rejects(businessFinance(pool,{id:user},q),{status:404});
 assert.equal(log.at(-2)[0],'ROLLBACK');
});
test('downloaded HTML is escaped, clearly non-fiscal, and displays the recorded coupon and total',async()=>{
 const js=await readFile(new URL('../../business-finance-ui.js',import.meta.url),'utf8');
 const escape=str=>String(str??'').replace(/[<>"&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'})[c]);
 const location={hash:'#/seller-business-finance'};
 const event={},button={dataset:{seFinanceDraft:order},hasAttribute:()=>false,isConnected:true},link={click(){this.clicked=true}};
 const d=invoiceDraftFromAgreement(agreement());
 let blob,requested,painted;
 const api={safe:escape,state:{localUserId:user},views:{},render:()=>{painted=api.views['seller-business-finance']()},referenceCompactHeading:t=>'<h1>'+escape(t)+'</h1>'};
 vm.runInNewContext(js,{window:{ShopEasyStudio:api,ShopEasyPublicStore:true,addEventListener(){}},
  document:{addEventListener(name,fn){event[name]=fn},createElement(){return link}},location,AbortController,URLSearchParams,queueMicrotask,
  setTimeout:(f,n)=>{const t=setTimeout(f,n);t.unref();return t},clearTimeout,Blob,
  URL:{createObjectURL(b){blob=b;return 'blob:test'},revokeObjectURL(){}},
  fetch:async(url)=>{requested=url;return {ok:true,json:async()=>url.includes('draft=')?{view:'seller',document:d}:
    {view:'seller',days:30,mode:'manual_ledger',currencies:[],rows:[{id:order,invoiceDraftAvailable:true,title:'პროდუქტი',currency:'GEL'}]}}}
 });
 api.views['seller-business-finance']();await new Promise(resolve=>setImmediate(resolve));
 assert.match(painted,/ინვოისის მონახაზი \(ბეჭდვა\)/);
 event.click({target:{closest:()=>button}});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requested,'/api/v1/account/business-finance?view=seller&draft='+order);
 assert.equal(blob.type,'text/html;charset=utf-8');assert.equal(link.clicked,true);assert.match(link.download,/invoice-draft.*\.html$/);
 const html=await blob.text();
 assert.match(html,/არასაგადასახადო დოკუმენტი/);assert.match(html,/კუპონის ფასდაკლება/);assert.match(html,/შეთანხმებული ჯამი/);
 assert.match(html,/Content-Security-Policy/);assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));
});
