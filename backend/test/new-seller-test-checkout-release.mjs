import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function assertNewSellerTestCheckout({root,req,buyer,seller,outsider,founder,catalogPath,listing,storeId}){
 const base='/api/v1/account/demo-commerce';
 const post=(actor,data,status=200)=>req(base,actor,data,false,status);
 const details=(actor,id,role='buyer',status=200)=>req(base+'?id='+id+'&role='+role,actor,undefined,false,status);
 const reviewPath='/api/v1/account/demo-product-reviews';
 const draft=await req(catalogPath,seller,{entity:'product',action:'save',data:{
  ...listing,title:'Fresh seller checkout fixture',stock:9,
  optionGroups:[{id:'color',label:'Color',values:['purple','yellow']}],
  variants:[{options:{color:'purple'},price:19.97,stock:4,images:[listing.images[0]]},{options:{color:'yellow'},price:21.25,stock:5,images:[listing.images[0]]}],
 }});
 const productId=draft.productId;
 const item=draft.products.find(p=>p.id===productId);
 assert.equal(item.status,'draft');
 assert.equal(item.currency,'GEL');
 assert.match(item.sku,/^ES-[0-9A-F-]{36}$/);
 const selection={items:[{productId,quantity:2,options:[['color','purple']]}],delivery:'pickup',useCredit:false};
 const quote={action:'quote',...selection};
 await post(buyer,quote,404);
 await req(catalogPath,seller,{entity:'product',action:'publish',data:{id:productId}});
 assert.ok((await req('/data.json')).products.some(p=>p.id===productId));
 const balances=async()=>(await root.query(`SELECT i.on_hand,i.reserved,
   (SELECT jsonb_agg(jsonb_build_array(v.id,vi.on_hand,vi.reserved) ORDER BY v.id)
    FROM shop.variants v JOIN shop.variant_inventory vi ON v.id=vi.variant_id WHERE v.product_id=i.product_id) AS variants
   FROM shop.product_inventory i WHERE i.product_id=$1`,[productId])).rows[0];
 const before=await balances();
 assert.equal(before.variants.length,2);
 const review={action:'save',productId,rating:5,comment:'Test purchase of a newly published seller variant'};
 const eligibility=(actor)=>req(reviewPath+'?productId='+productId,actor);
 assert.equal((await eligibility(buyer)).eligible,false);
 await post(buyer,{...quote,items:[{productId,quantity:2,options:[]}]},400);
 const q=(await post(buyer,quote)).quote;
 assert.deepEqual([q.currency,q.storeId,q.subtotalMinor,q.totalMinor],['GEL',storeId,3994,3994]);
 assert.ok(q.items[0].variantId);
 assert.equal(q.items[0].sku,item.sku);
 assert.deepEqual(q.items[0].selected,[{groupId:'color',label:'Color',valueId:'purple'}]);
 const create={...selection,action:'create',expected:q.token};
 const declinedId=randomUUID();
 await post(buyer,{...create,id:declinedId,outcome:'decline'});
 assert.equal((await post(buyer,{action:'pay',id:declinedId})).order.paymentStatus,'declined');
 assert.equal((await eligibility(buyer)).eligible,false);
 await req(reviewPath,buyer,review,false,403);
 await details(seller,declinedId,'seller',404);
 const id=randomUUID();
 assert.equal((await post(buyer,{...create,id,outcome:'approve'})).order.paymentStatus,'pending');
 await post(outsider,{action:'pay',id},404);
 for(let i=0;i<2;i++){
  const {order}=await post(buyer,{action:'pay',id});
  assert.equal(order.paymentStatus,'paid');
  assert.equal(order.events.filter(event=>event.kind==='payment_paid').length,1);
 }
 await details(outsider,id,'buyer',404);
 assert.equal((await details(seller,id,'seller')).order.paymentStatus,'paid');
 assert.equal((await details(founder,id,'admin')).order.paymentStatus,'paid');
 await post(seller,{action:'fulfill',id,status:'preparing',role:'seller'});
 await post(seller,{action:'fulfill',id,status:'shipped',role:'seller',tracking:'SELLER-QA-001'});
 await post(buyer,{action:'fulfill',id,status:'delivered',role:'buyer'});
 assert.equal((await details(buyer,id)).order.fulfillmentStatus,'delivered');
 await post(buyer,{action:'confirm_receipt',id});
 assert.equal((await eligibility(buyer)).eligible,true);
 assert.equal((await eligibility(outsider)).eligible,false);
 await req(reviewPath,outsider,review,false,403);
 assert.equal((await req(reviewPath,buyer,review)).review.comment,review.comment);
 assert.deepEqual(await balances(),before,'simulation must not mutate actual product or variant stock');
 console.log('PASS approved seller listing: publish, exact variant price, declined/paid simulation, order actors, shipment, buyer-only review, and unchanged real inventory');
}
