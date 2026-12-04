(()=>{
'use strict';
const api=window.ShopEasyStudio,root=document.getElementById('app');
if(!api||!root||!window.ShopEasyPublicStore)return;
const endpoint='/api/v1/account/purchase-chats',storage='se_checkout_intent_v1',safe=api.safe;
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const money=(n,c)=>api.pound(n/100,c);
const demoRoute='checkout-card';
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
 api.go(eligibleDemo(localPreview(draft))?demoRoute:'checkout');
}
function resumeAfterLogin(){
 const d=read();
 if(!d?.resume)return false;
 const next=d.resume===demoRoute?demoRoute:'checkout';
 d.actor=api.state.localUserId||null;d.resume=false;d.at=Date.now();save();api.go(next);return true;
}
const current=c=>context===c&&['checkout',demoRoute].includes(route())&&c.actor===(api.state.localUserId||null);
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
async function request(body,signal,url=endpoint){
 const res=await fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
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
function checkoutContext(d){
 const actor=api.state.localUserId||null;
 if(context?.d!==d||context?.actor!==actor){
  stop();const c=context={d,actor,loading:false,busy:false,error:'',notice:'',quote:null,controller:new AbortController()};
  if(actor)queueMicrotask(()=>void preview(c));
 }
 return context;
}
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
 const c=checkoutContext(d),actor=c.actor,q=c.quote||localPreview(d),checked=c.quote;
 const fallback=d.back==='detail'&&d.items.length===1?'#/detail?id='+encodeURIComponent(d.items[0].productId):'#/cart';
 const lines=q?'<ul class="se-co-lines">'+q.lines.map(l=>'<li>'+image(l.image)+'<div><strong>'+safe(l.title)+'</strong>'+
   (l.selected?.length?'<small>'+safe(l.selected.map(x=>x.label+': '+x.valueId).join(' · '))+'</small>':'')+
   '<small>'+l.quantity+' ცალი · '+safe(money(l.unitMinor,q.currency))+' ერთეული</small></div><b>'+safe(money(l.unitMinor*l.quantity,q.currency))+'</b></li>').join('')+'</ul>':'';
 return shell('<div class="se-co-layout"><section class="se-co-card se-co-items"><h2>შენი ნივთები</h2>'+lines+
  (!q?'<p role="status">'+(stateLoading()?'იტვირთება…':'ნივთების წინასწარი სია მიუწვდომელია.')+'</p>':'')+
  '<a href="'+fallback+'">არჩევანის შეცვლა</a></section>'+
  '<section class="se-co-card se-co-summary"><h2>შეკვეთის შეჯამება</h2>'+
  (q?'<div class="se-co-total"><span>ნივთების ჯამი</span><strong>'+safe(money(q.totalMinor,q.currency))+'</strong></div>':'')+
  '<p>მიწოდების ღირებულებასა და ვადას მაღაზია დაადასტურებს. შეკვეთის გაგზავნისას თანხა არ ჩამოგეჭრება.</p>'+
  (c.notice?'<p class="se-co-note" role="status">'+safe(c.notice)+'</p>':'')+
  (c.error?'<p class="se-co-note" role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):!actor?action('შესვლა და გაგრძელება','login'):
   !checked?'<p role="status">ფასი და მარაგი მოწმდება…</p>':checked.demoOnly?'<p class="se-co-note">ეს სატესტო პროდუქტია და რეალურ შეკვეთად არ იგზავნება.</p>':
   !checked.orderable?'<p class="se-co-note">არჩეული რაოდენობა მარაგში აღარ არის.</p>':action('შეკვეთის მოთხოვნის გაგზავნა','submit'))+
  '</section><section class="se-co-card se-co-demo"><span>DEMO · რეალური თანხის გარეშე</span><h2>გადახდის სიმულაცია</h2><p>სცადე შეძენა სატესტო ბარათით. რეალური შეკვეთა არ შეიქმნება.</p>'+(eligibleDemo(q)?'<a class="btn btn-purple" href="#/checkout-card">ბარათით გადახდა · DEMO</a>':'<p>სიმულაცია ხელმისაწვდომია შესაბამისი თანხისთვის ლარში.</p>')+'</section></div>');
}
const eligibleDemo=q=>q?.currency==='GEL'&&Number.isSafeInteger(q.totalMinor)&&q.totalMinor>=1&&q.totalMinor<=10000000;
const testCards={
 approve:{number:'4242 4242 4242 4242',label:'წარმატებული ტესტი'},
 decline:{number:'4000 0000 0000 0002',label:'უარყოფილი ტესტი'}
};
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
function fillCard(){
 const heading=api.referenceCompactHeading('ბარათით გადახდა','checkout');
 const shell=body=>'<main class="screen has-nav se-real-checkout">'+heading+'<div class="se-pay-layout">'+body+'</div></main>';
 if(window.ShopEasyAccountLoading)return shell('<p class="se-co-note" role="status">ანგარიში მოწმდება…</p>');
 const d=read();
 if(!d)return shell('<section class="se-co-card"><h2>შეკვეთა ვერ მოიძებნა</h2><a class="btn btn-white" href="#/checkout">შეკვეთის გაფორმება</a></section>');
 const c=checkoutContext(d),q=c.quote;
 const demo=d.demo;
 const pick=c.card||(demo?.state==='pending'&&Object.hasOwn(testCards,demo.outcome)?demo.outcome:'');
 if(demo?.state==='paid'&&c.actor&&uuid(demo.id)&&Number.isSafeInteger(demo.amount)){
  const summary=q||localPreview(d);
  return shell('<section class="se-co-card se-pay-receipt" role="status"><span>DEMO · წარმატებული</span><h2>სატესტო შეძენა დადასტურდა</h2><p>თანხა არ ჩამოჭრილა და ნივთები რეალურ შეკვეთად არ ითვლება.</p>'+
   '<div class="se-co-total"><span>სატესტო თანხა</span><strong>'+safe(money(demo.amount,'GEL'))+'</strong></div>'+
   (summary?'<ul>'+summary.lines.map(l=>'<li>'+safe(l.title)+' · '+l.quantity+' ცალი</li>').join('')+'</ul>':'')+
   '<p><small>სატესტო ქვითარი: '+safe(demo.id)+'</small></p><a class="btn btn-purple" href="#/demo-payment">სატესტო გადახდების ისტორია</a><a class="btn btn-white" href="#/checkout">შეკვეთის გაფორმებაზე დაბრუნება</a></section>');
 }
 const test=pick?testCards[pick]:null,summary=q||localPreview(d),busy=c.busy?' disabled':'';
 const field=(title,value)=>'<label>'+title+'<input type="text" readonly autocomplete="off" value="'+value+'" placeholder="აირჩიე სატესტო ბარათი"></label>';
 const dialog=c.demoError?'<dialog class="se-pay-error" aria-labelledby="se-pay-error-title"><h2 id="se-pay-error-title">გადახდა ვერ შესრულდა</h2><p>'+
  (c.demoError==='declined'?'სატესტო ბარათი უარყოფილია. შეგიძლია აირჩიო სხვა სატესტო ბარათი.':
   c.demoError==='demo_payment_limit'?'ამ ანგარიშზე სატესტო გადახდების ლიმიტი ამოიწურა.':
   c.demoError==='price_changed'?'შეკვეთის ფასი შეიცვალა. გადაამოწმე განახლებული თანხა და ისევ სცადე.':'დადასტურება ვერ მივიღეთ. ხელახლა ცდისას იგივე მოთხოვნა მოწმდება.')+
  '</p>'+action('დახურვა','close-demo-error',true)+'</dialog>':'';
 if(c.demoError)requestAnimationFrame(()=>{
  const el=root.querySelector('.se-pay-error');if(!current(c)||route()!==demoRoute||!el||el.open)return;
  el.addEventListener('cancel',e=>{e.preventDefault();el.querySelector('button').click();},{once:true});el.showModal();
 });
 return shell('<section class="se-co-card se-pay-card"><span class="se-pay-demo">DEMO · რეალური თანხის გარეშე</span><h2>სატესტო ბარათის მონაცემები</h2>'+
  '<p>აირჩიე წინასწარ შევსებული სატესტო ბარათი. ნამდვილი მონაცემების შეყვანა შეუძლებელია.</p>'+
  (eligibleDemo(summary)?'<div class="se-co-total"><span>სატესტო თანხა</span><strong>'+safe(money(summary.totalMinor,'GEL'))+'</strong></div>'+
   '<ul class="se-pay-selection" aria-label="არჩეული ნივთები">'+summary.lines.map(l=>'<li>'+safe(l.title)+' · '+l.quantity+' ცალი</li>').join('')+'</ul>':'')+
  (!c.actor?action('შესვლა და გაგრძელება','login',true):
   c.error?'<p role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):
   !q?'<p role="status">შეკვეთა მოწმდება…</p>':
   !eligibleDemo(q)||(!q.orderable&&!q.demoOnly)?'<p role="alert">ამ არჩევანზე სატესტო გადახდა მიუწვდომელია.</p>':
   '<div class="se-pay-fields"><label>სატესტო ბარათი<select aria-label="სატესტო ბარათი" data-checkout-card'+busy+
   '><option value=""'+(!pick?' selected':'')+' disabled>აირჩიე შედეგი</option>'+
   Object.entries(testCards).map(([v,t])=>'<option value="'+v+'"'+(pick===v?' selected':'')+'>'+t.label+'</option>').join('')+
   '</select></label>'+field('ბარათზე მითითებული სახელი',test?'EASYSHOP TEST':'')+field('ბარათის ნომერი',test?.number||'')+
   '<div class="se-pay-field-row">'+field('ვადა',test?'12 / 39':'')+field('უსაფრთხოების კოდი',test?'123':'')+'</div></div>'+
   '<button type="button" class="btn btn-purple se-pay-confirm" data-checkout-action="pay-demo"'+(test?busy:' disabled')+'>'+
   (c.busy?'დადასტურებას ველოდებით…':'სატესტო გადახდის დადასტურება')+'</button>')+
  '<a href="#/checkout">შეკვეთის გაფორმება გადახდის გარეშე</a></section>'+dialog);
}
async function payDemo(c){
 const outcome=c.card||c.d.demo?.outcome,q=c.quote;
 if(!current(c)||route()!==demoRoute||!c.actor||!Object.hasOwn(testCards,outcome)||!eligibleDemo(q)||(!q.orderable&&!q.demoOnly)||c.busy||c.d.demo?.state==='paid')return;
 c.busy=true;c.demoError='';
 const pending=c.d.demo;
 const id=pending?.outcome===outcome&&pending.state==='pending'&&pending.amount===q.totalMinor&&uuid(pending.id)?pending.id:crypto.randomUUID();
 c.d.demo={outcome,id,amount:q.totalMinor,state:'pending'};save();api.render();
 const signal=AbortSignal.any([c.controller.signal,AbortSignal.timeout(14000)]);
 try{
  // Lock the receipt to the current catalog selection, not a user-entered amount.
  const verified=await request({action:'checkout_preview',items:c.d.items},signal);
  if(!current(c)||route()!==demoRoute)return;
  if(verified.token!==q.token||verified.totalMinor!==q.totalMinor||!eligibleDemo(verified)||(!verified.orderable&&!verified.demoOnly)){
   c.quote=null;c.d.demo=null;save();c.demoError='price_changed';void preview(c);return;
  }
  const url='/api/v1/account/demo-payment';
  let result=await request({action:'create',id,amountMinor:verified.totalMinor,outcome},signal,url);
  if(result.mode!=='demo'||result.id!==id)throw Error('request_failed');
  if(result.state==='pending')result=await request({action:'pay',id},signal,url);
  if(!current(c)||route()!==demoRoute)return;
  if(result.mode!=='demo'||result.id!==id||!['paid','declined'].includes(result.state))throw Error('request_failed');
  if(result.state==='paid'){c.d.demo.state='paid';c.d.at=Date.now();}
  else {c.d.demo=null;c.demoError='declined';}
  save();
 }catch(e){if(current(c)&&route()===demoRoute)c.demoError=e.message||'request_failed';}
 finally{c.busy=false;if(current(c)&&route()===demoRoute)api.render();}
}
api.views.checkout=fill;
api.views[demoRoute]=fillCard;
window.ShopEasyCheckout={begin,resumeAfterLogin};
root.addEventListener('click',e=>{
 const button=e.target.closest('[data-checkout-action],[data-act^="checkout-product:"],[data-act="checkout-selected"]');if(!button)return;
 e.preventDefault();e.stopPropagation();
 if(button.dataset.act?.startsWith('checkout-product:')){begin(api.checkoutFromCard(button.dataset.act.slice('checkout-product:'.length)),'detail');return;}
 if(button.dataset.act==='checkout-selected'){begin(api.checkoutFromCart(),'cart');return;}
 const c=context;if(!c||!current(c))return;
 if(button.dataset.checkoutAction==='login'){
  c.d.resume=route();save();api.go('login');
 }else if(button.dataset.checkoutAction==='retry'){
  c.quote=null;void preview(c);api.render();
 }else if(button.dataset.checkoutAction==='submit')void submit(c,button);
 else if(button.dataset.checkoutAction==='pay-demo')void payDemo(c);
 else if(button.dataset.checkoutAction==='close-demo-error'){
  c.demoError='';
  const el=button.closest('dialog');el?.close();el?.remove();root.querySelector('[data-checkout-card]')?.focus();
 }
});
root.addEventListener('change',e=>{
 const c=context,el=e.target;if(!el.matches?.('[data-checkout-card]')||!current(c)||route()!==demoRoute||c.busy||!Object.hasOwn(testCards,el.value))return;
 c.card=el.value;api.render();root.querySelector('[data-checkout-card]')?.focus();
});
window.addEventListener('hashchange',()=>{if(!['checkout',demoRoute].includes(route()))stop();});
window.addEventListener('eshop-account-changed',()=>{
 const next=api.state.localUserId||null;
 if((lastActor&&lastActor!==next)||(draft?.actor&&draft.actor!==next)){draft=null;save();}
 lastActor=next;stop();
});
})();
