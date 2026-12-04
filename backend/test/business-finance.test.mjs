import test from 'node:test';
import assert from 'node:assert/strict';
import {businessFinance,financeFilters} from '../cloud/business-finance.mjs';

const acct=n=>({id:'cccccccc-1111-4111-8111-'+String(n).padStart(12,'0')});
const q=(v={})=>new URLSearchParams(v);
test('finance accepts only supported roles, paired cursor, periods and fields',()=>{
 assert.deepEqual(financeFilters(acct(1),q()),{view:'buyer',days:30,before:null,cursor:null});
 assert.throws(()=>financeFilters(null,q()),{status:401});
 assert.throws(()=>financeFilters(acct(1),q({view:'founder'})),{status:403});
 assert.throws(()=>financeFilters(acct(1),q({days:'31'})),{status:400});
 assert.throws(()=>financeFilters(acct(1),q({cursor:acct(1).id})),{status:400});
 assert.throws(()=>financeFilters(acct(1),q({view:'seller',userId:acct(2).id})),{status:400});
 assert.throws(()=>financeFilters(acct(1),new URLSearchParams('view=buyer&view=seller')),{status:400});
 assert.throws(()=>financeFilters(acct(1),q({before:'2026-02-31T12:00:00.000123Z',cursor:acct(3).id})),{status:400});
 const f=financeFilters({...acct(10),founder:true},q({view:'founder',days:90,before:'2026-02-15T12:00:00.000123Z',cursor:acct(3).id}));
 assert.equal(f.before,'2026-02-15T12:00:00.000123Z');
});
test('read-only report has no payment, refund, payout or tax authority',async()=>{
 const log=[];const rows=Array.from({length:31},(_,i)=>({id:acct(i+1).id,updatedAt:'2026-01-02T03:04:05.000000Z'}));
 const pool={connect:async()=>({release(){log.push('release')},query:async(sql,params)=>{
  log.push([sql,params]);
  return sql.startsWith('\nWITH')?{rows:[{rows,currencies:[{currency:'GEL'}]}]}:{rows:[]};
 }})};
 const f=await businessFinance(pool,acct(1),q({view:'seller',days:30}));
 assert.equal(f.rows.length,30);
 assert.deepEqual(f.next,{before:rows[29].updatedAt,cursor:rows[29].id});
 assert.deepEqual([f.canCharge,f.canRefund,f.canPayout,f.taxInvoice],[false,false,false,false]);
 assert.equal(log[0][0],'BEGIN READ ONLY'); assert.equal(log[1][1][0],acct(1).id);
 assert.deepEqual(log[2][1],[acct(1).id,'seller',30,null,null,31]);
 assert.equal(log[3][0],'COMMIT');assert.equal(log[4],'release');
});

