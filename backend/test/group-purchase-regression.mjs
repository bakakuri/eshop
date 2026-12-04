import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {assertPurchaseOrderTools} from './purchase-order-tools-regression.mjs';

export async function assertGroupedPurchase({root,req,strictReq=req,chats,buyer,seller,outsider,founder,storeId,orderRoute,mediaHash,baseUrl}){
 // Only in the explicitly disposable database; keep long-running release fixture budgets out of this check.
 await root.query('TRUNCATE shop.public_auth_rate_limits');
 const scope='qa-group',a=scope+'-a',b=scope+'-b',currency=scope+'-currency',wrongStore=scope+'-other';
 const ownMedia='media/'+mediaHash+'.png',otherStore=randomUUID();
 const selected=[['color','pink']];
 const group={action:'open_group',items:[{productId:a,options:[],quantity:2},{productId:b,options:selected,quantity:1}]};
 await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,status) VALUES($1,$2,'Disposable other store','approved')",[otherStore,outsider.user.id]);
 await root.query("INSERT INTO shop.categories(id,root_id,title,position) VALUES($1,$1,'Group fixture',42)",[scope]);
 for(const [product,shop,curr,price,stock] of [[a,storeId,'GEL',12.15,5],[b,storeId,'GEL',20,4],
   [currency,storeId,'EUR',12,9],[wrongStore,otherStore,'GEL',12,9]]){
  const payload={id:product,brand:'Fixture brand',title:product===b?'Pink group fixture':product,price,stock,status:'active',category:scope,currency:curr,
   image:product===b?ownMedia:'brand-bags.png',...(product===b?{optionGroups:[{id:'color',label:'ფერი',values:['pink','purple']}]}:{})};
  await root.query('INSERT INTO shop.catalog_products(id,payload) VALUES ($1,$2)',[product,payload]);
  await root.query('INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id) VALUES($1,$2,$2,$1,false,$3)',[product,scope,shop]);
  await root.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,$2)',[product,stock]);
 }
 await root.query("INSERT INTO shop.option_groups(product_id,group_id,label,position) VALUES($1,'color','ფერი',0)",[b]);
 await root.query("INSERT INTO shop.option_values(product_id,group_id,value,position) VALUES($1,'color','pink',0),($1,'color','purple',1)",[b]);
 const {rows:[pink,purple]}=await root.query("INSERT INTO shop.variants(product_id,options,price,image_paths) VALUES($1,'{\"color\":\"pink\"}',19.99,ARRAY[$2]),($1,'{\"color\":\"purple\"}',22.25,NULL) RETURNING id::text",[b,ownMedia]);
 for(const v of [pink,purple])await root.query('INSERT INTO shop.variant_inventory(variant_id,product_id,on_hand) VALUES($1,$2,3)',[v.id,b]);

 const open=async(who,items=group.items,status=200)=>req(chats,who,{...group,items},false,status);
 await req(chats,null,group,false,401);await req(chats,buyer,group,true,403);
 assert.equal((await open(buyer,[group.items[0],group.items[0]],400)).error,'purchase_chat_duplicate_line');
 assert.equal((await open(buyer,[group.items[0],{productId:wrongStore,quantity:1}],400)).error,'purchase_chat_mixed_sellers');
 assert.equal((await open(buyer,[group.items[0],{productId:currency,quantity:1}],400)).error,'purchase_chat_mixed_currencies');
 assert.equal((await open(buyer,[{productId:a,quantity:10},group.items[1]],409)).error,'purchase_chat_stock_limit');
 assert.equal((await open(buyer,[{productId:b,options:selected,quantity:3},{productId:b,options:[['color','purple']],quantity:2}],409)).error,'purchase_chat_stock_limit');
 assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.purchase_chat_threads WHERE product_id LIKE 'qa-group-%'")).rows[0].n,0);
 const [first,again]=await Promise.all([open(buyer),open(buyer,group.items.slice().reverse())]);
 const thread=first.thread,id=thread.id;
 assert.equal(id,again.thread.id);assert.equal(thread.items.length,2);
 assert.deepEqual(thread.items.map(p=>[p.id,p.variantId,p.quantity,p.price,p.currency]),[[a,null,2,12.15,'GEL'],[b,pink.id,1,19.99,'GEL']]);
 assert.equal(thread.subtotal,44.29);assert.equal(thread.product.quantity,3);
 assert.deepEqual(thread.participants.map(p=>p.roles),[['buyer'],['seller'],['founder']]);
 const otherList=await req(chats+'?q='+encodeURIComponent('Pink group'),outsider);
 assert.equal(otherList.threads.length,0);
 const privateView=await req(chats+'?q='+encodeURIComponent('Pink group'),seller);
 assert.equal(privateView.threads[0].id,id);assert.equal(privateView.threads[0].product.itemCount,2);
 await req(chats+'?id='+id,outsider,undefined,false,404);
 await req(chats,outsider,{action:'message',id,text:'Cannot access other order'},false,404);
 await req(chats+'/media?id='+id+'&hash='+mediaHash,outsider,undefined,false,404);
 const media=await fetch(baseUrl+chats+'/media?id='+id+'&hash='+mediaHash,{headers:{cookie:'eshop_local_session='+buyer.token}});
 assert.equal(media.status,200);assert.equal(media.headers.get('cache-control'),'private, no-store');assert.ok((await media.arrayBuffer()).byteLength>0);
 await assert.rejects(root.query("UPDATE shop.purchase_chat_threads SET snapshot=snapshot-'items' WHERE id=$1",[id]),{code:'23514'});
 const snapshot=structuredClone(thread.items);
 const milestone=(actor,status,http=200,extra={},target=id)=>req(chats,actor,{action:'milestone',id:target,status,...extra},false,http);
 const products=async()=> (await root.query('SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id IN($1,$2) ORDER BY product_id',[a,b])).rows.map(p=>[p.on_hand,p.reserved]);
 const variant=async()=> (await root.query('SELECT on_hand,reserved FROM shop.variant_inventory WHERE variant_id=$1',[pink.id])).rows.map(p=>[p.on_hand,p.reserved]);
 assert.deepEqual(await products(),[[5,0],[4,0]]);
 await milestone(buyer,'awaiting_payment',403);
 await root.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('price',55,'title','Updated after inquiry') WHERE id=$1",[a]);
 await root.query('UPDATE shop.variants SET price=55 WHERE id=$1',[pink.id]);
 await root.query('UPDATE shop.variant_inventory SET on_hand=0 WHERE variant_id=$1',[pink.id]);
 assert.equal((await milestone(seller,'awaiting_payment',409,{quote:{shippingFee:3.25}})).error,'purchase_chat_stock_limit');
 assert.deepEqual(await products(),[[5,0],[4,0]],'failure on the second item must roll back the first hold');
 assert.equal((await req(chats+'?id='+id,seller)).thread.milestone,'requested');
 await root.query('UPDATE shop.variant_inventory SET on_hand=3 WHERE variant_id=$1',[pink.id]);
 const agreement={city:'თბილისი',country:'GE',method:'courier',conditions:'ერთიანი მიწოდება'};
 const [accepted]=await Promise.all([1,2].map(()=>milestone(seller,'awaiting_payment',200,{quote:{shippingFee:3.25},agreement})));
 assert.deepEqual(accepted.thread.quote,{currency:'GEL',subtotal:44.29,shippingFee:3.25,total:47.54});
 assert.deepEqual(accepted.thread.agreement,agreement);
 assert.deepEqual(accepted.thread.items,snapshot);
 assert.deepEqual(await products(),[[5,2],[4,1]]);assert.deepEqual(await variant(),[[3,1]]);
 await root.query("UPDATE shop.purchase_chat_commerce SET hold_expires_at=now()-interval '1 minute' WHERE thread_id=$1",[id]);
 assert.equal((await root.query('SELECT shop.expire_purchase_chat_holds(100) AS n')).rows[0].n,1);
 assert.deepEqual(await products(),[[5,0],[4,0]]);assert.deepEqual(await variant(),[[3,0]]);
 await req(chats,seller,{action:'renew_hold',id});
 assert.deepEqual(await products(),[[5,2],[4,1]]);assert.deepEqual(await variant(),[[3,1]]);
 await milestone(seller,'paid');
 assert.deepEqual(await products(),[[3,0],[3,0]]);assert.deepEqual(await variant(),[[2,0]]);
 await milestone(seller,'preparing');
 const trackingUrl='https://carrier.example.invalid/shipments/group?code=1&locale=ka';
 const shipment={carrier:'Fixture courier',trackingUrl};
 await milestone(buyer,'shipped',403,{shipment});
 await milestone(outsider,'shipped',404,{shipment});
 assert.equal((await milestone(seller,'shipped',400,{shipment:{carrier:shipment.carrier,trackingUrl:'mailto:carrier@example.invalid'}})).error,'purchase_chat_invalid_tracking');
 assert.equal((await req(chats+'?id='+id,buyer)).thread.milestone,'preparing');
 const dispatched=await milestone(seller,'shipped',200,{shipment});
 assert.deepEqual(dispatched.thread.shipment,{carrier:shipment.carrier,tracking:'',trackingUrl,eta:null});
 const shipmentOrder=(await req(orderRoute,buyer)).chatOrders.find(o=>o.id===id);
 assert.equal(shipmentOrder.milestone,'shipped');assert.equal(shipmentOrder.shipment.trackingUrl,trackingUrl);
 assert.ok(!(await req(orderRoute,outsider)).chatOrders.some(o=>o.id===id));
 // Replaying the same transition must not replace the number or link participants already saw.
 await milestone(seller,'shipped',200,{shipment:{carrier:shipment.carrier,tracking:'GROUP-2'}});
 assert.equal((await req(chats+'?id='+id,buyer)).thread.shipment.trackingUrl,trackingUrl);
 const parcelId=randomUUID();
 await root.query("INSERT INTO shop.purchase_shipping_parcels(thread_id,id,label,carrier,tracking,state) VALUES($1,$2,'Carton A','Fixture','TEST-CARTON','in_transit')",[id,parcelId]);
 const after=(actor,body,code=200)=>req('/api/v1/account/purchase-aftercare?userId='+actor.user.id+'&thread='+id,actor,body,false,code);
 const deliveryAttempt={kind:'delivery',slot:parcelId,step:'failed',note:'Parcel access blocked'};
 await after(seller,{...deliveryAttempt,slot:'order'},409);
 assert.ok((await after(seller,deliveryAttempt)).progress.some(r=>r.kind==='delivery'&&r.slot===parcelId&&r.state==='failed'));
 await milestone(seller,'delivered',403);
 const delivered=await milestone(buyer,'delivered');
 assert.deepEqual(delivered.messages.filter(m=>m.milestone).map(m=>m.milestone),['awaiting_payment','paid','preparing','shipped','delivered']);
 const order=(await req(orderRoute,buyer)).chatOrders.find(o=>o.id===id);
 assert.deepEqual(order.items.map(l=>[l.id,l.quantity,l.currency,l.price]),[[a,2,'GEL',12.15],[b,1,'GEL',19.99]]);
 assert.equal(order.shipment.trackingUrl,trackingUrl);assert.equal(order.quantity,3);assert.ok(!(await req(orderRoute,seller)).chatOrders.some(o=>o.id===id));
 await req(chats,buyer,{action:'return',id,reason:'Disposable return'});
 assert.equal((await req(chats,founder,{action:'resolve',id,request:'return',decision:'approved'})).thread.returnRequest.status,'approved');
 const full={kind:'return',slot:'full',step:'sending',note:'Please return the complete package at pickup'};
 await after(founder,full);
 await after(seller,{...full,step:'received',note:''});
 assert.ok((await after(founder,{...full,step:'completed',note:'Checked received package'})).progress.some(r=>r.kind==='return'&&r.slot==='full'&&r.state==='completed'));
 assert.deepEqual(await products(),[[3,0],[3,0]],'manual returns do not restock or refund');

 const fresh=(await open(buyer)).thread;assert.notEqual(fresh.id,id);
 assert.equal(fresh.items[0].title,'Updated after inquiry');assert.equal(fresh.items[1].price,55);
 await req(chats,seller,{action:'milestone',id:fresh.id,status:'awaiting_payment'});
 await req(chats,buyer,{action:'cancel',id:fresh.id,reason:'Cancel before payment'});
 assert.deepEqual(await products(),[[3,0],[3,0]]);assert.deepEqual(await variant(),[[2,0]]);

 // An overlapping single-item order cannot consume inventory twice or partially block the group.
 const contender=(await open(outsider,[{productId:b,options:selected,quantity:2},{productId:a,quantity:3}])).thread;
 const single=(await req(chats,buyer,{action:'open',productId:b,options:selected,quantity:1})).thread;
 const together=await Promise.allSettled([contender,single].map(t=>milestone(seller,'awaiting_payment',200,{},t.id)));
 assert.equal(together.filter(r=>r.status==='fulfilled').length,1);
 assert.match(together.find(r=>r.status==='rejected').reason.message,/purchase_chat_stock_limit/);
 const win=together[0].status==='fulfilled'?contender:single;
 assert.deepEqual(await products(),win===contender?[[3,3],[3,2]]:[[3,0],[3,1]]);
 assert.deepEqual(await variant(),win===contender?[[2,2]]:[[2,1]]);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.purchase_chat_commerce WHERE thread_id=ANY($1) AND hold_state=\'active\'',[ [contender.id,single.id] ])).rows[0].n,1);
 await req(chats,win===contender?outsider:buyer,{action:'cancel',id:win.id,reason:'Release test hold'});
 await assertPurchaseOrderTools({root,req:strictReq,chats,buyer,seller,outsider,founder,group,baseUrl});
 console.log('PASS grouped purchases: immutable lines, one chat, actor and asset scope, currency/duplicate rejection, one quote, atomic hold, expiry and cancellation, My Orders and returns');
}
