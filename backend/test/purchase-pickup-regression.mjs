import assert from 'node:assert/strict';

export async function assertPurchasePickup({req,root,pool,chats,buyer,seller,founder,outsider,unapproved,thread}){
 const base='/api/v1/account/purchase-pickup';
 const endpoint=(who,t)=>base+'?userId='+encodeURIComponent(who.user.id)+(t?'&thread='+encodeURIComponent(t.id):'');
 const room=who=>endpoint(who,thread);
 await req(base,null,undefined,false,401);
 await req(endpoint(buyer),seller,undefined,false,409);
 await req(room(outsider),outsider,undefined,false,404);
 await assert.rejects(pool.query('SELECT * FROM shop.purchase_pickup_bookings'),{code:'42501'});
 const date=m=>new Date(Date.now()+m*60_000).toISOString();
 const payload={action:'publish',location:'QA pickup',address:'Fixture only',startsAt:date(60),endsAt:date(90)};
 await req(endpoint(seller),seller,payload,true,403);
 await req(endpoint(unapproved),unapproved,payload,false,403);
 await req(endpoint(seller),seller,{...payload,startsAt:date(-120)},false,400);
 const added=await req(endpoint(seller),seller,payload);
 const slot=added.slots.find(x=>x.location===payload.location).id;
 await req(endpoint(seller),seller,payload,false,409);
 assert.equal((await req(room(buyer),buyer)).slots.find(x=>x.id===slot).address,payload.address);
 assert.equal((await req(room(outsider),outsider,undefined,false,404)).error,'pickup_not_found');
 await req(room(founder),founder,{action:'request',slot},false,403);
 assert.equal((await req(room(buyer),buyer,{action:'request',slot})).booking.status,'pending');
 await req(room(buyer),buyer,{action:'confirm',slot},false,403);
 await req(endpoint(seller),seller,{action:'remove',slot},false,409);
 await req(room(seller),seller,{action:'reject',slot});
 assert.equal((await req(room(buyer),buyer)).booking.status,'rejected');
 await req(room(buyer),buyer,{action:'request',slot});
 assert.equal((await req(room(buyer),buyer,{action:'withdraw',slot})).booking.status,'withdrawn');
 await req(room(buyer),buyer,{action:'request',slot});
 assert.equal((await req(room(seller),seller,{action:'confirm',slot})).booking.status,'confirmed');
 assert.equal((await req(room(buyer),buyer)).booking.status,'confirmed');
 assert.equal((await req(room(founder),founder)).booking.status,'confirmed');
 const message=(await req(chats+'?id='+thread.id,buyer)).messages.at(-1);
 assert.equal(message.event,'pickup');assert.equal(message.role,'system');
 assert.match(message.text,/დაადასტურა/);
 assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.purchase_pickup_bookings WHERE thread_id=$1 AND status='confirmed'",[thread.id])).rows[0].n,1);
 console.log('PASS pickup slot management, actor boundaries, private application, decisions and persisted chat event');
}
