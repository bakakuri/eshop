import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const id=v=>{if(!uuid(v))throw fail(400,'invalid_id');return v;};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw fail(400,'invalid_text');return v.trim();};
const int=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw fail(400,'invalid_number');return v;};
const date=v=>{if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||!/(Z|[+-]\d\d:\d\d)$/.test(v))throw fail(400,'invalid_date');return new Date(v).toISOString();};
const code=v=>{if(typeof v!=='string'||!/^[A-Z0-9_-]{3,32}$/.test(v))throw fail(400,'invalid_coupon');return v;};
export function marketingInput(b){
 const result={};
 if(b.coupon!==undefined&&b.coupon!=='')result.coupon=code(b.coupon);
 if(b.points!==undefined)result.points=int(b.points,0,10000000);
 if(b.giftId)result.giftId=id(b.giftId);
 return result;
}
async function pointsBalance(c,user){return Number((await c.query('SELECT COALESCE(sum(points),0)::text AS n FROM shop.loyalty_events WHERE user_id=$1',[user])).rows[0].n);}
async function campaignRows(c,user, coupon=null){
 return (await c.query(`SELECT m.*,(SELECT count(*) FROM shop.order_marketing x WHERE x.campaign_id=m.id AND NOT x.restored)::int AS used,
 (SELECT count(*) FROM shop.order_marketing x WHERE x.campaign_id=m.id AND x.user_id=$1 AND NOT x.restored)::int AS user_used
 FROM shop.marketing_campaigns m WHERE m.active AND now()>=m.starts_at AND now()<m.ends_at
 AND ((m.kind IN ('automatic','flash')) OR (m.kind='personal' AND m.target_user=$1) OR (m.kind='coupon' AND m.code=$2)) ORDER BY m.id`,[user,coupon])).rows;
}
function discountFor(r,subtotal){return Math.min(subtotal,r.discount_type==='fixed'?r.amount:Number(BigInt(subtotal)*BigInt(r.amount)/10000n));}
export async function marketingQuote(c,user,request,subtotal){
 // Global marketing lock serializes redemption counts and gift/point reversals.
 await c.query('SELECT pg_advisory_xact_lock(411000)');
 const rows=await campaignRows(c,user,request.coupon||null);
 const eligible=rows.filter(r=>r.used<r.max_uses&&r.user_used<r.per_user&&BigInt(subtotal)>=BigInt(r.min_pence));
 let best={id:null,name:subtotal>=50000?'Existing £60 offer':null,pence:subtotal>=50000?6000:0};
 if(request.coupon){
  const r=eligible.find(r=>r.kind==='coupon'&&r.code===request.coupon);if(!r)throw fail(409,'coupon_unavailable');
  // Explicit coupon replaces automatic discount (no stacking).
  best={id:r.id,name:r.name,pence:discountFor(r,subtotal)};
 }else for(const r of eligible){const p=discountFor(r,subtotal);if(p>best.pence)best={id:r.id,name:r.name,pence:p};}
 let remaining=subtotal-best.pence;
 const points=request.points||0;
 if(points>remaining||points>Math.max(0,await pointsBalance(c,user)))throw fail(409,'points_unavailable');
 remaining-=points;
 let giftId=null,gift=0;
 if(request.giftId){
  const {rows:[g]}=await c.query('SELECT id,balance_pence FROM shop.test_gift_cards WHERE id=$1 AND user_id=$2 AND active AND expires_at>now() FOR UPDATE',[request.giftId,user]);
  if(!g||g.balance_pence<=0||remaining<=0)throw fail(409,'gift_unavailable');
  giftId=g.id;gift=Math.min(remaining,g.balance_pence);
 }
 return {campaignId:best.id,campaignName:best.name,campaignPence:best.pence,points,giftId,gift,total:best.pence+points+gift};
}
export async function recordMarketing(c,order,user,m){
 await c.query('INSERT INTO shop.order_marketing(order_id,user_id,campaign_id,campaign_name,campaign_pence,points_spent,gift_id,gift_pence) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[order,user,m.campaignId,m.campaignName,m.campaignPence,m.points,m.giftId,m.gift]);
 if(m.points)await c.query("INSERT INTO shop.loyalty_events(user_id,order_id,kind,points) VALUES($1,$2,'spend',$3)",[user,order,-m.points]);
 if(m.gift)await c.query('UPDATE shop.test_gift_cards SET balance_pence=balance_pence-$2 WHERE id=$1',[m.giftId,m.gift]);
}
export async function earnMarketing(c,order){
 await c.query('SELECT pg_advisory_xact_lock(411000)');
 const {rows:[o]}=await c.query('SELECT user_id,subtotal_pence,discount_pence FROM shop.local_orders WHERE id=$1',[order]);
 const points=Math.min(10000000,Math.floor((Number(o.subtotal_pence)-Number(o.discount_pence))/100));
 if(points>0)await c.query("INSERT INTO shop.loyalty_events(user_id,order_id,kind,points) VALUES($1,$2,'earn',$3) ON CONFLICT(order_id,kind) DO NOTHING",[o.user_id,order,points]);
}
export async function restoreMarketing(c,order){
 await c.query('SELECT pg_advisory_xact_lock(411000)');
 const {rows:[m]}=await c.query('SELECT * FROM shop.order_marketing WHERE order_id=$1 FOR UPDATE',[order]);
 if(m&&!m.restored){
  if(m.points_spent)await c.query("INSERT INTO shop.loyalty_events(user_id,order_id,kind,points) VALUES($1,$2,'restore',$3)",[m.user_id,order,m.points_spent]);
  if(m.gift_pence)await c.query('UPDATE shop.test_gift_cards SET balance_pence=balance_pence+$2 WHERE id=$1',[m.gift_id,m.gift_pence]);
  await c.query('UPDATE shop.order_marketing SET restored=true WHERE order_id=$1',[order]);
 }
 const {rows:[e]}=await c.query("SELECT user_id,points FROM shop.loyalty_events WHERE order_id=$1 AND kind='earn'",[order]);
 if(e)await c.query("INSERT INTO shop.loyalty_events(user_id,order_id,kind,points) VALUES($1,$2,'reverse',$3) ON CONFLICT(order_id,kind) DO NOTHING",[e.user_id,order,-e.points]);
}
async function accountReport(c,user){
 const offers=(await campaignRows(c,user)).filter(r=>r.used<r.max_uses&&r.user_used<r.per_user).map(({id,name,kind,discount_type,amount,min_pence,ends_at})=>({id,name,kind,discount_type,amount,min_pence,ends_at}));
 const cards=(await c.query('SELECT id,label,value_pence,balance_pence,expires_at,active FROM shop.test_gift_cards WHERE user_id=$1 ORDER BY created_at DESC',[user])).rows;
 const journal=(await c.query('SELECT order_id,kind,points,created_at FROM shop.loyalty_events WHERE user_id=$1 ORDER BY id DESC LIMIT 200',[user])).rows;
 return {points:await pointsBalance(c,user),offers,cards,journal,mode:'test'};
}
async function adminReport(c){
 const campaigns=(await c.query(`SELECT m.*,count(x.order_id) FILTER(WHERE NOT x.restored)::int AS used,
 COALESCE(sum(x.campaign_pence) FILTER(WHERE NOT x.restored),0)::text AS discount_pence
 FROM shop.marketing_campaigns m LEFT JOIN shop.order_marketing x ON x.campaign_id=m.id GROUP BY m.id ORDER BY m.starts_at DESC,m.id`)).rows;
 const cards=(await c.query('SELECT id,user_id,label,value_pence,balance_pence,expires_at,active FROM shop.test_gift_cards ORDER BY created_at DESC')).rows;
 const users=(await c.query('SELECT id,email FROM shop.local_users WHERE NOT blocked ORDER BY email')).rows;
 const stats=(await c.query(`SELECT count(*) FILTER(WHERE NOT restored)::int AS active_orders,
 COALESCE(sum(campaign_pence) FILTER(WHERE NOT restored),0)::text AS discounts,
 COALESCE(sum(points_spent) FILTER(WHERE NOT restored),0)::text AS points_spent,
 COALESCE(sum(gift_pence) FILTER(WHERE NOT restored),0)::text AS gift_spent FROM shop.order_marketing`)).rows[0];
 return {campaigns,cards,users,stats,mode:'test'};
}
export function localMarketing(pool){
 async function tx(actor,admin,fn){
  const c=await pool.connect();try{await c.query('BEGIN');
   const {rows:[u]}=await c.query('SELECT role,blocked FROM shop.local_users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
   if(!u||u.blocked||(admin&&u.role!=='admin'))throw fail(403,'forbidden');
   await c.query('SELECT pg_advisory_xact_lock(411000)');
   const r=await fn(c);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:(actor,admin)=>tx(actor,admin,c=>admin?adminReport(c):accountReport(c,actor)),
  change:(actor,b)=>tx(actor,true,async c=>{
   const d=b.data||{};let target='';
   if(b.action==='campaign_create'){
    if(!['coupon','automatic','flash','personal'].includes(d.kind)||!['fixed','percent'].includes(d.discount_type))throw fail(400,'invalid_campaign');
    const start=date(d.starts_at),end=date(d.ends_at);if(start>=end)throw fail(400,'invalid_date');
    const max=int(d.max_uses,1,1000000),per=int(d.per_user,1,max);
    const amount=int(d.amount,1,d.discount_type==='percent'?10000:10000000);
    const user=d.kind==='personal'?id(d.target_user):null;
    if(user&&!(await c.query('SELECT 1 FROM shop.local_users WHERE id=$1 AND NOT blocked',[user])).rowCount)throw fail(404,'user_not_found');
    target=randomUUID();const promo=d.kind==='coupon'?code(d.code):null;
    if(promo&&(await c.query('SELECT 1 FROM shop.marketing_campaigns WHERE code=$1',[promo])).rowCount)throw fail(409,'code_exists');
    await c.query('INSERT INTO shop.marketing_campaigns VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true)',[target,str(d.name,100),d.kind,promo,user,d.discount_type,amount,int(d.min_pence,0,1000000000),start,end,max,per]);
   }else if(b.action==='campaign_active'||b.action==='gift_active'){
    target=id(d.id);if(typeof d.active!=='boolean')throw fail(400,'invalid_active');
    const table=b.action==='campaign_active'?'marketing_campaigns':'test_gift_cards';
    if(!(await c.query('UPDATE shop.'+table+' SET active=$2 WHERE id=$1',[target,d.active])).rowCount)throw fail(404,'not_found');
   }else if(b.action==='gift_issue'){
    target=randomUUID();const user=id(d.userId),amount=int(d.value_pence,1,10000000),expiry=date(d.expires_at);
    if(Date.parse(expiry)<=Date.now())throw fail(400,'invalid_date');
    if(!(await c.query('SELECT 1 FROM shop.local_users WHERE id=$1 AND NOT blocked',[user])).rowCount)throw fail(404,'user_not_found');
    await c.query('INSERT INTO shop.test_gift_cards(id,user_id,label,value_pence,balance_pence,expires_at) VALUES($1,$2,$3,$4,$4,$5)',[target,user,str(d.label,100),amount,expiry]);
   }else throw fail(400,'invalid_action');
   await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'marketing.'+b.action,target]);
   return adminReport(c);
  })
 };
}
