import assert from 'node:assert/strict';

export async function assertOrderNotifications({req,root,chats,buyer,seller,founder,other,sellerFlow,flow,inquiry}){
 const path='/api/v1/account/notifications';
 const url=(who,count='')=>path+'?userId='+who.user.id+count;
 const listing=async(who,thread)=>(await req(url(who),who)).notices.filter(n=>n.thread_id===thread.id);
 await req(url(other),null,undefined,false,401);
 await req(url(founder),other,undefined,false,409);
 assert.deepEqual((await listing(buyer,flow)).map(n=>n.purchase_state).sort(),['purchase_delivered','purchase_paid','purchase_shipped']);
 assert.equal((await listing(other,flow)).length,0);
 assert.equal((await listing(founder,inquiry)).filter(n=>n.purchase_state==='purchase_new').length,1); // repeated open dedups
 assert.equal((await listing(buyer,inquiry)).some(n=>n.purchase_state==='purchase_new'),false); // seller==buyer
 for(const staff of [founder,seller])assert.equal((await listing(staff,sellerFlow)).filter(n=>n.purchase_state==='purchase_new').length,1);
 const first=await req(chats,other,{action:'message',id:sellerFlow.id,text:'Private purchase question'});
 await req(chats,other,{action:'message',id:sellerFlow.id,text:'Do not copy this into notification data'});
 for(const staff of [seller,founder]){
  const n=(await listing(staff,sellerFlow)).filter(n=>n.purchase_state==='purchase_buyer_message');
  assert.equal(n.length,1);assert.equal(n[0].read_at,null);
  assert.equal(JSON.stringify(n).includes('Do not copy'),false);
 }
 const notice=(await listing(seller,sellerFlow)).find(n=>n.purchase_state==='purchase_buyer_message');
 await req(path,other,{userId:other.user.id,action:'read',id:notice.id},false,404);
 await req(path,seller,{userId:seller.user.id,action:'read',id:notice.id},true,403);
 await req(path,seller,{userId:seller.user.id,action:'archive',id:notice.id});
 assert.ok((await listing(seller,sellerFlow)).find(n=>n.id===notice.id).archived_at);
 const latest=await req(chats,other,{action:'message',id:sellerFlow.id,text:'Reopens same notification'});
 const active=(await listing(seller,sellerFlow)).find(n=>n.id===notice.id);
 assert.equal(active.archived_at,null);assert.equal(active.read_at,null);
 const before=await req(url(seller,'&count=1'),seller);
 assert.ok(before.unreadCount>=1);
 await req(chats,seller,{action:'read',id:sellerFlow.id,through:first.messages.at(-1).id});
 assert.equal((await listing(seller,sellerFlow)).find(n=>n.id===notice.id).read_at,null);
 await req(chats,seller,{action:'read',id:sellerFlow.id,through:latest.messages.at(-1).id});
 assert.ok((await listing(seller,sellerFlow)).find(n=>n.id===notice.id).read_at);
 assert.deepEqual(await req(url(seller,'&count=1'),seller),{unreadCount:before.unreadCount-1});
 // Role changes immediately hide historical staff links, not just future notices.
 await root.query("UPDATE shop.seller_stores SET status='suspended' WHERE id=(SELECT store_id FROM shop.purchase_chat_threads WHERE id=$1)",[sellerFlow.id]);
 assert.equal((await listing(seller,sellerFlow)).length,0);
 await root.query("UPDATE shop.seller_stores SET status='approved' WHERE id=(SELECT store_id FROM shop.purchase_chat_threads WHERE id=$1)",[sellerFlow.id]);
 console.log('PASS order notifications: participant visibility, exact lifecycle statuses, deduplicated unread messages, read receipts, no message-body disclosure');
}
