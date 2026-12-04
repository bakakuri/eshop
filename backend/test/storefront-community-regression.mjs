import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
export async function assertStorefrontCommunity({root,req,founder,buyer,seller,publicPool,store}){
 const endpoint='/api/v1/storefront/community', product='qa-community-item', later='qa-community-later';
 const staff=founder.user.id,merchant=seller.user.id;
 await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES('qa-community-root',NULL,'qa-community-root','Community fixture','brand-bags.png',0)");
 for(const [id,title,status] of [[product,'Community listing','active'],[later,'New Community listing','draft']]){
  await root.query("INSERT INTO shop.catalog_products(id,payload) VALUES($1,jsonb_build_object('id',$1::text,'title',$2::text,'price',7.50,'currency','GEL','image','brand-bags.png','status',$3::text,'brand','','stock',20,'category','qa-community-root'))",[id,title,status]);
  await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,sku,seller_id,is_demo) VALUES($1,'qa-community-root','qa-community-root',$1,$2,false)",[id,store]);
  await root.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,20)',[id]);
 }
 const url=endpoint+'?view=questions&product='+product;
 const queue=endpoint+'?view=moderation',shop=endpoint+'?view=store&store='+store,feed=endpoint+'?view=feed';
 const post=(actor,body,status=200)=>req(endpoint,actor,body,false,status);
 const question={action:'ask',product,text:'ეს მოდელი წყალგამძლეა?'};
 await post(null,question,401);await post(seller,question,403);
 await req(endpoint,buyer,question,true,403);
 await post(buyer,{...question,text:'დამირეკე 555 123 456'},400);
 const saved=await post(buyer,question);
 await post(buyer,question,409);
 assert.deepEqual((await req(url)).questions,[]);
 assert.equal((await req(url,buyer)).questions[0].status,'pending');
 await req(queue,buyer,undefined,false,403);
 assert.equal((await req(queue,founder)).queue[0].id,saved.id);
 await post(buyer,{action:'publish_question',id:saved.id},403);
 await post(founder,{action:'publish_question',id:saved.id});
 const answer={action:'reply',id:saved.id,product,text:'კი, მხოლოდ წვიმის პირობებში.'};
 await post(buyer,answer,403);
 await post(seller,answer);
 assert.equal((await req(url)).questions[0].answer,null);
 await post(founder,{action:'publish_answer',id:saved.id});
 assert.deepEqual((await req(url)).questions.map(x=>[x.question,x.answer]),[[question.text,answer.text]]);
 assert.ok(!(await req(url)).questions.some(x=>x.buyer_id||x.email));
 for(let i=0;i<2;i++)await post(buyer,{action:'report',id:saved.id,product});
 assert.equal((await req(queue,founder)).queue[0].reports,1);
 await post(founder,{action:'hide_question',id:saved.id});
 assert.deepEqual((await req(url)).questions,[]);
 await req(feed,null,undefined,false,401);
 await post(buyer,{action:'follow',store},200);
 assert.equal((await req(shop,buyer)).following,true);
 assert.equal((await req(shop,founder)).following,false);
 await post(seller,{action:'follow',store},403);
 assert.deepEqual((await req(feed,founder)).stores,[]);
 assert.ok(!(await req(feed,buyer)).products.some(x=>x.id===later));
 await root.query("UPDATE shop.catalog_products SET payload=payload||jsonb_build_object('status','active') WHERE id=$1",[later]);
 assert.deepEqual((await req(feed,buyer)).products.filter(x=>[product,later].includes(x.id)).map(x=>x.id),[later,product]);
 for(const rel of ['catalog_questions','catalog_question_reports','followed_seller_stores','catalog_publication_dates']){
  await assert.rejects(publicPool.query('SELECT * FROM shop.'+rel),{code:'42501'});
 }
 const metricMerchant=randomUUID(), metricStore=randomUUID(), metricProduct='qa-community-metrics';
 await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash) VALUES($1,'merchant-metrics@example.invalid','Isolated metrics seller','non-login-fixture')",[metricMerchant]);
 await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,description,status) VALUES($1,$2,'Isolated metrics store','','approved')",[metricStore,metricMerchant]);
 await root.query("INSERT INTO shop.catalog_products(id,payload) SELECT $2,payload||jsonb_build_object('id',$2::text) FROM shop.catalog_products WHERE id=$1",[product,metricProduct]);
 await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,sku,seller_id,is_demo) VALUES($1,'qa-community-root','qa-community-root',$1,$2,false)",[metricProduct,metricStore]);
 const metricView=endpoint+'?view=store&store='+metricStore;
 assert.equal((await req(metricView)).stats.onTimeDispatchPct,null);
 for(let i=1;i<=5;i++){
  const customer=randomUUID(),thread=randomUUID(),digest=createHash('sha256').update(thread).digest('hex');
  await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash) VALUES($1,$2,'Isolated metrics buyer','non-login-fixture')",[customer,'measure-'+i+'@example.invalid']);
  await root.query("INSERT INTO shop.purchase_chat_threads(id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,1,jsonb_build_object('id',$6::text,'title','Fixture metrics listing'),now()-interval '10 days')",[thread,customer,metricMerchant,staff,metricStore,metricProduct,digest]);
  await root.query("INSERT INTO shop.purchase_chat_commerce(thread_id,hold_state) VALUES($1,'committed')",[thread]);
  await root.query("INSERT INTO shop.purchase_chat_proposals(thread_id,revision,quote,terms,items,seller_confirmed_at,buyer_confirmed_at) VALUES($1,$2,'{}',jsonb_build_object('method','post','dispatchBy',((now() AT TIME ZONE 'Asia/Tbilisi')::date-2)::text),'[]',now()-interval '9 days',now()-interval '8 days')",[thread,randomUUID()]);
  await root.query("INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,created_at,milestone) VALUES($1,$2,'Question fixture',now()-interval '8 days',null),($1,$3,'Reply fixture',now()-interval '8 days'+interval '5 minutes',null),($1,$3,'Shipping fixture',now()-($4::int * interval '1 day'),'shipped')",[thread,customer,metricMerchant,i===5?1:3]);
  if(i<5)assert.equal((await req(metricView)).stats.onTimeDispatchPct,null);
 }
 const metrics=(await req(metricView)).stats;
 assert.equal(metrics.onTimeDispatchPct,80);
 assert.equal(metrics.dispatchCount,5);
 assert.equal(metrics.windowDays,90);
 assert.ok(Number.isInteger(metrics.averageFirstReplyMinutes));
 await post(buyer,{action:'unfollow',store});
 assert.equal((await req(shop,buyer)).following,false);
 assert.deepEqual((await req(feed,buyer)).stores,[]);
 console.log('PASS community: private following / published feed; scoped moderated Q&A; measured dispatch deadlines and minimum sample');
}
