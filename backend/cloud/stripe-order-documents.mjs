import {actorTxn} from './purchase-chats.mjs';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fail=(status,code)=>Object.assign(Error(code),{status});
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const minor=(x,max=99999999)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const formatMinor=x=>new Intl.NumberFormat('ka-GE',{style:'currency',currency:'GEL'}).format(x/100);
const formatDate=x=>new Intl.DateTimeFormat('ka-GE',{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Tbilisi'}).format(new Date(x));
const row=(label,x,cls='')=>`<tr${cls?' class="'+cls+'"':''}><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(formatMinor(x))}</td></tr>`;

export const stripeOrderDocumentHeaders = Object.freeze({
 'Content-Type':'text/html; charset=utf-8',
 'Cache-Control':'private, no-store, max-age=0',
 'Vary':'Cookie',
 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox",
 'Cross-Origin-Resource-Policy':'same-origin',
 'Referrer-Policy':'no-referrer',
 'X-Frame-Options':'DENY',
 'X-Content-Type-Options':'nosniff',
 'X-Robots-Tag':'noindex, nofollow, noarchive'
});

export function renderStripeOrderDocument(d,expected) {
 const valid=UUID.test(expected)&&d?.id===expected.toLowerCase()&&d.mode==='sandbox'&&d.currency==='GEL'
  &&['checkout','order'].includes(d.scope)&&minor(d.capturedMinor)&&d.capturedMinor>0
  &&minor(d.refundedMinor,d.capturedMinor)&&typeof d.paidAt==='string'&&Number.isFinite(Date.parse(d.paidAt))
  &&Array.isArray(d.orders)&&d.orders.length>=1&&d.orders.length<=10
  &&(d.scope!=='order'||d.orders.length===1)
  &&d.orders.every(o=>minor(o.capturedMinor)&&o.capturedMinor>0&&minor(o.refundedMinor,o.capturedMinor)
   &&Array.isArray(o.items)&&o.items.length>=1&&o.items.length<=10
   &&o.items.every(x=>typeof x.title==='string'&&x.title.length>=1&&[...x.title].length<=200
    &&minor(x.quantity,99)&&x.quantity>=1&&minor(x.unitMinor)));
 if(!valid||d.orders.reduce((s,o)=>s+o.capturedMinor,0)!==d.capturedMinor
    ||d.orders.reduce((s,o)=>s+o.refundedMinor,0)!==d.refundedMinor)
  throw fail(503,'stripe_order_document_unavailable');
 const group=d.orders.length>1;
 const orderTotal=d.capturedMinor-d.refundedMinor;
 const rows=d.orders.map((o,i)=>`<section>${group?`<h2>შეკვეთის ნაწილი №${i+1}</h2>`:''}
 <table><caption>ნივთები</caption><thead><tr><th scope="col">დასახელება</th><th scope="col">რაოდენობა</th><th scope="col">ერთეულის ფასი</th></tr></thead>
 <tbody>${o.items.map(x=>`<tr><th scope="row">${escapeHtml(x.title)}</th><td>${x.quantity}</td><td>${escapeHtml(formatMinor(x.unitMinor))}</td></tr>`).join('')}</tbody></table>
 ${group?`<table class="mini"><tbody>${row('დადასტურებული ოდენობა',o.capturedMinor)}${row('დადასტურებული დაბრუნება',o.refundedMinor)}</tbody></table>`:''}</section>`).join('');
 return `<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>EasyShop · გადახდის ჩანაწერი</title>
 <style>
 :root{font:16px/1.5 system-ui,sans-serif;color:#211635;background:#fcf9ff}*{box-sizing:border-box}
 body{max-width:52rem;margin:auto;padding:clamp(.65rem,4vw,2rem)}main{background:white;border:1px solid #d5c9e8;border-radius:1rem;padding:clamp(.65rem,4vw,2rem)}
 header{border-bottom:2px solid #5b3597;padding-bottom:.8rem}h1{font-size:clamp(1.2rem,4vw,1.8rem);margin:.35rem 0}h2{font-size:1.04rem}p{margin:.5rem 0}.notice{background:#fff1b7;border-radius:.5rem;padding:.75rem}
 .id{overflow-wrap:anywhere;font-size:.85rem}section{margin:1rem 0}table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:left}
 caption{text-align:left;font-weight:bold;margin:.25rem 0}th,td{padding:.35rem;border-bottom:1px solid #ddd0eb;overflow-wrap:anywhere}table td{text-align:right;font-variant-numeric:tabular-nums}table:not(.totals):not(.mini) th:first-child{width:49%}
 table:not(.totals):not(.mini) thead th:not(:first-child){text-align:right}.totals th{width:66%}.net{color:#442376;font-weight:bold}.hint{font-size:.86rem}
 @media print{:root,main{background:#fff;color:#000}body{max-width:none;padding:0}main{border:0;padding:0}tr{break-inside:avoid}.hint{display:none}}
 </style><main><header><strong>EasyShop · Stripe Sandbox</strong><h1>გადახდის ჩანაწერი</h1>
 <p class="id">EasyShop-ის ${d.scope==='checkout'?'შეკვეთა':'შეკვეთის ნაწილი'}: ${d.id}</p><p>დადასტურების დრო (თბილისი): ${escapeHtml(formatDate(d.paidAt))}</p></header>
 <p class="notice"><strong>სატესტო დოკუმენტი.</strong> რეალური თანხა არ ჩამოჭრილა. ეს არ არის Stripe-ის ოფიციალური ქვითარი ან საგადასახადო ინვოისი.</p>
 ${rows}<table class="totals"><caption>Stripe Sandbox-ში დადასტურებული ჯამები</caption><tbody>
 ${row('დადასტურებული გადახდა',d.capturedMinor)}${row('დადასტურებული დაბრუნება',d.refundedMinor)}${row('დაბრუნების შემდეგ',orderTotal,'net')}
 </tbody></table><p class="hint">დასაბეჭდად გამოიყენე ბრაუზერის მენიუ „ბეჭდვა“.</p></main></html>`;
}

export async function stripeOrderDocument(pool,user,orderId) {
 if(typeof user?.id!=='string'||!UUID.test(user.id))throw fail(401,'unauthorized');
 if(typeof orderId!=='string'||!UUID.test(orderId))throw fail(400,'invalid_order_document');
 const d=await actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('statement_timeout','3000',true)",[user.id]);
  return (await c.query('SELECT shop.stripe_order_document($1) AS doc',[orderId])).rows[0]?.doc;
 });
 if(!d)throw fail(404,'stripe_order_document_not_found');
 return renderStripeOrderDocument(d,orderId);
}
