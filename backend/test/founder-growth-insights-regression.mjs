import assert from 'node:assert/strict';
export async function assertFounderGrowthInsights({root,req,founder,buyer,seller,owners,publicPool,chats,storeId}){
 const endpoint='/api/v1/admin/growth-insights',open='/api/v1/catalog/product-open';
 const report=endpoint+'?view=funnel&days=7',journal=endpoint+'?view=journal',category='qa-funnel';
 await req(report,null,undefined,false,401);await req(report,buyer,undefined,false,403);
 await req(report+'&kind=price',founder,undefined,false,400);
 await assert.rejects(publicPool.query('SELECT * FROM shop.catalog_funnel_views'),{code:'42501'});
 await assert.rejects(publicPool.query('SELECT shop.founder_change_journal($1,\'all\',NULL,NULL)',[buyer.user.id]),{code:'42501'});
 assert.equal((await owners.query('SELECT shop.founder_purchase_funnel($1,7) AS v',[buyer.user.id])).rows[0].v,null);
 const baseline=await req(report,founder);
 assert.deepEqual([baseline.open,baseline.cart,baseline.chat,baseline.confirmed],[0,0,0,0]);
 await root.query("INSERT INTO shop.categories(id,root_id,title,position) VALUES($1,$1,'Funnel QA',0)",[category]);
 const ids=[0,1,2,3].map(n=>category+'-'+n);
 for(const id of ids){
  await root.query('INSERT INTO shop.catalog_products(id,payload) VALUES ($1,$2)',[id,{id,title:'Funnel '+id,brand:'Fixture',price:8,stock:10,status:'active',category,currency:'GEL',image:'brand-bags.png'}]);
  await root.query('INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id) VALUES($1,$2,$2,$1,false,$3)',[id,category,storeId]);
  await root.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,10)',[id]);
 }
 await req(open,buyer,{productId:ids[0]},true,403);
 for(const id of ids){await req(open,buyer,{productId:id},false,204);await req(open,buyer,{productId:id},false,204);}
 await req(open,seller,{productId:ids[0]},false,204);
 await req(open,null,{productId:ids[0]},false,204);
 for(const id of ids.slice(1))await req('/api/v1/account/commerce',buyer,{userId:buyer.user.id,action:'add',key:id,quantity:1});
 // Three engage with cart; only two strictly progress to chat; just one receives mutual confirmation.
 for(const id of ids.slice(2)){
  const {thread}=await req(chats,buyer,{action:'open',productId:id,options:[],quantity:1,termsVersion:2});
  if(id===ids[3]){
   const day=new Date(Date.now()+5*86400000).toISOString().slice(0,10);
   const p=(await req(chats,seller,{action:'offer_terms',id:thread.id,shippingFee:3,terms:{city:'თბილისი',country:'GE',method:'courier',conditions:'',etaEarliest:day,etaLatest:day,paymentTerms:'მიწოდებისას'}})).thread;
   await req(chats,buyer,{action:'confirm_terms',id:thread.id,revision:p.proposal.revision});
  }
 }
 const out=await req(report,founder);
 assert.deepEqual([out.open,out.cart,out.chat,out.confirmed],[4,3,2,1]);
 assert.deepEqual(Object.keys(out).sort(),['cart','chat','confirmed','days','open','since','through']);
 assert.ok(!JSON.stringify(out).includes(buyer.user.id));
 const rotation=await req(journal+'&kind=access',founder);
 assert.ok(rotation.entries.some(x=>x.target!==founder.user.id&&x.before.role!==x.after.role&&x.actorName));
 assert.ok(!JSON.stringify(rotation).includes('@example.invalid'));
 const prices=await req(journal+'&kind=price',founder);
 assert.ok(prices.entries.some(x=>x.before?.price!==x.after?.price));
 assert.ok((await req(journal+'&kind=banner',founder)).entries.some(x=>x.operation==='rollback'));
 assert.ok((await req(journal+'&kind=banner',founder)).entries.some(x=>x.after?.placement==='seller'||x.before?.placement==='seller'));
 assert.ok((await req(journal+'&kind=category',founder)).entries.some(x=>x.entity==='category'));
 await req(journal+'&before=17&key=wrong',founder,undefined,false,400);
 console.log('PASS founder growth: chronological buyer/item funnel 4→3→2→1, founder access, exact role/price/category/banner changes');
}
