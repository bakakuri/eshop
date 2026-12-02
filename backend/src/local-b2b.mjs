import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const id=v=>{if(!uuid(v))throw fail(400,'invalid_id');return v;};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max||v.includes('\0'))throw fail(400,'invalid_text');return v.trim();};
const int=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw fail(400,'invalid_number');return v;};
const date=v=>{if(typeof v!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v))||Date.parse(v)<=Date.now())throw fail(400,'invalid_expiry');return new Date(v).toISOString();};
const visible="p.status='active' AND p.currency='GBP' AND d.seller_id IS NULL AND jsonb_array_length(COALESCE(p.payload->'optionGroups','[]'::jsonb))=0";
async function catalog(c){
 return (await c.query("SELECT p.id,p.title,p.payload->>'image' AS image,t.min_qty,t.unit_pence::text FROM shop.b2b_tiers t JOIN shop.catalog_products p ON p.id=t.product_id JOIN shop.product_details d ON d.product_id=p.id WHERE t.active AND "+visible+" ORDER BY p.title,p.id,t.min_qty LIMIT 1000")).rows;
}
async function product(c,pid){
 const {rows:[p]}=await c.query("SELECT p.id,p.title FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id WHERE p.id=$1 AND "+visible,[str(pid,160)]);
 if(!p)throw fail(404,'wholesale_product_unavailable');return p;
}
async function tier(c,pid,qty){
 const p=await product(c,pid);
 const {rows:[t]}=await c.query('SELECT unit_pence::text FROM shop.b2b_tiers WHERE product_id=$1 AND active AND min_qty<=$2 ORDER BY min_qty DESC LIMIT 1',[p.id,qty]);
 if(!t)throw fail(409,'minimum_quantity');return {...p,unit:t.unit_pence};
}
async function membership(c,actor){
 return (await c.query("SELECT b.*,m.role,m.status AS membership_status FROM shop.b2b_members m JOIN shop.b2b_companies b ON b.id=m.company_id WHERE m.user_id=$1 AND m.status IN ('active','invited')",[actor])).rows[0]||null;
}
async function report(c,u,staff){
 if(staff){
  const companies=(await c.query('SELECT b.*,u.email AS owner_email FROM shop.b2b_companies b JOIN shop.local_users u ON u.id=b.owner_id ORDER BY b.created_at DESC')).rows;
  const rfqs=(await c.query('SELECT r.*,b.name AS company_name FROM shop.b2b_rfqs r JOIN shop.b2b_companies b ON b.id=r.company_id ORDER BY r.created_at DESC LIMIT 500')).rows;
  const tiers=(await c.query('SELECT t.*,p.title FROM shop.b2b_tiers t JOIN shop.catalog_products p ON p.id=t.product_id ORDER BY p.title,t.min_qty')).rows;
  const products=(await c.query('SELECT p.id,p.title FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id WHERE '+visible+' ORDER BY p.title,p.id')).rows;
  const purchases=(await c.query('SELECT r.*,b.name AS company_name FROM shop.b2b_purchase_requests r JOIN shop.b2b_companies b ON b.id=r.company_id ORDER BY r.created_at DESC LIMIT 500')).rows;
  return {companies,rfqs,tiers,products,purchases,mode:'local_procurement'};
 }
 const company=await membership(c,u.id);
 if(!company||company.membership_status!=='active'||company.status!=='approved')return {company,mode:'local_procurement'};
 const members=(await c.query('SELECT m.user_id,m.role,m.status,u.display_name AS name'+(company.role==='owner'?',u.email':'')+' FROM shop.b2b_members m JOIN shop.local_users u ON u.id=m.user_id WHERE m.company_id=$1 ORDER BY m.role,u.display_name',[company.id])).rows;
 const rfqs=(await c.query('SELECT * FROM shop.b2b_rfqs WHERE company_id=$1 ORDER BY created_at DESC LIMIT 200',[company.id])).rows;
 const purchases=(await c.query('SELECT * FROM shop.b2b_purchase_requests WHERE company_id=$1 ORDER BY created_at DESC LIMIT 200',[company.id])).rows;
 const events=(await c.query('SELECT action,target,created_at FROM shop.b2b_events WHERE company_id=$1 ORDER BY id DESC LIMIT 100',[company.id])).rows;
 return {company,members,rfqs,purchases,events,catalog:await catalog(c),mode:'local_procurement'};
}
async function audit(c,company,actor,action,target){await c.query('INSERT INTO shop.b2b_events(company_id,actor_id,action,target) VALUES($1,$2,$3,$4)',[company,actor,action,target]);}
export function localB2B(pool){
 async function tx(actor,staff,fn){
  const c=await pool.connect();try{await c.query('BEGIN');
   const {rows:[u]}=await c.query('SELECT id,role,blocked FROM shop.local_users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
   if(!u||u.blocked||(staff&&u.role!=='admin'))throw fail(403,'forbidden');
   await c.query('SELECT pg_advisory_xact_lock(413000)');
   const r=await fn(c,u);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:(actor,staff)=>tx(actor,staff,(c,u)=>report(c,u,staff)),
  quote:(actor,b)=>tx(actor,false,async(c,u)=>{
   const m=await membership(c,u.id);if(!m||m.status!=='approved'||m.membership_status!=='active')throw fail(403,'forbidden');
   const quantity=int(b.quantity,1,1000000),t=await tier(c,b.productId,quantity),total=BigInt(t.unit)*BigInt(quantity);
   if(total>1000000000000n)throw fail(400,'invalid_total');
   return {productId:t.id,quantity,unit_pence:t.unit,total_pence:String(total)};
  }),
  change:(actor,staff,b)=>tx(actor,staff,async(c,u)=>{
   const d=b.data||{};let companyId,target;
   if(staff){
    if(b.action==='tier_save'){
     const p=await product(c,d.productId),min=int(d.minQty,1,1000000),price=int(d.unitPence,0,100000000000);
     if(typeof d.active!=='boolean')throw fail(400,'invalid_active');
     await c.query('INSERT INTO shop.b2b_tiers VALUES($1,$2,$3,$4) ON CONFLICT(product_id,min_qty) DO UPDATE SET unit_pence=EXCLUDED.unit_pence,active=EXCLUDED.active',[p.id,min,price,d.active]);target=p.id;
    }else if(b.action==='company_review'||b.action==='budget_save'){
     companyId=id(d.companyId);const {rows:[m]}=await c.query('SELECT * FROM shop.b2b_companies WHERE id=$1 FOR UPDATE',[companyId]);if(!m)throw fail(404,'company_not_found');
     if(b.action==='budget_save'){
      const budget=int(d.budgetPence,0,1000000000000);if(BigInt(budget)<BigInt(m.committed_pence))throw fail(409,'budget_committed');
      await c.query('UPDATE shop.b2b_companies SET budget_pence=$2 WHERE id=$1',[companyId,budget]);
     }else{
      const transitions={pending:['approved','rejected'],approved:['suspended'],suspended:['approved'],rejected:[]};
      if(!transitions[m.status]?.includes(d.status))throw fail(409,'invalid_transition');
      await c.query('UPDATE shop.b2b_companies SET status=$2 WHERE id=$1',[companyId,d.status]);
     }target=companyId;
    }else if(b.action==='rfq_review'){
     const rid=id(d.rfqId),{rows:[r]}=await c.query('SELECT r.*,b.status AS company_status FROM shop.b2b_rfqs r JOIN shop.b2b_companies b ON b.id=r.company_id WHERE r.id=$1 FOR UPDATE OF r',[rid]);
     if(!r)throw fail(404,'rfq_not_found');if(r.status!=='pending'||r.company_status!=='approved')throw fail(409,'invalid_transition');
     if(d.status==='quoted'){
      await product(c,r.product_id);const price=int(d.unitPence,0,100000000000),expiry=date(d.expiresAt);
      if(BigInt(price)*BigInt(r.quantity)>1000000000000n)throw fail(400,'invalid_total');
      await c.query("UPDATE shop.b2b_rfqs SET status='quoted',unit_pence=$2,expires_at=$3 WHERE id=$1",[rid,price,expiry]);
     }else if(d.status==='rejected')await c.query("UPDATE shop.b2b_rfqs SET status='rejected' WHERE id=$1",[rid]);else throw fail(400,'invalid_status');
     companyId=r.company_id;target=rid;
    }else throw fail(400,'invalid_action');
    await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'b2b.'+b.action,target]);
   }else{
    const m=await membership(c,actor);
    if(b.action==='company_create'){
     if(m)throw fail(409,'membership_exists');companyId=randomUUID();target=companyId;
     await c.query('INSERT INTO shop.b2b_companies(id,name,owner_id) VALUES($1,$2,$3)',[companyId,str(d.name,120),actor]);
     await c.query("INSERT INTO shop.b2b_members VALUES($1,$2,'owner','active')",[companyId,actor]);
    }else if(b.action==='invite_accept'||b.action==='invite_decline'){
     if(!m||m.membership_status!=='invited')throw fail(404,'invite_not_found');companyId=m.id;target=actor;
     if(b.action==='invite_accept'&&m.status!=='approved')throw fail(409,'company_unavailable');
     await c.query('UPDATE shop.b2b_members SET status=$3 WHERE company_id=$1 AND user_id=$2',[companyId,actor,b.action==='invite_accept'?'active':'revoked']);
    }else{
     if(!m||m.membership_status!=='active'||m.status!=='approved')throw fail(403,'forbidden');
     companyId=m.id;const owner=m.role==='owner',buyer=owner||m.role==='buyer',approver=owner||m.role==='approver';
     if(b.action==='member_invite'||b.action==='member_update'){
      if(!owner)throw fail(403,'forbidden');
      if(!['buyer','approver','viewer'].includes(d.role))throw fail(400,'invalid_role');
      if(b.action==='member_invite'){
       const {rows:[u]}=await c.query('SELECT id FROM shop.local_users WHERE email=$1 AND NOT blocked',[str(d.email,254).toLowerCase()]);
       if(!u)throw fail(404,'account_unavailable');target=u.id;
       if((await c.query("SELECT 1 FROM shop.b2b_members WHERE user_id=$1 AND status IN ('active','invited')",[target])).rowCount)throw fail(409,'membership_exists');
       await c.query("INSERT INTO shop.b2b_members VALUES($1,$2,$3,'invited') ON CONFLICT(company_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='invited'",[companyId,target,d.role]);
      }else{
       target=id(d.userId);if(!['active','revoked','invited'].includes(d.status))throw fail(400,'invalid_status');
       // Owner cannot activate an invitation without the recipient's consent.
       if(!(await c.query("UPDATE shop.b2b_members SET role=$3,status=$4 WHERE company_id=$1 AND user_id=$2 AND role<>'owner' AND status<>'revoked' AND ($4='revoked' OR status=$4)",[companyId,target,d.role,d.status])).rowCount)throw fail(404,'member_not_found');
      }
     }else if(b.action==='rfq_create'){
      if(!buyer)throw fail(403,'forbidden');const p=await product(c,d.productId),qty=int(d.quantity,1,1000000);target=randomUUID();
      const note=typeof d.note==='string'?d.note.trim():'';if(note.length>1000||note.includes('\0'))throw fail(400,'invalid_note');
      await c.query('INSERT INTO shop.b2b_rfqs(id,company_id,requester_id,product_id,title,quantity,note) VALUES($1,$2,$3,$4,$5,$6,$7)',[target,companyId,actor,p.id,p.title,qty,note]);
     }else if(b.action==='purchase_create'){
      if(!buyer)throw fail(403,'forbidden');
      const rid=id(d.requestId),rfqId=d.rfqId?id(d.rfqId):null;
      const {rows:[old]}=await c.query('SELECT * FROM shop.b2b_purchase_requests WHERE requester_id=$1 AND request_id=$2',[actor,rid]);
      if(old){if(old.company_id!==companyId||old.rfq_id!==rfqId||(!rfqId&&(old.product_id!==d.productId||old.quantity!==d.quantity))||String(old.total_pence)!==String(d.expectedTotal))throw fail(409,'request_conflict');return report(c,u,staff);}
      let p,quantity,unit;
      if(rfqId){
       const {rows:[r]}=await c.query("SELECT * FROM shop.b2b_rfqs WHERE id=$1 AND company_id=$2 AND status='quoted' AND expires_at>now() FOR UPDATE",[rfqId,companyId]);
       if(!r)throw fail(409,'quote_unavailable');p=await product(c,r.product_id);quantity=r.quantity;unit=r.unit_pence;
      }else{quantity=int(d.quantity,1,1000000);p=await tier(c,d.productId,quantity);unit=p.unit;}
      const total=BigInt(unit)*BigInt(quantity);if(total>1000000000000n||String(total)!==String(d.expectedTotal))throw fail(409,'price_changed');
      target=randomUUID();await c.query('INSERT INTO shop.b2b_purchase_requests(id,company_id,requester_id,request_id,rfq_id,product_id,title,quantity,unit_pence,total_pence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[target,companyId,actor,rid,rfqId,p.id,p.title,quantity,unit,String(total)]);
      if(rfqId)await c.query("UPDATE shop.b2b_rfqs SET status='converted' WHERE id=$1",[rfqId]);
     }else if(b.action==='purchase_review'||b.action==='purchase_cancel'){
      target=id(d.purchaseId);const {rows:[r]}=await c.query('SELECT * FROM shop.b2b_purchase_requests WHERE id=$1 AND company_id=$2 FOR UPDATE',[target,companyId]);if(!r)throw fail(404,'purchase_not_found');
      if(b.action==='purchase_review'){
       if(!approver||r.requester_id===actor)throw fail(403,'independent_approval_required');
       if(!['approved','rejected'].includes(d.status)||r.status!=='pending')throw fail(409,'invalid_transition');
       if(d.status==='approved'){
        await product(c,r.product_id);
        if(r.rfq_id&&!(await c.query('SELECT 1 FROM shop.b2b_rfqs WHERE id=$1 AND expires_at>now()',[r.rfq_id])).rowCount)throw fail(409,'quote_expired');
        if(!(await c.query('UPDATE shop.b2b_companies SET committed_pence=committed_pence+$2 WHERE id=$1 AND committed_pence+$2<=budget_pence',[companyId,r.total_pence])).rowCount)throw fail(409,'budget_exceeded');
       }
       await c.query('UPDATE shop.b2b_purchase_requests SET status=$2,reviewed_by=$3 WHERE id=$1',[target,d.status,actor]);
      }else{
       if(!owner&&!(r.requester_id===actor&&r.status==='pending'))throw fail(403,'forbidden');
       if(!['pending','approved'].includes(r.status))throw fail(409,'invalid_transition');
       if(r.status==='approved')await c.query('UPDATE shop.b2b_companies SET committed_pence=committed_pence-$2 WHERE id=$1',[companyId,r.total_pence]);
       await c.query("UPDATE shop.b2b_purchase_requests SET status='cancelled' WHERE id=$1",[target]);
      }
     }else throw fail(400,'invalid_action');
    }
   }
   if(companyId)await audit(c,companyId,actor,b.action,target);
   return report(c,u,staff);
  })
 };
}