test('PostgreSQL finance query preserves account scope, agreement sums, statuses and currency', {skip:!process.env.ESHOP_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.ESHOP_PGLITE_MODULE);
 const db=new PGlite();await db.waitReady;
 try{
  await db.exec(`
   CREATE SCHEMA shop;
   CREATE TABLE shop.purchase_chat_threads(id uuid PRIMARY KEY, buyer_id uuid NOT NULL,seller_id uuid NOT NULL, founder_id uuid NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),milestone text, snapshot jsonb);
   CREATE TABLE shop.purchase_chat_commerce(thread_id uuid PRIMARY KEY, quote jsonb,cancellation jsonb,return_request jsonb);
   CREATE TABLE shop.purchase_chat_messages(thread_id uuid,created_at timestamptz,milestone text);
   CREATE TABLE shop.purchase_chat_line_returns(thread_id uuid,status text);
   CREATE TABLE shop.purchase_chat_proposals(thread_id uuid PRIMARY KEY,quote jsonb,items jsonb,buyer_confirmed_at timestamptz);
   CREATE ROLE finance_test;
   ALTER TABLE shop.purchase_chat_threads ENABLE ROW LEVEL SECURITY;
   CREATE POLICY participants ON shop.purchase_chat_threads FOR SELECT TO finance_test USING
     (nullif(current_setting('eshop.purchase_chat_actor',true),'')::uuid IN (buyer_id,seller_id,founder_id));
   GRANT USAGE ON SCHEMA shop TO finance_test;GRANT SELECT ON ALL TABLES IN SCHEMA shop TO finance_test;
  `);
  const store=acct(20),founder={...acct(22),founder:true},buyer=acct(21),otherBuyer=acct(23);
  const add=async(n,who,stage,currency,total,quoteOverride)=>{const id=acct(n).id;
   await db.query("INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,milestone,snapshot) VALUES($1,$2,$3,$4,$5,'{\"title\":\"კლავიატურა\"}')",[id,who.id,store.id,founder.id,stage]);
   await db.query("INSERT INTO shop.purchase_chat_commerce(thread_id,quote,cancellation,return_request) VALUES($1,$2,NULL,NULL)",[id,JSON.stringify(quoteOverride??{currency,total,subtotal:total,shippingFee:0})]);
   return id;
  };
  const id=await add(10,buyer,'delivered','GEL',9.75);
  await add(12,otherBuyer,'paid','USD',11);
  await add(13,buyer,'awaiting_payment','GEL',15);
  await add(14,buyer,'paid','GEL',9,{currency:'GEL',total:'oops',subtotal:9,shippingFee:0});
  await db.query("INSERT INTO shop.purchase_chat_messages VALUES($1,now(),'paid')",[id]);
  await db.query("INSERT INTO shop.purchase_chat_line_returns VALUES($1,'approved')",[id]);
  await db.query("INSERT INTO shop.purchase_chat_proposals SELECT thread_id,quote,$2::jsonb,now() FROM shop.purchase_chat_commerce WHERE thread_id=$1",
   [id,JSON.stringify([{title:'კლავიატურა',quantity:1,price:9.75,currency:'GEL'}])]);
  await db.query("UPDATE shop.purchase_chat_commerce SET return_request='{\"status\":\"pending\",\"reason\":\"PRIVATE NOTE\"}' WHERE thread_id=$1",[id]);
  await db.exec("SET ROLE finance_test");
  const pool={connect:async()=>({query:db.query.bind(db),release(){}})};
  const own=await businessFinance(pool,buyer,q());
  assert.equal(own.rows.length,2);
  assert.deepEqual(own.currencies,[{currency:'GEL',confirmed:1,records:2,grossMinor:'975',awaiting:1}]);
  const order=own.rows.find(x=>x.id===id);
  assert.equal(order.totalMinor,'975'); assert.ok(order.confirmedAt); assert.equal(order.wholeReturn,'pending');
  assert.deepEqual(order.partialReturns,{approved:1});
  assert.equal(order.invoiceDraftAvailable,true);
  const draft=(await businessFinance(pool,buyer,q({draft:id}))).document;
  assert.equal(draft.totalMinor,'975'); assert.equal(draft.items[0].unitMinor,'975');
  await assert.rejects(businessFinance(pool,otherBuyer,q({draft:id})),{status:404});
  assert.equal(JSON.stringify(own).includes('PRIVATE NOTE'),false);
  assert.equal((await businessFinance(pool,buyer,q({view:'seller'}))).rows.length,0);
  assert.equal((await businessFinance(pool,store,q({view:'seller'}))).rows.length,3);
  assert.equal((await businessFinance(pool,founder,q({view:'founder'}))).currencies.length,2);
 }finally{await db.close();}
});

test('finance UI renders scoped records, safe links and clear no-payout wording',async()=>{
 const {readFile}=await import('node:fs/promises');
 const vm=await import('node:vm');
 const js=await readFile(new URL('../../business-finance-ui.js',import.meta.url),'utf8');
 const escape=str=>String(str??'').replace(/[<>"&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'})[c]);
 const location={hash:'#/seller-business-finance'};
 const state={localUserId:acct(20).id,publicFounder:false};
 let requested,painted;
 const api={safe:escape,state,views:{},render:()=>{painted=api.views['seller-business-finance']()},referenceCompactHeading:t=>'<h1>'+escape(t)+'</h1>'};
 const source={window:{ShopEasyStudio:api,ShopEasyPublicStore:true,addEventListener(){}},
  document:{addEventListener(){}},location,AbortController,URLSearchParams,queueMicrotask,setTimeout,clearTimeout,
  fetch:async(url,params)=>{requested={url,params};return {ok:true,json:async()=>({view:'seller',days:30,mode:'manual_ledger',
   rows:[{id:acct(33).id,title:'<script>title',stage:'delivered',currency:'GEL',paymentConfirmed:true,totalMinor:'1050',subtotalMinor:'950',deliveryMinor:'100',partialReturns:{approved:1}}],
   currencies:[{currency:'GEL',confirmed:1,records:1,grossMinor:'1050',awaiting:0}]})};}};
 vm.runInNewContext(js,source);
 assert.match(api.views['admin-business-finance'](),/მხოლოდ დამფუძნებელს/);
 assert.match(api.views['seller-business-finance'](),/გასატანი ბალანსი არ არის/);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requested.url,'/api/v1/account/business-finance?view=seller&days=30');
 assert.equal(requested.params.credentials,'same-origin');
 assert.match(painted,/აღრიცხვის ჩანაწერი \(JSON\)/);
 assert.match(painted,/ნაწილობრივი დაბრუნება/);
 assert.match(painted,/საგადასახადო ინვოისი არ არის/);
 assert.ok(painted.includes('&lt;script&gt;title'));
 assert.ok(!painted.includes('<script>title'));
 assert.ok(painted.includes('#/purchase-chat?id='+acct(33).id));
});
