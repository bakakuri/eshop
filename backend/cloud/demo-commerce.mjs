import {createHash} from 'node:crypto';
import {actorTxn,inquiryLine,normalizeInquiryOptions} from './purchase-chats.mjs';

const fail=(status,code)=>Object.assign(Error(code),{status});
const invalid=()=>fail(400,'demo_commerce_invalid');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const safeText=(x,max)=>typeof x==='string'&&x.trim()&&[...x.trim()].length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x)?x.trim():null;
const hasOnly=(x,keys)=>Object.keys(x).every(k=>keys.includes(k));
const roles=['buyer','seller','admin'];
const cities=new Map([['tbilisi','თბილისი'],['kutaisi','ქუთაისი'],['batumi','ბათუმი']]);
const amount=v=>Number.isSafeInteger(v)&&v>=1&&v<=10000000;
const rateSql=`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
 VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
 ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
 WHERE shop.public_auth_rate_limits.attempts<$2 RETURNING attempts`;
const errors={unauthorized:401,forbidden:403,not_found:404,invalid:400,conflict:409,stock:409,unavailable:409,expired:409,limit:429,pending:409,store_unavailable:409,stock_unavailable:409,tracking_required:400,return_pending:409,price_changed:409,return_quote_changed:409,legacy_amount_refund:409};

export function parseDemoCheckout(body){
 const fields=['action','items','delivery','city','coupon','useCredit'];
 if(!hasOnly(body,body.action==='create'?[...fields,'id','expected','outcome']:fields)||
   !Array.isArray(body.items)||body.items.length<1||body.items.length>10||
   !['pickup','courier'].includes(body.delivery)||
   !(body.delivery==='pickup'?(body.city==null||body.city===''):cities.has(body.city))||
   !(body.coupon==null||['','DEMO5'].includes(body.coupon))||typeof body.useCredit!=='boolean')throw invalid();
 if(body.action==='create'&&(!uuid(body.id)||!token(body.expected)||!['approve','decline','delay'].includes(body.outcome)))throw invalid();
 const unique=new Set();
 const rows=body.items.map(x=>{
  if(!x||typeof x!=='object'||Array.isArray(x)||!hasOnly(x,['productId','quantity','options'])||
   typeof x.productId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x.productId)||
   !Number.isInteger(x.quantity)||x.quantity<1||x.quantity>99)throw invalid();
  const options=normalizeInquiryOptions(x.options??[]).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const key=JSON.stringify([x.productId,options]);
  if(unique.has(key))throw invalid();unique.add(key);
  return {productId:x.productId,quantity:x.quantity,options};
 });
 return {rows,delivery:body.delivery,city:body.city||'',coupon:body.coupon||'',useCredit:body.useCredit};
}
async function quote(c,parts){
 const {rows,delivery,city,coupon,useCredit}=parts,items=[],stock=new Map();
 let storeId;
 function reserve(key,available,quantity){
  if(!Number.isSafeInteger(available)||available<0)throw fail(409,'demo_commerce_stock');
  const present=stock.get(key);
  stock.set(key,{key,available:Math.min(available,present?.available??available),quantity:quantity+(present?.quantity||0)});
 }
 for(const item of rows){
  const {row,snapshot:p}=await inquiryLine(c,item);
  if(p.currency!=='GEL')throw fail(409,'demo_commerce_currency');
  if(storeId&&storeId!==row.store_id)throw fail(409,'demo_commerce_mixed_sellers');
  storeId=row.store_id;
  if(p.quantity>p.availableStock)throw fail(409,'demo_commerce_stock');
  reserve('product:'+p.id,Number(row.available_stock),p.quantity);
  if(p.variantId)reserve('variant:'+p.variantId,p.availableStock,p.quantity);
  items.push({id:p.id,itemId:p.itemId,variantId:p.variantId,title:p.title,sku:p.sku,image:p.image,quantity:p.quantity,
   unitMinor:Math.round(p.price*100),selected:p.selected,...(p.details?{details:{color:p.details.color,size:p.details.size,weight:p.details.weight,weightGrams:p.details.weightGrams}}:{})});
 }
 for(const s of stock.values())if(s.quantity>s.available)throw fail(409,'demo_commerce_stock');
 const subtotalMinor=items.reduce((sum,p)=>sum+p.unitMinor*p.quantity,0),shippingMinor=delivery==='pickup'?0:500;
 if(!amount(subtotalMinor))throw invalid();
 const discountMinor=coupon?Math.floor(subtotalMinor*5/100):0;
 const creditMinor=useCredit?Math.min(300,Math.max(0,subtotalMinor-discountMinor-1)):0;
 const totalMinor=subtotalMinor+shippingMinor-discountMinor-creditMinor;
 if(!amount(totalMinor))throw invalid();
 const [minDays,maxDays]=delivery==='pickup'?[0,1]:city==='tbilisi'?[1,2]:[2,3];
 const quoteKey=hash([storeId,items.map(p=>[p.itemId,p.variantId,p.quantity,p.unitMinor]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0),delivery,city,coupon,subtotalMinor,shippingMinor,discountMinor,creditMinor,totalMinor,minDays,maxDays]);
 return {items,storeId,currency:'GEL',subtotalMinor,shippingMinor,discountMinor,creditMinor,totalMinor,delivery,city:cities.get(city)||'',coupon,minDays,maxDays,
  stock:[...stock.values()],token:quoteKey};
}

