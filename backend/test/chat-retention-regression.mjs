import assert from 'node:assert/strict';
import {parsePurchaseChatCursor} from '../cloud/purchase-chats.mjs';

// Run only from the public-release fixture with its disposable database and accounts.
export async function assertChatRetention({req,root,buyer,founder,orders,chats,id,flow,inquiry,openChat}){
 const open={...openChat,quantity:1};
 const historic=await req(chats+'?id='+flow.id,buyer);
 assert.equal(historic.thread.milestone,'delivered');
 const inventoryBefore=await root.query('SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1',[id]);
 const prior2=await req(chats+'?id='+inquiry.id,buyer);
 assert.equal(prior2.thread.canReply,false);
 const [first,duplicate]=await Promise.all([req(chats,buyer,open),req(chats,buyer,open)]);
 assert.notEqual(first.thread.id,flow.id);
 assert.equal(duplicate.thread.id,first.thread.id);
 assert.equal(first.thread.milestone,'requested');
 assert.deepEqual(first.messages,[]);
 const closedRequestRepeat=await req(chats,buyer,openChat);
 assert.notEqual(closedRequestRepeat.thread.id,inquiry.id);
 assert.equal(closedRequestRepeat.thread.milestone,'requested');
 assert.deepEqual(await req(chats+'?id='+flow.id,buyer),historic);
 assert.deepEqual(await req(chats+'?id='+inquiry.id,buyer),prior2);
 assert.deepEqual((await root.query('SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1',[id])).rows,inventoryBefore.rows);

 // Two timestamps within the same JS millisecond and 104 ties ensure the cursor
 // retains PostgreSQL microseconds and uses the ID tie-breaker, not lossy OFFSETs.
 const {rows:generated}=await root.query(`
   INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot,created_at,updated_at)
   SELECT gen_random_uuid(),t.buyer_id,t.seller_id,t.founder_id,t.store_id,t.product_id,
     encode(sha256(convert_to('retention regression '||n::text,'UTF8')),'hex'),1,
     t.snapshot||jsonb_build_object('title',CASE WHEN n=7 THEN 'Old private needle %_' ELSE 'Older catalog request' END,'sku','RETENTION-REGRESSION'),
     '2026-01-02T03:04:05.001001Z'::timestamptz,
     CASE WHEN n<=52 THEN '2026-01-02T03:04:05.001002Z'::timestamptz ELSE '2026-01-02T03:04:05.001001Z'::timestamptz END
   FROM shop.purchase_chat_threads t CROSS JOIN generate_series(1,104) n WHERE t.id=$1 RETURNING id`,[flow.id]);
 const path=(q,cursor='')=>chats+'?'+new URLSearchParams({q,...(cursor?{cursor}:{})});
 const pageOne=await req(path('retention-regression'),buyer);
 assert.equal(pageOne.threads.length,50);assert.match(parsePurchaseChatCursor(pageOne.nextCursor).stamp,/\.001002Z$/);
 const pageTwo=await req(path('retention-regression',pageOne.nextCursor),buyer);
 assert.equal(pageTwo.threads.length,50);assert.match(parsePurchaseChatCursor(pageTwo.nextCursor).stamp,/\.001001Z$/);
 const pageThree=await req(path('retention-regression',pageTwo.nextCursor),buyer);
 assert.equal(pageThree.threads.length,4);assert.equal(pageThree.nextCursor,null);
 const ids=[...pageOne.threads,...pageTwo.threads,...pageThree.threads].map(t=>t.id);
 assert.equal(new Set(ids).size,104);
 assert.deepEqual(new Set(ids),new Set(generated.map(t=>t.id)));
 const older=await req(path('needle %_'),founder);
 assert.equal(older.threads.length,1);
 assert.equal(older.threads[0].product.title,'Old private needle %_');
 assert.equal((await req(path(older.threads[0].id),buyer)).threads[0].id,older.threads[0].id);
 assert.deepEqual(await req(path('retention-regression',pageOne.nextCursor),orders),{nextCursor:null,threads:[]});
 assert.deepEqual(await req(path('needle %_'),orders),{nextCursor:null,threads:[]});
 await req(chats+'?id='+older.threads[0].id,orders,undefined,false,404);
 await req(path('retention-regression','not-a-cursor'),buyer,undefined,false,400);
 await req(chats+'?id='+flow.id+'&q=needle',buyer,undefined,false,400);
 console.log('PASS: closed/delivered repeats, concurrent deduplication, historic records, microsecond-safe history pagination, scoped literal search.');
}
