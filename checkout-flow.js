(()=>{
'use strict';
const api=window.ShopEasyStudio,root=document.getElementById('app');
if(!api||!root||!window.ShopEasyPublicStore)return;
const endpoint='/api/v1/account/purchase-chats',storage='se_checkout_intent_v1',safe=api.safe;
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const money=(n,c)=>api.pound(n/100,c);
const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
let draft=null,context=null,lastActor=null;
function cleanIntent(x){
 const rows=Array.isArray(x?.items)?x.items:x?.productId?[x]:[];
 if(!rows.length||rows.length>10||rows.some(l=>!slug(l?.productId)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>1000000||!Array.isArray(l.options)||l.options.length>20||
  l.options.some(v=>!Array.isArray(v)||v.length!==2||v.some(y=>typeof y!=='string'||!y.length||y.length>80))))return null;
 return rows.map(({productId,quantity,options})=>({productId,quantity,options:options.map(v=>v.slice())}));
}
function save(){
 try{if(draft)sessionStorage.setItem(storage,JSON.stringify(draft));else sessionStorage.removeItem(storage);}catch{}
}
function read(){
 if(!draft){
  try{draft=JSON.parse(sessionStorage.getItem(storage)||'null');}catch{}
 }
 if(!draft||!cleanIntent(draft)||!Number.isFinite(draft.at)||Date.now()-draft.at<0||Date.now()-draft.at>20*60_000)return null;
 if(draft.actor&&draft.actor!==api.state.localUserId)return null;
 return draft;
}
function stop(){context?.controller.abort();context=null;}
function begin(intent,back='cart'){
 const items=cleanIntent(intent);
 if(!items){api.toast('გადაამოწმე არჩეული პროდუქტი და რაოდენობა.');return;}
 const campaign=items.length===1?window.ShopEasyGrowth?.campaign?.(items[0].productId):null;
 stop();draft={items,at:Date.now(),back:back==='detail'?'detail':'cart',actor:api.state.localUserId||null,...(uuid(campaign)?{campaign}:{})};save();
 api.go('checkout');
}
function resumeAfterLogin(){
 const d=read();
 if(!d?.resume)return false;
 d.actor=api.state.localUserId||null;d.resume=false;d.at=Date.now();save();api.go('checkout');return true;
}
const current=c=>context===c&&route()==='checkout'&&c.actor===(api.state.localUserId||null);
const errText=e=>({
 unauthorized:'გასაგრძელებლად შედი ანგარიშში.',
 purchase_checkout_price_changed:'ფასი ან ვარიანტი შეიცვალა. გადაამოწმე ახალი მონაცემები და თავიდან დაადასტურე.',
 purchase_checkout_demo_only:'ეს სატესტო პროდუქტია. შეგიძლია მხოლოდ გადახდის სიმულაცია სცადო.',
 purchase_chat_stock_limit:'ამ რაოდენობისთვის მარაგი საკმარისი აღარ არის.',
 purchase_chat_seller_unavailable:'მაღაზია ამჟამად ვერ იღებს შეკვეთას.',
 purchase_chat_product_unavailable:'პროდუქტი აღარ არის ხელმისაწვდომი.',
 purchase_chat_invalid_selection:'არჩეული ვარიანტი აღარ არის ხელმისაწვდომი.',
 purchase_chat_mixed_sellers:'ცალ-ცალკე გააფორმე სხვადასხვა მაღაზიის ნივთები.',
 purchase_chat_mixed_currencies:'ერთ შეკვეთაში მხოლოდ ერთი ვალუტა გამოიყენება.',
 try_again_later:'დაელოდე ცოტა ხანს და სცადე ხელახლა.'
})[e]||'ვერ შესრულდა. სცადე ხელახლა.';
async function request(body,signal){
 const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const doc=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(doc.error||'request_failed');
 return doc;
}
function localPreview(d){
 const lines=d.items.map(l=>{
  const p=api.state.items.find(x=>x.id===l.productId);if(!p)return null;
  const r=window.ShopVariants.resolve(p,Object.fromEntries(l.options));
  return {id:p.id,title:p.title,image:r.images[0]||p.image,sku:p.sku,quantity:l.quantity,unitMinor:Math.round(r.price*100),
   selected:l.options.map(([groupId,valueId])=>({label:p.optionGroups?.find(x=>x.id===groupId)?.label||groupId,valueId})),currency:p.currency};
 }).filter(Boolean);
 if(lines.length!==d.items.length)return null;
 const currency=lines[0].currency;if(!['GEL','EUR','GBP','USD'].includes(currency)||lines.some(l=>l.currency!==currency))return null;
 return {lines,currency,totalMinor:lines.reduce((sum,l)=>sum+l.quantity*l.unitMinor,0)};
}
async function preview(c){
 if(c.loading||!c.actor||!current(c))return;
 c.loading=true;c.error='';const timeout=AbortSignal.timeout(10000);
 try{
  const d=await request({action:'checkout_preview',items:c.d.items},AbortSignal.any([c.controller.signal,timeout]));
  if(!current(c))return;
  if(!Array.isArray(d.lines)||d.lines.length!==c.d.items.length||!Number.isSafeInteger(d.totalMinor)||!['GEL','EUR','GBP','USD'].includes(d.currency)||!/^[a-f0-9]{64}$/.test(d.token||''))throw Error('request_failed');
  c.quote=d;
 }catch(e){if(current(c)&&e.name!=='AbortError')c.error=e.message;}
 finally{c.loading=false;if(current(c))api.render();}
}
function image(src){
 const value=typeof src==='string'?src.replace(/^\/?assets\/img\//,''):'';
 return /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(value)?'<img alt="" loading="lazy" decoding="async" src="/assets/img/'+safe(value)+'">':'';
}
const action=(text,id,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-checkout-action="'+id+'">'+text+'</button>';
function fill(){
 const heading=api.referenceCompactHeading('შეკვეთის გაფორმება','cart');
 const shell=body=>'<main class="screen has-nav se-real-checkout">'+heading+body+'</main>';
 if(window.ShopEasyAccountLoading)return shell('<p class="se-co-note" role="status">ანგარიში მოწმდება…</p>');
 let d=read();
 if(!d){
  const selection=api.checkoutFromCart(),items=cleanIntent(selection);
  if(!items)return shell('<section class="se-co-card"><h2>შეკვეთისთვის ნივთი აირჩიე</h2><p>მონიშნე ერთი მაღაზიის ნივთები კალათაში, ან გახსენი პროდუქტი.</p><a class="btn btn-white" href="#/cart">კალათაში დაბრუნება</a></section>');
  draft=d={items,at:Date.now(),back:'cart',actor:api.state.localUserId||null};save();
 }
 const actor=api.state.localUserId||null;
 if(context?.d!==d||context?.actor!==actor){
  stop();const c=context={d,actor,loading:false,busy:false,error:'',notice:'',quote:null,controller:new AbortController()};
  if(actor)queueMicrotask(()=>void preview(c));
 }
 const c=context,q=c.quote||localPreview(d),checked=c.quote;
 const fallback=d.back==='detail'&&d.items.length===1?'#/detail?id='+encodeURIComponent(d.items[0].productId):'#/cart';
 const lines=q?'<ul class="se-co-lines">'+q.lines.map(l=>'<li>'+image(l.image)+'<div><strong>'+safe(l.title)+'</strong>'+
   (l.selected?.length?'<small>'+safe(l.selected.map(x=>x.label+': '+x.valueId).join(' · '))+'</small>':'')+
   '<small>'+l.quantity+' ცალი · '+safe(money(l.unitMinor,q.currency))+' ერთეული</small></div><b>'+safe(money(l.unitMinor*l.quantity,q.currency))+'</b></li>').join('')+'</ul>':'';
 const demoAmount=q?.currency==='GEL'&&Number.isInteger(q.totalMinor)&&q.totalMinor>=1&&q.totalMinor<=10000000?'&amount='+q.totalMinor:'';
 const demoLink='<a class="btn btn-white" href="#/demo-payment?from=checkout'+demoAmount+'">სატესტო გადახდის ცდა</a>';
 return shell('<div class="se-co-layout"><section class="se-co-card se-co-items"><h2>შენი ნივთები</h2>'+lines+
  (!q?'<p role="status">'+(stateLoading()?'იტვირთება…':'ნივთების წინასწარი სია მიუწვდომელია.')+'</p>':'')+
  '<a href="'+fallback+'">არჩევანის შეცვლა</a></section>'+
  '<section class="se-co-card se-co-summary"><h2>შეკვეთის შეჯამება</h2>'+
  (q?'<div class="se-co-total"><span>ნივთების ჯამი</span><strong>'+safe(money(q.totalMinor,q.currency))+'</strong></div>':'')+
  '<p>მიწოდების ღირებულებასა და ვადას მაღაზია დაადასტურებს. შეკვეთის გაგზავნისას თანხა არ ჩამოგეჭრება.</p>'+
  (c.notice?'<p class="se-co-note" role="status">'+safe(c.notice)+'</p>':'')+
  (c.error?'<p class="se-co-note" role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):!actor?action('შესვლა და გაგრძელება','login',true):
   !checked?'<p role="status">ფასი და მარაგი მოწმდება…</p>':checked.demoOnly?'<p class="se-co-note">ეს სატესტო პროდუქტია და რეალურ შეკვეთად არ იგზავნება.</p>':
   !checked.orderable?'<p class="se-co-note">არჩეული რაოდენობა მარაგში აღარ არის.</p>':action('შეკვეთის მოთხოვნის გაგზავნა','submit',true))+
  '</section><section class="se-co-card se-co-demo"><span>DEMO · რეალური თანხის გარეშე</span><h2>გადახდის სიმულაცია</h2><p>სატესტო გადახდა შეკვეთას არ ქმნის და არც გადახდილად მონიშნავს. ბარათი არ გჭირდება.</p>'+demoLink+'</section></div>');
}
const stateLoading=()=>api.state.catalogStatus==='loading';
async function submit(c,button){
 if(!current(c)||c.busy||!c.actor||!c.quote?.orderable||c.quote.demoOnly)return;
 c.busy=true;button.disabled=true;
 try{
  const expected=c.quote.token,items=c.d.items;
  const body=items.length>1?{action:'open_group',items,expected,termsVersion:2}:
   {action:'open',...items[0],expected,termsVersion:2,...(uuid(c.d.campaign)?{campaign:c.d.campaign}:{})};
  const result=await request(body,AbortSignal.any([c.controller.signal,AbortSignal.timeout(12000)]));
  if(!current(c))return;
  if(!uuid(result.thread?.id))throw Error('request_failed');
  draft=null;save();window.ShopEasyGrowth?.clearReminder();api.purchaseWorklistChanged?.();
  api.go('purchase-chat?id='+result.thread.id);api.toast('შეკვეთის მოთხოვნა გაიგზავნა');
 }catch(e){
  if(current(c)){
   if(e.message==='purchase_checkout_price_changed'){c.quote=null;c.notice=errText(e.message);void preview(c);api.render();}
   else {c.error=e.message;api.render();}
  }
 }finally{c.busy=false;if(button.isConnected)button.disabled=false;}
}
api.views.checkout=fill;
window.ShopEasyCheckout={begin,resumeAfterLogin};
root.addEventListener('click',e=>{
 const button=e.target.closest('[data-checkout-action],[data-act^="checkout-product:"],[data-act="checkout-selected"]');if(!button)return;
 e.preventDefault();e.stopPropagation();
 if(button.dataset.act?.startsWith('checkout-product:')){begin(api.checkoutFromCard(button.dataset.act.slice('checkout-product:'.length)),'detail');return;}
 if(button.dataset.act==='checkout-selected'){begin(api.checkoutFromCart(),'cart');return;}
 const c=context;if(!c||!current(c))return;
 if(button.dataset.checkoutAction==='login'){
  c.d.resume=true;save();api.go('login');
 }else if(button.dataset.checkoutAction==='retry'){
  c.quote=null;void preview(c);api.render();
 }else if(button.dataset.checkoutAction==='submit')void submit(c,button);
});
window.addEventListener('hashchange',()=>{if(route()!=='checkout')stop();});
window.addEventListener('eshop-account-changed',()=>{
 const next=api.state.localUserId||null;
 if((lastActor&&lastActor!==next)||(draft?.actor&&draft.actor!==next)){draft=null;save();}
 lastActor=next;stop();
});
})();