function normalizeAction(body){
 const {action,id}=body;
 if(!uuid(id))throw invalid();
 const role=body.role;
 if(role!==undefined&&!roles.includes(role))throw invalid();
 if(['pay','cancel','settle_seller','confirm_receipt'].includes(action)&&hasOnly(body,['action','id']))return {action,id,data:{}};
 if(action==='message'&&hasOnly(body,['action','id','text','role'])&&safeText(body.text,1000))return {action,id,data:{text:body.text.trim(),role}};
 if(action==='fulfill'&&hasOnly(body,['action','id','status','tracking','role'])&&['preparing','shipped','delivered'].includes(body.status)&&
   (body.tracking==null||body.tracking===''||typeof body.tracking==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$/.test(body.tracking)))
  return {action,id,data:{status:body.status,tracking:body.tracking||'',role}};
 if(action==='adjudicate_dispute'&&hasOnly(body,['action','id','reason','decision'])&&
   ['continue','full_refund'].includes(body.decision)&&safeText(body.reason,500)&&body.reason.trim().length>=3)
  return {action,id,data:{reason:body.reason.trim(),decision:body.decision}};
 if(['dispute','resolve_dispute'].includes(action)&&hasOnly(body,['action','id','reason'])&&safeText(body.reason,500))
  return {action,id,data:{reason:body.reason.trim()}};
 if(action==='return_quote'||action==='return_lines'){
  const quoteOnly=action==='return_quote';
  if(!hasOnly(body,quoteOnly?['action','id','lines']:['action','id','lines','expected','reason'])||
   !Array.isArray(body.lines)||body.lines.length<1||body.lines.length>10||
   !quoteOnly&&(!safeText(body.reason,500)||body.reason.trim().length<3||typeof body.expected!=='string'||!/^[a-f0-9]{32}$/.test(body.expected)))throw invalid();
  const used=new Set();
  const lines=body.lines.map(l=>{
   if(!l||typeof l!=='object'||Array.isArray(l)||!hasOnly(l,['line','quantity'])||!Number.isInteger(l.line)||l.line<0||l.line>9||
    !Number.isInteger(l.quantity)||l.quantity<1||l.quantity>99||used.has(l.line))throw invalid();
   used.add(l.line);return {line:l.line,quantity:l.quantity};
  }).sort((a,b)=>a.line-b.line);
  return {action,id,data:{lines,...(!quoteOnly?{expected:body.expected,reason:body.reason.trim()}:{})}};
 }
 if(action==='refund'&&hasOnly(body,['action','id','returnId','decision','reason'])&&uuid(body.returnId)&&['approved','rejected'].includes(body.decision)&&safeText(body.reason,500))
  return {action,id,data:{id:body.returnId,decision:body.decision,reason:body.reason.trim()}};
 throw invalid();
}
const resultOf=async(c,action,id,data)=>(await c.query('SELECT shop.demo_commerce_settlement($1,$2,$3::jsonb) AS result',[action,id,JSON.stringify(data)])).rows[0]?.result;
const unwrap=r=>{
 if(r?.error)throw fail(Object.hasOwn(errors,r.error)?errors[r.error]:409,'demo_commerce_'+r.error);
 if(!r||r.mode!=='demo')throw fail(503,'demo_commerce_unavailable');
 return r;
};

export async function demoCommerce(pool,user,query,body=null){
 if(!uuid(user?.id))throw fail(401,'demo_commerce_unauthorized');
 const role=query.get('role'),id=query.get('id'),before=query.get('before'),beforeId=query.get('beforeId');
 if(role!==null&&!roles.includes(role)||id!==null&&!uuid(id)||
  (before!==null||beforeId!==null)&&(!roles.includes(role)||!uuid(beforeId)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(before||'')||!Number.isFinite(Date.parse(before))))throw invalid();
 if(body!==null&&(!body||typeof body!=='object'||Array.isArray(body)))throw invalid();
 if(body&&[...query.keys()].length)throw invalid();
 const category=body&&['quote','create'].includes(body.action)?body.action:body?.action==='return_quote'?'quote':body?'write':'read';
 const rate=category==='read'?60:category==='quote'?24:category==='create'?12:30;
 if(!(await pool.query(rateSql,[hash(['demo-commerce',category,user.id]),rate])).rowCount)throw fail(429,'try_again_later');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('lock_timeout','3000',true)",[user.id]);
  if(!body)return unwrap(await resultOf(c,id?'get':'list',id,{role:role||'buyer',before,beforeId}));
  if(['quote','create'].includes(body.action)){
   const selection=parseDemoCheckout(body);
   if(body.action==='create'){
    const prior=await resultOf(c,'get',body.id,{role:'buyer'});
    if(prior?.mode==='demo')return prior;
    if(prior?.error!=='not_found')return unwrap(prior);
   }
   const q=await quote(c,selection);
   if(body.action==='quote'){const {stock,...publicQuote}=q;return {mode:'demo',quote:publicQuote};}
   if(q.token!==body.expected)throw fail(409,'demo_commerce_price_changed');
   return unwrap(await resultOf(c,'create',body.id,{...q,outcome:body.outcome}));
  }
  const normalized=normalizeAction(body);
  return unwrap(await resultOf(c,normalized.action,normalized.id,normalized.data));
 });
}
