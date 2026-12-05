import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {createLocalServer} from '../src/local-server.mjs';
import {createStripeCheckout} from '../cloud/stripe-checkout.mjs';

// Invoked by the disposable public-release database runner. Uses only synthetic
// users, inventory, Stripe responses and courier rates.
export async function assertStripeOrderDeliveryDb({root,publicPool,providerPool,buyer,seller,outsider,founder,products}){
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
 const key='whsec_isolatedStripeDeliveryFixture', sessions=new Map(), hosts=[];
 const provider=createStripeCheckout({ESHOP_STRIPE_MODE:'sandbox',ESHOP_STRIPE_SECRET_KEY:'sk_test_disposableProviderFixture',
  ESHOP_STRIPE_WEBHOOK_SECRET:key,ESHOP_STRIPE_API_VERSION:'2026-11-18.endive'}, {fetchImpl:async(url,{method,body})=>{
  const u=new URL(url);
  if(u.pathname==='/v1/checkout/sessions'&&method==='POST'){
   const id='cs_test_orderDelivery000'+sessions.size;
   const s={id,object:'checkout.session',status:'open',payment_status:'unpaid',mode:'payment',livemode:false,
    amount_total:Number(body.get('line_items[0][price_data][unit_amount]')),currency:'gel',
    client_reference_id:body.get('client_reference_id'),metadata:{easyshop_attempt:body.get('metadata[easyshop_attempt]'),easyshop_kind:'checkout_v1'},
    url:'https://checkout.stripe.com/g/pay/'+id,expires_at:Number(body.get('expires_at'))};
   sessions.set(id,s);return Response.json(s);
  }
  const s=sessions.get(u.pathname.split('/')[4]);
  return s?Response.json(s):Response.json({}, {status:404});
 }});
 const server=createLocalServer(publicPool,{cloud:true,publicCloud:true,hosts,ownerPool:providerPool,
  stripeCheckout:{provider,origin:'https://sandbox.example'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 hosts.push('127.0.0.1:'+server.address().port);
 try{
  const path='/api/v1/account/stripe-checkout',local='/api/v1/account/local-commerce';
  async function req(path,actor=null,data,expected=200,extra={}){
   const r=await fetch('http://'+hosts[0]+path,{method:data===undefined?'GET':'POST',
    headers:{...(actor?{cookie:'eshop_local_session='+actor.token}:{}),
     ...(data===undefined?{}:{'content-type':'application/json',origin:'https://'+hosts[0]}),...extra},
    ...(data===undefined?{}:{body:typeof data==='string'?data:JSON.stringify(data)})});
   const result=await r.json();assert.equal(r.status,expected,path+' '+String(result.error??''));return result;
  }
  await root.query('UPDATE shop.product_inventory SET verified=true,on_hand=2,reserved=0 WHERE product_id=ANY($1)',[products]);
  const address={recipient:'Courier fixture',street:'Fixture Street 27',phone:'+995555123456',postalCode:'0101'};
  const method=(productId,delivery)=>({items:[{productId,quantity:1,options:[]}],delivery,
    ...(delivery==='courier'?{city:'tbilisi'}:{}),useCredit:false});
  const courier=method(products[0],'courier'),pickup=method(products[1],'pickup');
  const stores=(await root.query("SELECT DISTINCT seller_id FROM shop.product_details WHERE product_id=ANY($1)",[products])).rows.map(r=>r.seller_id);
  const oldRates=(await root.query("SELECT * FROM shop.store_city_delivery_rates WHERE store_id=ANY($1) AND country='GE' AND city_key='თბილისი' AND method='courier' AND currency='GEL'",[stores])).rows;
  try{
   await root.query("DELETE FROM shop.store_city_delivery_rates WHERE store_id=ANY($1) AND country='GE' AND city_key='თბილისი' AND method='courier' AND currency='GEL'",[stores]);
   assert.equal((await req(local,buyer,{action:'quote',...courier},409)).error,'local_commerce_shipping_unavailable');
   await root.query(`INSERT INTO shop.store_city_delivery_rates(store_id,country,city_key,city,method,currency,fee_minor,min_days,max_days,enabled)
     SELECT id,'GE','თბილისი','თბილისი','courier','GEL',725,0,3,true FROM unnest($1::uuid[]) x(id)`,[stores]);
   const q=(await req(local,buyer,{action:'quote',...courier})).quote;
   assert.deepEqual([q.shippingMinor,q.minDays,q.maxDays,q.shippingSource],[725,0,3,'store_rate']);
   const body={action:'create',...courier,id:randomUUID(),expected:q.token,deliveryAddress:address};
   const cSession=sessions.get((await req(path,buyer,body)).url.split('/').pop());
   const detail=(actor,role,id=body.id,expected=200)=>req(local+'?id='+id+'&role='+role,actor,undefined,expected);
   assert.equal((await detail(buyer,'buyer')).order.stripeDelivery.next,null);
   assert.equal((await detail(founder,'admin')).order.deliveryAddress,undefined);
   await detail(seller,'seller',body.id,404);
   await detail(outsider,'buyer',body.id,404);
   const change=(actor,role,id,status,tracking,expected=200)=>req(local,actor,{action:'fulfill',id,status,role,...(tracking?{tracking}:{})},expected);
   await change(founder,'admin',body.id,'preparing',null,409);
   async function confirm(s,tag){
    Object.assign(s,{status:'complete',payment_status:'paid',payment_intent:'pi_stripeDeliveryFixture'+tag});
    const raw=JSON.stringify({id:'evt_stripeDeliveryFixture'+tag,type:'checkout.session.completed',livemode:false,data:{object:s}});
    const ts=Math.floor(Date.now()/1000),sig=createHmac('sha256',key).update(ts+'.').update(raw).digest('hex');
    assert.equal((await req('/api/v1/stripe/webhook',null,raw,200,{'stripe-signature':'t='+ts+',v1='+sig})).state,'paid');
   }
   await confirm(cSession,'Courier');
   const notices='/api/v1/account/demo-order-notices';
   let founderEvent;
   for(const [actor,role] of [[buyer,'buyer'],[seller,'seller'],[founder,'admin']]){
    const inbox=await req(notices,actor);
    const matches=inbox.notices.filter(n=>n.orderId===body.id&&n.kind==='payment_paid');
    assert.equal(matches.length,1);
    assert.equal(matches[0].role,role);
    assert.equal(matches[0].read,false);
    assert.ok(inbox.unreadPayments>=1);
    if(role==='admin')founderEvent=matches[0].eventId;
   }
   assert.ok(!(await req(notices,outsider)).notices.some(n=>n.orderId===body.id));
   await req(notices,outsider,{action:'read',eventId:founderEvent},404);
   await req(notices,founder,{action:'read',eventId:founderEvent});
   assert.equal((await req(notices,founder)).notices.find(n=>n.eventId===founderEvent).read,true);
   assert.equal((await req(notices,seller)).notices.find(n=>n.eventId===founderEvent).read,false);
   // Changes to the store's future rate never mutate a purchased delivery promise.
   await root.query("UPDATE shop.store_city_delivery_rates SET fee_minor=990,min_days=8,max_days=12 WHERE store_id=ANY($1) AND country='GE' AND city_key='თბილისი' AND method='courier' AND currency='GEL'",[stores]);
   const sellerCourier=(await detail(seller,'seller')).order;
   assert.deepEqual(sellerCourier.stripeDelivery.window,{minDays:0,maxDays:3});
   assert.deepEqual(sellerCourier.deliveryAddress,address);
   assert.equal((await detail(founder,'admin')).order.deliveryAddress,undefined);
   assert.ok(!JSON.stringify(await req(local+'?role=seller',seller)).includes(address.phone));
   await change(outsider,'seller',body.id,'preparing',null,404);
   await change(seller,'seller',body.id,'preparing');
   assert.equal((await change(seller,'seller',body.id,'shipped',null,400)).error,'demo_commerce_tracking_required');
   const sent=(await change(seller,'seller',body.id,'shipped','COURIER-FIXTURE-42')).order;
   assert.equal(sent.stripeDelivery.tracking,'COURIER-FIXTURE-42');
   const received=(await change(buyer,'buyer',body.id,'delivered')).order;
   assert.equal(received.events.filter(e=>e.kind==='receipt_confirmed').length,1);
   await req(local,buyer,{action:'confirm_receipt',id:body.id});
   assert.equal((await detail(buyer,'buyer')).order.events.filter(e=>e.kind==='receipt_confirmed').length,1);
   const pilotStore=(await root.query("SELECT seller_id FROM shop.product_details WHERE product_id=$1",[products[1]])).rows[0].seller_id;
   await root.query("INSERT INTO shop.stripe_pickup_pilots(store_id) VALUES($1)",[pilotStore]);
   const pickupQuote=(await req(local,buyer,{action:'quote',...pickup})).quote;
   assert.deepEqual([pickupQuote.shippingMinor,pickupQuote.minDays,pickupQuote.maxDays,pickupQuote.shippingSource],[0,null,null,'pickup_arrange']);
   const pid=randomUUID(),pSession=sessions.get((await req(path,buyer,{action:'create',...pickup,id:pid,expected:pickupQuote.token})).url.split('/').pop());
   await confirm(pSession,'Pickup');
   await change(seller,'seller',pid,'preparing');
   assert.equal((await change(seller,'seller',pid,'shipped','NOT-COURIER',400)).error,'stripe_delivery_tracking_invalid');
   const ready=(await change(seller,'seller',pid,'shipped')).order;
   assert.equal(ready.stripeDelivery.next,null);
   assert.equal(ready.stripeDelivery.pickup.state,'awaiting_proposal');
   assert.equal(ready.stripeDelivery.stage,'ready_for_pickup');
   assert.equal(ready.stripeDelivery.tracking,null);
   assert.equal(ready.deliveryAddress,undefined);
   const pickupChange=(actor,role,action,data={},expected=200)=>req(local,actor,{action,id:pid,role,...data},expected);
   const appointmentAfter=ms=>new Date(Date.now()+ms+4*3600e3).toISOString().slice(0,16)+':00+04:00';
   const proposedLocation='Synthetic public meeting spot #42';
   const proposal={revision:null,location:proposedLocation,appointmentAt:appointmentAfter(3600e3)};
   assert.equal((await change(buyer,'buyer',pid,'delivered',null,409)).error,'demo_commerce_pickup_receipt_required');
   assert.equal((await pickupChange(seller,'seller','pickup_propose',{...proposal,appointmentAt:appointmentAfter(25*3600e3)},409)).error,'demo_commerce_pickup_time');
   const offered=(await pickupChange(seller,'seller','pickup_propose',proposal)).order;
   const revision=offered.stripeDelivery.pickup.revision;
   assert.equal(offered.stripeDelivery.pickup.location,proposedLocation);
   assert.equal((await detail(buyer,'buyer',pid)).order.stripeDelivery.pickup.location,proposedLocation);
   assert.equal((await detail(founder,'admin',pid)).order.stripeDelivery.pickup.location,undefined);
   assert.ok(!JSON.stringify(await req(local+'?role=seller',seller)).includes(proposedLocation));
   assert.ok(!JSON.stringify(await req(notices,buyer)).includes(proposedLocation));
   assert.ok((await req(notices,buyer)).notices.some(e=>e.orderId===pid&&e.kind==='pickup_proposed'));
   assert.ok(!(await req(notices,seller)).notices.some(e=>e.orderId===pid&&e.kind==='pickup_proposed'));
   await pickupChange(outsider,'buyer','pickup_confirm',{revision},404);
   await pickupChange(seller,'seller','pickup_confirm',{revision},409);
   await root.query("UPDATE shop.stripe_pickup_agreements SET deadline_at=clock_timestamp()-interval '1 minute' WHERE order_id=$1",[pid]);
   assert.equal((await detail(buyer,'buyer',pid)).order.stripeDelivery.pickup.state,'overdue');
   const queue=(await req(local+'?role=seller',seller)).orders.find(o=>o.id===pid);
   assert.equal(queue.stripePickup.state,'overdue');
   assert.equal(queue.stripePickup.location,undefined);
   const keyEvents=(await req(notices,buyer)).notices.filter(e=>e.orderId===pid&&e.kind==='pickup_overdue');
   assert.equal(keyEvents.length,1);
   assert.equal((await req(notices,seller)).notices.filter(e=>e.orderId===pid&&e.kind==='pickup_overdue').length,1);
   assert.equal((await detail(buyer,'buyer',pid)).order.paymentStatus,'paid');
   const revised=(await pickupChange(buyer,'buyer','pickup_propose',{...proposal,revision,location:'Synthetic alternate public meeting spot'})).order.stripeDelivery.pickup;
   assert.notEqual(revised.revision,revision);
   await pickupChange(seller,'seller','pickup_confirm',{revision},409);
   const agreed=(await pickupChange(seller,'seller','pickup_confirm',{revision:revised.revision})).order;
   assert.equal(agreed.stripeDelivery.pickup.state,'confirmed');
   assert.equal(agreed.stripeDelivery.next,null);
   await pickupChange(seller,'seller','pickup_confirm',{revision:revised.revision});
   assert.equal((await detail(buyer,'buyer',pid)).order.events.filter(e=>e.kind==='pickup_confirmed').length,1);
   assert.equal((await detail(buyer,'buyer',pid)).order.stripeDelivery.next,'delivered');
   await change(seller,'seller',pid,'delivered',null,409);
   await change(founder,'admin',pid,'delivered',null,409);
   const handed=(await change(buyer,'buyer',pid,'delivered')).order;
   await req(local,buyer,{action:'confirm_receipt',id:pid});
   assert.equal(handed.stripeDelivery.pickup.state,'received');
   assert.equal(handed.events.filter(e=>e.kind==='receipt_confirmed').length,1);
   await assert.rejects(publicPool.query('SELECT * FROM shop.stripe_pickup_agreements'),{code:'42501'});
   await root.query('DELETE FROM shop.stripe_pickup_pilots WHERE store_id=$1',[pilotStore]);
   await assert.rejects(publicPool.query('SELECT * FROM shop.stripe_order_delivery_windows'),{code:'42501'});
   console.log('PASS Stripe delivery: fail-closed configured courier; frozen rate and window; scoped contact and tracking; pickup and buyer receipt; no carrier dispatch or real funds.');
  }finally{
   await root.query("DELETE FROM shop.store_city_delivery_rates WHERE store_id=ANY($1) AND country='GE' AND city_key='თბილისი' AND method='courier' AND currency='GEL'",[stores]);
   for(const r of oldRates)await root.query("INSERT INTO shop.store_city_delivery_rates(store_id,country,city_key,city,method,currency,fee_minor,min_days,max_days,enabled) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
     [r.store_id,r.country,r.city_key,r.city,r.method,r.currency,r.fee_minor,r.min_days,r.max_days,r.enabled]);
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
}
