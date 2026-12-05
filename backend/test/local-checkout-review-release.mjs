import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Dedicated active, verified SKU sold by seller; never run outside a disposable DB.
export async function assertLocalCheckoutReviews({root,req,buyer,seller,founder,productId}){
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.ESHOP_DISPOSABLE_DB,'yes');
 assert.ok(['127.0.0.1','localhost'].includes(db.hostname));
 assert.notEqual(buyer.user.id,seller.user.id);
 assert.notEqual(buyer.user.id,founder.user.id);
 const commerce='/api/v1/account/local-commerce';
 const engagement='/api/v1/storefront/engagement';
 const status=engagement+'?productId='+encodeURIComponent(productId);
 const complaints='/api/v1/account/review-complaints';
 const post=(path,actor,body,result=200)=>req(path,actor,body,false,result);
 const shop=(actor,body,result)=>post(commerce,actor,body,result);
 const selection={items:[{productId,quantity:1,options:[]}],delivery:'pickup',useCredit:false};
 const body={action:'review',productId,rating:4,text:'Physically received this item'};
 const id=randomUUID();

 assert.equal((await req(status,buyer)).canReview,false);
 const {quote}=await shop(buyer,{action:'quote',...selection});
 await shop(buyer,{action:'create',...selection,id,expected:quote.token});
 const localStatus=await shop(buyer,{action:'pay',id});
 assert.equal(localStatus.moneyMoved,false);
 await shop(seller,{action:'fulfill',id,status:'preparing',role:'seller'});
 await shop(seller,{action:'fulfill',id,status:'shipped',role:'seller',tracking:'REVIEW-FIXTURE'});
 await shop(founder,{action:'fulfill',id,status:'delivered',role:'admin'});
 assert.equal((await req(status,buyer)).canReview,false,'admin delivery alone does not grant buyer review');
 await post(engagement,buyer,body,403);
 await shop(buyer,{action:'confirm_receipt',id});
 assert.equal((await req(status,buyer)).canReview,true);
 assert.equal((await req(status,seller)).canReview,false);
 assert.equal((await req(status)).canReview,false);
 assert.equal((await post(engagement,buyer,body)).review,'pending');
 await post(engagement,buyer,body,409);
 assert.equal((await req(status)).total,0);
 const moderation=await req(engagement+'?view=moderation',founder);
 const review=moderation.reviews.find(r=>r.productId===productId);
 assert.ok(review?.id);
 const approve={action:'moderate',reviewId:review.id,decision:'approve'};
 await shop(buyer,{action:'dispute',id,reason:'Report an issue before publishing'});
 assert.equal((await req(status,buyer)).canReview,false);
 await post(engagement,founder,approve,404);
 await shop(founder,{action:'adjudicate_dispute',id,reason:'Evidence confirms delivery',decision:'continue'});
 await post(engagement,founder,approve);
 const after=await req(status);
 assert.equal(after.total,1);
 assert.equal(Number(after.rating),4);
 assert.equal(after.reviews.find(r=>r.id===review.id)?.text,body.text);
 assert.ok(!JSON.stringify(after).includes(id),'public response must not expose order provenance');
 assert.equal((await root.query("SELECT review_count FROM shop.storefront_catalog_ratings(ARRAY[$1::text])",[productId])).rows[0].review_count,1);
 const owned=await req(complaints+'?productId='+encodeURIComponent(productId),seller);
 assert.ok(owned.reviewIds.includes(review.id),'the original seller can report a local purchase review');
 const complaint=await post(complaints,seller,{action:'submit',productId,reviewId:review.id,scope:'comment',reason:'Requests moderation of physical-order review'});
 assert.equal(complaint.status,'pending');
 console.log('PASS physical-order reviews: buyer receipt, scoped writing, dispute gate, moderation, public rating and seller complaint.');
}
