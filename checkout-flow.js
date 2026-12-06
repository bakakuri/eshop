(()=>{
'use strict';
const api=window.ShopEasyStudio,root=document.getElementById('app');
if(!api||!root||!window.ShopEasyPublicStore)return;
const endpoint='/api/v1/account/purchase-chats',storage='se_checkout_intent_v1',safe=api.safe;
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const money=(n,c)=>api.pound(n/100,c);
const demoRoute='checkout-card', stripeRoute='stripe-return';
const useStripe=window.ShopEasyStripeSandbox===true;
const cardOrders=useStripe||window.ShopEasyStripeOrdersOnly===true;
const paymentOff=()=>'<main class="screen has-nav se-real-checkout">'+api.referenceCompactHeading('შეკვეთის გაფორმება','cart')+
 '<section class="se-co-card"><h2>ონლაინ გადახდა ჯერ არ არის ჩართული</h2><p>კალათაში დამატებული ნივთები შენახულია.</p>'+
 '<a class="btn btn-white" href="#/cart">კალათაში დაბრუნება</a></section></main>';
const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
let draft=null,context=null,lastActor=null;
function cleanIntent(x){
 const rows=Array.isArray(x?.items)?x.items:x?.productId?[x]:[];
 if(!rows.length||rows.length>10||rows.some(l=>!slug(l?.productId)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>1000000||!Array.isArray(l.options)||l.options.length>20||
  l.options.some(v=>!Array.isArray(v)||v.length!==2||v.some(y=>typeof y!=='string'||!y.length||y.length>80))))return null;
 return rows.map(({productId,quantity,options})=>({productId,quantity,options:options.map(v=>v.slice())}));
}
function save(){
 rememberGroup(draft);
 rememberMarketplace(draft);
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
function begin(intent,back='cart',split=null,marketplace=false){
 if(cardOrders&&!useStripe){if(window.ShopEasyIntegratedTrial===true||window.ShopEasyTrialCheckout)beginMainTest(intent,back);else api.go(demoRoute);return;}
 const items=cleanIntent(intent);
 if(!items){api.toast('გადაამოწმე არჩეული პროდუქტი და რაოდენობა.');return;}
 const campaign=items.length===1?window.ShopEasyGrowth?.campaign?.(items[0].productId):null;
 if(marketplace){
  const existing=marketplaceDrafts(api.state.localUserId).find(x=>x.key===marketplaceKey(items));
  if(existing){stop();draft={...existing.d,at:Date.now()};save();api.go(demoRoute);return;}
 }
 stop();draft={items,marketplace,at:Date.now(),back:back==='detail'?'detail':'cart',actor:api.state.localUserId||null,...(uuid(campaign)?{campaign}:{}),...(split?{split}:{})};save();
 api.go(useStripe||marketplace||eligibleDemo(localPreview(draft))?demoRoute:'checkout',{fresh:true});
}
const marketplaceMemo='se_checkout_marketplace_receipts_v1';
const marketplaceKey=items=>JSON.stringify(items.map(x=>JSON.stringify([x.productId,x.quantity,[...x.options].sort()])).sort());
function marketplaceDrafts(actor){
 if(!actor)return [];
 try{
  const memo=JSON.parse(sessionStorage.getItem(marketplaceMemo)||'null');
  if(memo?.actor!==actor||!Array.isArray(memo.orders))return [];
  return memo.orders.filter(x=>x?.d?.marketplace&&x.d.actor===actor&&!!cleanIntent(x.d)&&
   Date.now()-x.saved>=0&&Date.now()-x.saved<(x.d.demo?.state==='paid'?24*60:20)*60_000&&
   (draftPending(x.d)||x.d.demo?.protocol===2&&x.d.demo.state==='paid'&&uuid(x.d.demo.id)&&quoteOk(x.d.demo.quote)));
 }catch{return [];}
}
function rememberMarketplace(d){
 if(!d?.marketplace||!d.actor)return;
 const key=marketplaceKey(d.items);
 const rows=marketplaceDrafts(d.actor).filter(x=>x.key!==key);
 if(draftPending(d)||d.demo?.protocol===2&&d.demo.state==='paid'&&uuid(d.demo.id)&&quoteOk(d.demo.quote))
  rows.unshift({key,d,saved:Date.now()});
 try{sessionStorage.setItem(marketplaceMemo,JSON.stringify({actor:d.actor,orders:rows.slice(0,12)}));}catch{}
}
function splitGroup(d){
 const x=d.split;
 if(!x||!Array.isArray(x.groups)||x.groups.length<2||!Number.isInteger(x.index)||x.index<0||x.index>=x.groups.length)return null;
 return x;
}
const splitKey='se_checkout_split_v1';
function readGroups(groups){
 try{
  const memo=JSON.parse(sessionStorage.getItem(splitKey)||'null');
  if(memo?.actor!==(api.state.localUserId||null)||memo?.key!==JSON.stringify(groups)||
   !Number.isFinite(memo.at)||Date.now()-memo.at<0||Date.now()-memo.at>20*60_000)return {};
  return memo.states&&typeof memo.states==='object'?memo.states:{};
 }catch{return {};}
}
function rememberGroup(d){
 const x=splitGroup(d||{}),m=d?.demo;
 if(!x)return;
 const states=readGroups(x.groups);
 if(!m||m.protocol!==2||!uuid(m.id)||!['pending','processing','paid'].includes(m.state))delete states[x.index];
 else states[x.index]={demo:m,demoOptions:d.demoOptions};
 try{sessionStorage.setItem(splitKey,JSON.stringify({actor:d.actor,key:JSON.stringify(x.groups),at:Date.now(),states}));}catch{}
}
function chooseGroup(groups,index){
 if(!groups[index])return;
 const existing=read(),old=splitGroup(existing||{});
 if(old&&old.index===index&&JSON.stringify(old.groups)===JSON.stringify(groups)&&existing?.demo?.protocol===2){
  api.go(demoRoute);return;
 }
 rememberGroup(existing);
 const restored=readGroups(groups)[index];
 begin(groups[index],'cart',groups.length>1?{groups,index}:null);
 if(restored?.demo&&uuid(restored.demo.id)){
  draft.demo=restored.demo;draft.demoOptions=restored.demoOptions;save();
 }
}
function startCartGroup(index){
 const rows=api.checkoutCartGroups?.().groups;
 const groups=Array.isArray(rows)?rows.map(({items,label,currency})=>({items,label,currency})):[];
 chooseGroup(groups,index);
}
function startMarketplace(){
 const {groups,unavailable}=api.checkoutCartGroups?.()||{};
 if(!Array.isArray(groups)||groups.length<2||unavailable?.length||groups.some(g=>g.currency!=='GEL'))return;
 const items=groups.flatMap(g=>g.items);
 if(items.length>10){api.toast('ერთ შეკვეთაზე მაქსიმუმ 10 პოზიცია შეგიძლია აირჩიო.');return;}
 begin({items},'cart',null,true);
}
function unfinished(x,d){
 const states=readGroups(x.groups);
 return [...x.groups.keys()].filter(i=>i!==x.index&&states[i]?.demo?.state!=='paid')
  .sort((a,b)=>(a+x.groups.length-x.index)%x.groups.length-(b+x.groups.length-x.index)%x.groups.length);
}
function nextSplit(d){
 const x=splitGroup(d);
 if(!x)return;
 const [index]=unfinished(x,d);
 if(index!==undefined)chooseGroup(x.groups,index);
}
function splitSummary(d,completed=false){
 const x=splitGroup(d);if(!x)return '';
 const remaining=unfinished(x,d).length;
 return '<p class="se-pay-split-status"><strong>შეკვეთა '+(x.index+1)+' / '+x.groups.length+'</strong> · '+safe(String(x.groups[x.index]?.label||'მაღაზია'))+
  (completed&&remaining?' · დარჩა '+remaining+' შეკვეთა':'')+'</p>'+
  (completed&&remaining?action('მომდევნო შეკვეთის გაფორმება','next-split',true):'');
}
function resumeAfterLogin(){
 if(window.ShopEasyIntegratedTrial){
  let pending;try{pending=sessionStorage.getItem('se_trial_login_resume');sessionStorage.removeItem('se_trial_login_resume');}catch{}
  if(pending==='checkout-card'||/^checkout-card\?trial=[a-f0-9]{64}&session=cs_test_[a-zA-Z0-9]{10,250}$/.test(pending||'')){
   api.go(pending);return true;
  }
 }
 const d=read();
 if(!d?.resume)return false;
 const next=d.resume===demoRoute?demoRoute:'checkout';
 d.actor=api.state.localUserId||null;d.resume=false;d.at=Date.now();save();api.go(next);return true;
}
const current=c=>context===c&&['checkout',demoRoute].includes(route())&&c.actor===(api.state.localUserId||null);
const errText=e=>({
 unauthorized:'გასაგრძელებლად შედი ანგარიშში.',
 purchase_checkout_price_changed:'ფასი ან ვარიანტი შეიცვალა. გადაამოწმე ახალი მონაცემები და თავიდან დაადასტურე.',
 purchase_checkout_demo_only:'ამ პროდუქტზე ჩვეულებრივი შეკვეთის მოთხოვნა მიუწვდომელია.',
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
 if(cardOrders||c.d.marketplace){
  const local=localPreview(c.d);
  c.quote=local?{...local,orderable:true}:null;
  if(!local)c.error='purchase_chat_invalid_selection';
  api.render();return;
 }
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
 return shell(splitSummary(d)+'<div class="se-co-layout"><section class="se-co-card se-co-items"><h2>შენი ნივთები</h2>'+lines+
  (!q?'<p role="status">'+(stateLoading()?'იტვირთება…':'ნივთების წინასწარი სია მიუწვდომელია.')+'</p>':'')+
  '<a href="'+fallback+'">არჩევანის შეცვლა</a></section>'+
  '<section class="se-co-card se-co-summary"><h2>შეკვეთის შეჯამება</h2>'+
  (q?'<div class="se-co-total"><span>ნივთების ჯამი</span><strong>'+safe(money(q.totalMinor,q.currency))+'</strong></div>':'')+
  '<p>მიწოდების ღირებულებასა და ვადას მაღაზია დაადასტურებს. შეკვეთის გაგზავნისას თანხა არ ჩამოგეჭრება.</p>'+
  (c.notice?'<p class="se-co-note" role="status">'+safe(c.notice)+'</p>':'')+
  (c.error?'<p class="se-co-note" role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):!actor?action('შესვლა და გაგრძელება','login'):
   !checked?'<p role="status">ფასი და მარაგი მოწმდება…</p>':checked.demoOnly?'<p class="se-co-note">ამ პროდუქტზე ჩვეულებრივი შეკვეთის მოთხოვნა მიუწვდომელია.</p>':
   !checked.orderable?'<p class="se-co-note">არჩეული რაოდენობა მარაგში აღარ არის.</p>':action('შეკვეთის მოთხოვნის გაგზავნა','submit'))+
  '</section><section class="se-co-card se-co-demo"><span>ჩამოჭრის გარეშე</span><h2>შეკვეთის ადგილობრივი დადასტურება</h2><p>ბარათის მონაცემები არ გჭირდება და თანხა არ ჩამოგეჭრება.</p>'+(eligibleDemo(q)?'<a class="btn btn-purple" href="#/checkout-card">შეკვეთის დადასტურებაზე გადასვლა</a>':'<p>ეს მეთოდი ხელმისაწვდომია შესაბამისი თანხისთვის ლარში.</p>')+'</section></div>');
}
const eligibleDemo=q=>q?.currency==='GEL'&&Number.isSafeInteger(q.totalMinor)&&q.totalMinor>=1&&q.totalMinor<=10000000;
const commerceUrl='/api/v1/account/local-commerce',stripeUrl='/api/v1/account/stripe-checkout';
const addressFields=Object.freeze({
 recipient:['მიმღების სახელი და გვარი','text','shipping name',80],
 street:['ქუჩა, სახლისა და ბინის ნომერი','text','shipping street-address',160],
 phone:['მიმღების ტელეფონი','tel','shipping tel',32],
 postalCode:['საფოსტო ინდექსი (არასავალდებულო)','text','shipping postal-code',4]
});
function deliveryDetails(c){
 const draftAddress=c.shippingDraft||{};
 const recipient=String(draftAddress.recipient||'').trim(),street=String(draftAddress.street||'').trim(),
  tel=String(draftAddress.phone||'').trim(),postalCode=String(draftAddress.postalCode||'').trim();
 const phone=tel.replace(/[ ()-]/g,'');
 const textOk=(v,min,max)=>[...v].length>=min&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(v);
 if(!textOk(recipient,2,80))return {field:'recipient',message:'მიუთითე მიმღების სახელი და გვარი.'};
 if(!textOk(street,5,160))return {field:'street',message:'მიუთითე სრული მისამართი.'};
 if(!/^\+?\d{7,15}$/.test(phone))return {field:'phone',message:'მიუთითე ტელეფონის ნომერი, 7–15 ციფრით.'};
 if(postalCode&&!/^\d{4}$/.test(postalCode))return {field:'postalCode',message:'საფოსტო ინდექსი 4 ციფრი უნდა იყოს.'};
 return {address:{recipient,street,phone,postalCode}};
}
function shippingFields(c,disabled){
 const values=c.shippingDraft||{};
 const inputs=Object.entries(addressFields).map(([field,[label,type,autocomplete,max]])=>
  '<label'+(field==='street'?' class="se-pay-address-street"':'')+'>'+label+
  '<input type="'+type+'" autocomplete="'+autocomplete+'" data-delivery-address-field="'+field+'"'+
  (field==='postalCode'?' inputmode="numeric"':' required')+' maxlength="'+max+'"'+disabled+
  ' value="'+safe(String(values[field]||''))+'"></label>').join('');
 return '<fieldset class="se-pay-address"><legend>საკურიერო მისამართი</legend>'+
  '<p>მისამართს შეკვეთის მიწოდებისთვის ვიყენებთ. ფასის შემოწმებისას ეს მონაცემები არ იგზავნება.</p>'+
  '<div class="se-pay-fields-grid">'+inputs+'</div><p data-delivery-address-error role="alert"></p></fieldset>';
}
function captureShipping(c){
 const value={};
 for(const input of root.querySelectorAll('[data-delivery-address-field]')){
  const field=input.dataset.deliveryAddressField;
  if(Object.hasOwn(addressFields,field))value[field]=input.value.slice(0,addressFields[field][3]);
 }
 if(Object.keys(value).length)c.shippingDraft=value;
}

const localResponse=r=>r?.mode==='demo'&&r.paymentProvider==='local';
const cities={tbilisi:'თბილისი',kutaisi:'ქუთაისი',batumi:'ბათუმი'};
const demoOptions=d=>{
 const options=d.demoOptions||{};
 const delivery=options.delivery==='courier'?'courier':'pickup';
 const promoAllowed=useStripe&&!d.marketplace;
 const useCredit=promoAllowed&&options.promotion==='credit';
 const coupon=promoAllowed&&options.promotion==='coupon'&&/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(options.coupon||'')?options.coupon:'';
 return {delivery,city:delivery==='courier'&&Object.hasOwn(cities,options.city)?options.city:'',useCredit,...(coupon?{coupon}:{})};
};
function promotionFields(c,disabled){
 if(!useStripe)return '';
 if(c.d.marketplace)return '<p class="se-pay-helper">კუპონის ან მაღაზიის კრედიტის გამოსაყენებლად გაფორმე ერთი მაღაზიის შეკვეთა.</p>';
 const p=c.d.demoOptions||{},choice=['coupon','credit'].includes(p.promotion)?p.promotion:'none';
 const control=(key,label)=>'<label><input type="radio" name="stripe-promotion" value="'+key+'" data-demo-option="promotion"'+(choice===key?' checked':'')+disabled+'> '+label+'</label>';
 return '<fieldset class="se-pay-promotion"><legend>კუპონი ან მაღაზიის კრედიტი</legend><p>აირჩიე მხოლოდ ერთი. დაკლება გამოჩნდება ჯამის გადამოწმების შემდეგ.</p>'+
  '<div class="se-pay-promotion-options">'+control('none','არ გამოვიყენებ')+control('coupon','კუპონი')+control('credit','მაღაზიის კრედიტი')+'</div>'+
  (choice==='coupon'?'<label>კუპონის კოდი <input name="stripe-coupon" autocomplete="off" autocapitalize="characters" maxlength="32" data-demo-coupon'+
   ' value="'+safe(String(p.coupon||''))+'"'+disabled+'></label>':'')+'</fieldset>';
}
const amountsOk=q=>eligibleDemo(q)&&['subtotalMinor','shippingMinor','discountMinor','creditMinor'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)
 &&q.subtotalMinor+q.shippingMinor-q.discountMinor-q.creditMinor===q.totalMinor;
const quoteOk=q=>amountsOk(q)&&typeof q.token==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(q.token);
const draftPending=d=>d.demo?.protocol===2&&uuid(d.demo.id)&&['pending','processing'].includes(d.demo.state)&&quoteOk(d.demo.quote);
const demoLive=c=>current(c)&&route()===demoRoute;
const fmtDemo=n=>safe(money(n,'GEL'));
const getDemoError=e=>({
 declined:'შეკვეთა ვერ დადასტურდა. გადაამოწმე მონაცემები და ხელახლა სცადე.',
 limit:'ამ ანგარიშზე შეკვეთების ლიმიტი ამოიწურა.',
 demo_commerce_limit:'ამ ანგარიშზე შეკვეთების ლიმიტი ამოიწურა.',
 expired:'მარაგის დროებითი დაჯავშნა გაუქმდა. გადაამოწმე შეკვეთა და ისევ სცადე.',
 stock:'მარაგში არჩეული რაოდენობა აღარ არის.',
 demo_commerce_stock:'მარაგში არჩეული რაოდენობა აღარ არის.',
 demo_commerce_stock_unavailable:'მარაგის ნაწილი უკვე დაჯავშნილია. შეცვალე რაოდენობა ან მოგვიანებით სცადე.',
 demo_commerce_store_unavailable:'მაღაზია ამჟამად ვერ იღებს შეკვეთას.',
 demo_commerce_shipping_unavailable:'ამ ქალაქისთვის ყველა მაღაზიას მიწოდების ტარიფი არ აქვს. აირჩიე სხვა ქალაქი ან ადგილზე გატანა.',
 shipping_unavailable:'ამ ქალაქში კურიერის ტარიფი მიუწვდომელია. აირჩიე სხვა ქალაქი ან ადგილზე გატანა.',
 local_commerce_shipping_unavailable:'ამ ქალაქისთვის ყველა მაღაზიას მიწოდების ტარიფი არ აქვს. აირჩიე სხვა ქალაქი ან ადგილზე გატანა.',
 local_commerce_address_required:'საკურიერო მიწოდებისთვის საჭიროა მიმღების მისამართი.',
 local_commerce_address_invalid:'გადაამოწმე სახელი, მისამართი, ტელეფონი და საფოსტო ინდექსი.',
 local_commerce_address_conflict:'მისამართი უკვე შენახულ შეკვეთას არ ემთხვევა. გადაამოწმე იგივე მონაცემები.',
 local_commerce_inventory_conflict:'მარაგის ჩანაწერი ვერ განახლდა. შეკვეთა აღარ დაადასტურო, სანამ მონაცემები არ განახლდება.',
 local_commerce_stock_unverified:'ამ ნივთის მარაგი ჯერ არ დადასტურებულა. აირჩიე სხვა ნივთი ან მოგვიანებით სცადე.',
 local_commerce_invalid:'ეს არჩევანი აღარ მოქმედებს. გადაამოწმე შეკვეთის პირობები.',
 stripe_rewards_coupon_unavailable:'კუპონი ამ მაღაზიაში ან შეკვეთის ამ თანხაზე არ მოქმედებს.',
 stripe_rewards_credit_unavailable:'ამ მაღაზიის კრედიტი არ არის ხელმისაწვდომი ან საკმარისი.',
 stripe_rewards_single_store:'კუპონი და კრედიტი მხოლოდ ერთი მაღაზიის შეკვეთაზე გამოიყენება.',
 stripe_rewards_conflict:'ფასდაკლების პირობები შეიცვალა. თანხა თავიდან გადაამოწმე.',
 stripe_rewards_unavailable:'კუპონისა და კრედიტის შემოწმება ამჟამად ვერ მოხერხდა.',
 stripe_rewards_invalid:'აირჩიე მხოლოდ კუპონი ან მხოლოდ მაღაზიის კრედიტი.' ,
 demo_commerce_conflict:'ამ შეკვეთაზე მოქმედება ვერ შესრულდა. გადაამოწმე შეკვეთის მდგომარეობა.',
 demo_commerce_not_found:'ეს შეკვეთა ვერ მოიძებნა. გადაამოწმე პირობები და თავიდან სცადე.',
 demo_commerce_unauthorized:'ანგარიშის სესია დასრულდა. შედი ანგარიშში და გადაამოწმე შეკვეთა.',
 try_again_later:'დაელოდე ცოტა ხანს და სცადე ხელახლა.',
 purchase_chat_stock_limit:'არჩეული რაოდენობა მარაგში აღარ არის.',
 price_changed:'ფასი ან პირობები შეიცვალა. თავიდან გადაამოწმე ჯამი.',
 demo_commerce_price_changed:'ფასი ან პირობები შეიცვალა. თავიდან გადაამოწმე ჯამი.',
 purchase_checkout_price_changed:'ფასი ან პირობები შეიცვალა. თავიდან გადაამოწმე ჯამი.',
 invalid:'შეამოწმე მიწოდების პარამეტრები.',
 demo_commerce_invalid:'შეამოწმე მიწოდების პარამეტრები.'
})[e]||'დადასტურება ვერ მივიღეთ. ხელახლა ცდისას იგივე მოთხოვნა მოწმდება.';
const stateLoading=()=>api.state.catalogStatus==='loading';
async function submit(c,button){
 if(cardOrders)return;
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
 if(cardOrders&&!useStripe)return paymentOff();
 const heading=api.referenceCompactHeading('შეკვეთის დადასტურება','checkout');
 const shell=body=>'<main class="screen has-nav se-real-checkout">'+heading+'<div class="se-pay-layout">'+body+'</div></main>';
 if(window.ShopEasyAccountLoading)return shell('<p class="se-co-note" role="status">ანგარიში მოწმდება…</p>');
 let d=read();
 if(!d&&cardOrders){const items=cleanIntent(api.checkoutFromCart?.());if(items){draft=d={items,at:Date.now(),back:'cart',actor:api.state.localUserId||null};save();}}
 if(!d)return shell('<section class="se-co-card"><h2>შეკვეთა ვერ მოიძებნა</h2><a class="btn btn-white" href="#/'+(cardOrders?'cart':'checkout')+'">'+(cardOrders?'კალათაში დაბრუნება':'შეკვეთის გაფორმება')+'</a></section>');
 const c=checkoutContext(d), q=c.quote, demo=d.demo, options=demoOptions(d), pending=draftPending(d)&&!!d.demo?.stripe===useStripe;
 if(demo?.protocol===2&&!!demo.stripe===useStripe&&demo.state==='paid'&&c.actor&&uuid(demo.id)&&amountsOk(demo.quote)){
  const lines=demo.quote.items,combined=demo.quote.kind==='marketplace_batch';
  return shell('<section class="se-co-card se-pay-receipt" role="status"><span>'+(demo.stripe?'Stripe Sandbox':'ადგილობრივი დადასტურება')+'</span><h2>შეკვეთა დადასტურდა</h2><p>'+
   (demo.stripe?'Stripe-მა სატესტო გადახდა დაადასტურა. რეალური თანხა არ ჩამოჭრილა.':'თანხა არ ჩამოჭრილა და საბანკო გადახდა არ დაწყებულა. გადაამოწმე შეკვეთის სტატუსი შენს ანგარიშში.')+'</p>'+
   '<div class="se-co-total"><span>შეკვეთის ჯამი</span><strong>'+fmtDemo(demo.quote.totalMinor)+'</strong></div>'+
   (Array.isArray(lines)?demoLines(lines):'')+(combined?demoBreakdown(demo.quote):'')+splitSummary(d,true)+
   '<a class="btn btn-purple" href="#/demo-order?id='+demo.id+'">'+(combined?'შეკვეთების ნახვა':'ჩემი შეკვეთის ნახვა')+'</a>'+(combined?action('ახალი შეკვეთის დაწყება','repeat-marketplace'):'')+'<a class="btn btn-white" href="#/'+(combined?'cart':'checkout')+'">'+(combined?'კალათაში დაბრუნება':'შეკვეთის გაფორმებაზე დაბრუნება')+'</a></section>');
 }
 const summary=q||localPreview(d),quote=pending?demo.quote:c.demoQuote;
 const busy=c.busy||c.demoQuoting,locked=busy||pending,disable=locked?' disabled':'',selected=(a,b)=>a===b?' selected':'';
 const dialog=c.demoError?'<dialog class="se-pay-error" aria-labelledby="se-pay-error-title"><h2 id="se-pay-error-title">შეკვეთა ვერ დადასტურდა</h2><p>'+
  safe(getDemoError(c.demoError))+'</p>'+action('დახურვა','close-demo-error',true)+'</dialog>':'';
 if(c.demoError)requestAnimationFrame(()=>{
  const el=root.querySelector('.se-pay-error');if(!demoLive(c)||!el||el.open)return;
  el.addEventListener('cancel',e=>{e.preventDefault();el.querySelector('button').click();},{once:true});el.showModal();
 });
 const step=(index,title)=>'<h3 class="se-pay-step"><span aria-hidden="true">'+index+'</span>'+title+'</h3>';
 const quoteButton=pending?'':'<button type="button" class="btn btn-white se-pay-quote" data-checkout-action="quote-demo"'+(busy||options.delivery==='courier'&&!options.city?' disabled':'')+'>'+(!quote?'გადაამოწმე საბოლოო თანხა':'ჯამის ხელახლა შემოწმება')+'</button>';
 const delivery='<section class="se-pay-fields se-pay-section">'+step(1,'მიწოდება')+
  '<div class="se-pay-fields-grid"><label>მიწოდების მეთოდი<select aria-label="მიწოდების მეთოდი" data-demo-option="delivery"'+disable+'>'+
   '<option value="pickup"'+selected(options.delivery,'pickup')+'>ადგილზე გატანა</option>'+
   '<option value="courier"'+selected(options.delivery,'courier')+'>კურიერი</option></select></label>'+
  (options.delivery==='courier'?'<label>მიწოდების ქალაქი<select aria-label="მიწოდების ქალაქი" data-demo-option="city"'+disable+'>'+
   '<option value=""'+selected(options.city,'')+'>აირჩიე ქალაქი</option>'+
   Object.entries(cities).map(([v,n])=>'<option value="'+v+'"'+selected(options.city,v)+'>'+n+'</option>').join('')+'</select></label>':'')+'</div>'+
  (options.delivery==='courier'&&!demo?.created?shippingFields(c,busy?' disabled':''):'')+
  '</section>';
 const payment='<section class="se-pay-fields se-pay-section se-pay-local">'+step(2,'ანგარიშსწორება')+
  '<div class="se-pay-local-status"><span aria-hidden="true">✓</span><div><strong>'+(useStripe?'Stripe Checkout · Sandbox':'ადგილობრივი დადასტურება')+'</strong>'+
  '<p>'+(useStripe?'ბარათის სატესტო მონაცემები მხოლოდ Stripe-ის გვერდზე შეიყვანე. რეალური თანხა არ ჩამოგეჭრება.':'თანხა არ ჩამოგეჭრება. ბარათი და საბანკო მონაცემები არ არის საჭირო.')+'</p></div></div></section>';
 const total='<section class="se-pay-fields se-pay-section se-pay-final">'+step(3,'შეჯამება და დადასტურება')+
   (quote?demoTotals(quote):eligibleDemo(summary)?'<div class="se-co-total se-pay-estimate"><span>ნივთების წინასწარი ჯამი</span><strong>'+fmtDemo(summary.totalMinor)+'</strong></div>':'')+
   (c.demoQuoting?'<p role="status">ჯამი მოწმდება…</p>':'')+
   (c.demoQuoteError?'<p class="se-pay-processing" role="alert">'+safe(getDemoError(c.demoQuoteError))+'</p>':'')+
   (pending?'<p class="se-pay-processing" role="status">ვამოწმებთ ამავე შეკვეთის სტატუსს. ახალი შეკვეთა არ იქმნება.</p>':'')+
   '<div class="se-pay-actions">'+(!quote||c.demoQuoting||c.demoQuoteError?quoteButton:'')+
   '<button type="button" class="btn btn-purple se-pay-confirm" data-checkout-action="pay-demo"'+(busy||!quote?' disabled':'')+'>'+
   (c.busy?'დადასტურებას ველოდებით…':useStripe?'Stripe Checkout-ის გახსნა':pending?'შეკვეთის სტატუსის შემოწმება':'შეკვეთის დადასტურება')+'</button></div>'+
   (!quote&&!busy?'<p class="se-pay-helper">ჯერ გადაამოწმე ჯამი, შემდეგ დაადასტურე შეკვეთა.</p>':'')+'</section>';
 const hasLines=Array.isArray(summary?.lines)&&summary.lines.length>0;
 return shell('<section class="se-co-card se-pay-card"><header class="se-pay-mast"><span class="se-pay-demo">ჩამოჭრის გარეშე</span>'+
  '<h2>შეკვეთის გაფორმება</h2><p>აირჩიე მიწოდების მეთოდი და გადაამოწმე შეკვეთის ჯამი.</p>'+
  (hasLines?'<details class="se-pay-order-items"><summary>შენი ნივთები <span>'+summary.lines.length+' პოზიცია</span></summary>'+demoLines(summary.lines)+'</details>':'')+'</header>'+
  (d.marketplace?'<p class="se-pay-split-status"><strong>ერთი დადასტურება</strong> · შეკვეთები, მიწოდება და დაბრუნებები თითოეულ მაღაზიას ცალ-ცალკე აქვს.</p>':splitSummary(d))+
  (!c.actor?action('შესვლა და გაგრძელება','login',true):
   c.error&&!pending?'<p role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):
   !q&&!pending?'<p role="status">შეკვეთა მოწმდება…</p>':
   !pending&&q.demoOnly?'<p role="alert">'+safe(getDemoError('local_commerce_stock_unverified'))+'</p>':
   !pending&&(!eligibleDemo(q)||!q.orderable)?'<p role="alert">ამ არჩევანის დადასტურება ამჟამად შეუძლებელია.</p>':
    '<div class="se-pay-workflow">'+delivery+promotionFields(c,disable)+payment+total+'</div>')+
  (cardOrders||d.marketplace?'<a class="se-pay-secondary" href="#/'+(d.back==='detail'&&d.items[0]?.productId?'detail?id='+encodeURIComponent(d.items[0].productId):'cart')+'">უკან დაბრუნება</a>':'<a class="se-pay-secondary" href="#/checkout">მაღაზიასთან შეთანხმება</a>')+'</section>'+dialog);
}
function demoLines(lines){
 if(!Array.isArray(lines))return '';
 return '<ul class="se-pay-selection" aria-label="არჩეული ნივთები">'+lines.map(l=>'<li>'+safe(l.title)+' · '+safe(String(l.quantity))+' ცალი</li>').join('')+'</ul>';
}
function eta(q){
 if(q.delivery==='pickup')return '<p class="se-pay-eta">გატანის ადგილსა და დროს მაღაზია დაადასტურებს.</p>';
 const {minDays,maxDays}=q;
 if(!Number.isInteger(minDays)||!Number.isInteger(maxDays)||minDays<0||maxDays<minDays||maxDays>365)return '';
 const label=minDays===0&&maxDays===1?'დღეს ან მომდევნო სამუშაო დღეს':minDays===0&&maxDays===0?'დღეს':
  minDays===maxDays?minDays+' სამუშაო დღე':minDays+'–'+maxDays+' სამუშაო დღე';
 return '<p class="se-pay-eta"><strong>სავარაუდო ვადა:</strong> '+label+'. ზუსტ ვადას მაღაზია დაადასტურებს.</p>';
}
function demoBreakdown(q){
 const groups=Array.isArray(q.groups)?q.groups:[];
 if(groups.length<2)return '';
 return '<div class="se-pay-split-status"><strong>ჯამი მაღაზიების მიხედვით</strong><ul class="se-pay-selection">'+groups.map((g,i)=>
  '<li>'+safe(g.storeName||'მაღაზია '+(i+1))+' · '+fmtDemo(g.totalMinor)+(g.shippingMinor?' ('+(g.shippingSource==='store_rate'?'მაღაზიის ტარიფი ':'მიწოდების შეფასება ')+fmtDemo(g.shippingMinor)+')':'')+'</li>').join('')+'</ul></div>';
}
function demoTotals(q){
 return '<dl class="se-pay-breakdown">'+[['ნივთების ჯამი',q.subtotalMinor],[q.shippingSource==='store_rate'?'მიწოდება · მაღაზიის ტარიფი':'მიწოდება · წინასწარი შეფასება',q.shippingMinor],['ფასდაკლება',-q.discountMinor],['კრედიტი',-q.creditMinor]].map(([label,n])=>'<div><dt>'+label+'</dt><dd>'+fmtDemo(n)+'</dd></div>').join('')+'</dl>'+
  '<div class="se-co-total"><span>შეკვეთის ჯამი</span><strong>'+fmtDemo(q.totalMinor)+'</strong></div>'+demoBreakdown(q)+eta(q);
}
async function quoteDemo(c){
 if(!demoLive(c)||!c.actor||c.busy||c.demoQuoting||draftPending(c.d)&&!!c.d.demo?.stripe===useStripe)return;
 const options=demoOptions(c.d);if(options.delivery==='courier'&&!options.city)return;
 captureShipping(c);
 if(useStripe&&c.d.demoOptions?.promotion==='coupon'&&!options.coupon){
  c.demoQuote=null;c.demoQuoteError='stripe_rewards_coupon_unavailable';api.render();root.querySelector('[data-demo-coupon]')?.focus();return;
 }
 c.demoQuoting=true;c.demoQuote=null;c.demoQuoteError='';api.render();
 try{
  const result=await request({action:'quote',items:c.d.items,...options},AbortSignal.any([c.controller.signal,AbortSignal.timeout(10000)]),commerceUrl);
  if(!demoLive(c))return;
  if(!localResponse(result)||!quoteOk(result.quote))throw Error('request_failed');
  c.demoQuote=result.quote;
 }catch(e){if(demoLive(c))c.demoQuoteError=e.message||'request_failed';}
 finally{c.demoQuoting=false;if(demoLive(c)){
  api.render();
  requestAnimationFrame(()=>{
   if(!demoLive(c))return;
   const selector=c.demoQuote?'[data-checkout-action="pay-demo"]':'[data-checkout-action="quote-demo"]';
   root.querySelector(selector)?.focus({preventScroll:true});
  });
 }}
}
async function payDemo(c){
 const old=draftPending(c.d)&&!!c.d.demo?.stripe===useStripe?c.d.demo:null,q=old?.quote||c.demoQuote;
 if(!demoLive(c)||!c.actor||!quoteOk(q)||c.busy||c.demoQuoting||c.d.demo?.state==='paid'&&c.d.demo.protocol===2)return;
 const options=demoOptions(c.d);
 let deliveryAddress;
 if(!old?.created&&options.delivery==='courier'){
  captureShipping(c);
  const fields=deliveryDetails(c);
  if(!fields.address){
   const el=root.querySelector('[data-delivery-address-error]');
   if(el)el.textContent=fields.message;
   root.querySelector('[data-delivery-address-field="'+fields.field+'"]')?.focus();
   return;
  }
  deliveryAddress=fields.address;
 }
 c.busy=true;c.demoError='';
 const id=old?.id||crypto.randomUUID();
 const demo=c.d.demo={protocol:2,id,quote:q,state:old?.state||'pending',created:old?.created===true,...(useStripe?{stripe:true}:{})};
 c.d.at=Date.now();save();api.render();
 const signal=AbortSignal.any([c.controller.signal,AbortSignal.timeout(14000)]);
 try{
  if(useStripe){
   const result=await request(demo.created?{action:'resume',id}:
    {action:'create',id,items:c.d.items,...options,expected:q.token,...(deliveryAddress?{deliveryAddress}:{})},signal,stripeUrl);
   if(!demoLive(c))return;
   const dest=new URL(result.url);
   if(dest.origin!=='https://checkout.stripe.com'||dest.username||dest.password||
     !/^\/(?:c|g)\/pay\/cs_test_[A-Za-z0-9]+$/.test(dest.pathname))throw Error('stripe_redirect_invalid');
   demo.created=true;c.shippingDraft=null;deliveryAddress=undefined;save();
   location.assign(dest.href);return;
  }
  if(!demo.created){
   const initial=await request({action:'create',id,items:c.d.items,...options,expected:q.token,...(deliveryAddress?{deliveryAddress}:{})},signal,commerceUrl);
   if(!localResponse(initial)||initial.order?.id!==id)throw Error('request_failed');
   demo.created=true;c.shippingDraft=null;deliveryAddress=undefined;save();
  }
  if(!demoLive(c))return;
  const result=await request({action:'pay',id},signal,commerceUrl);
  if(!demoLive(c))return;
  const state=result.order?.paymentStatus;
  if(!localResponse(result)||result.order?.id!==id||!['paid','declined','pending','processing','expired'].includes(state))throw Error('request_failed');
  if(['declined','expired'].includes(state)){
   c.d.demo=null;c.demoError=state;if(state==='expired')c.demoQuote=null;
  }else if(state==='paid'){
   demo.state='paid';c.shippingDraft=null;c.d.at=Date.now();
  }else{demo.state=state;}
  save();
 }catch(e){
  if(demoLive(c)){
   c.demoError=e.message||'request_failed';
   if(e.message==='demo_commerce_not_found'||!demo.created&&['price_changed','demo_commerce_price_changed','purchase_checkout_price_changed','purchase_checkout_demo_only','purchase_chat_stock_limit','purchase_chat_product_unavailable','stock','demo_commerce_stock','demo_commerce_stock_unavailable','demo_commerce_store_unavailable','shipping_unavailable','demo_commerce_shipping_unavailable','local_commerce_shipping_unavailable','local_commerce_stock_unverified','local_commerce_inventory_conflict','local_commerce_invalid','stripe_rewards_coupon_unavailable','stripe_rewards_credit_unavailable','stripe_rewards_conflict','invalid','demo_commerce_invalid','demo_commerce_conflict','limit','demo_commerce_limit'].includes(e.message)){
    c.d.demo=null;c.demoQuote=null;save();
   }
  }
 }finally{c.busy=false;if(demoLive(c))api.render();}
}
let stripeReturn;
function stripeReturnView(){
 if(cardOrders&&!useStripe)return paymentOff();
 const params=new URLSearchParams(location.hash.split('?')[1]||''),id=params.get('order');
 const actor=api.state.localUserId;
 const frame=x=>'<main class="screen has-nav se-real-checkout">'+api.referenceCompactHeading('გადახდის შედეგი','orders')+
  '<div class="se-pay-layout"><section class="se-co-card se-pay-receipt">'+x+'</section></div></main>';
 if(!useStripe||!uuid(id))return frame('<h2>გვერდი მიუწვდომელია</h2>');
 if(window.ShopEasyAccountLoading)return frame('<p role="status">ანგარიში მოწმდება…</p>');
 if(!actor)return frame('<h2>შედი საკუთარ ანგარიშში</h2><a href="#/login" class="btn btn-white">შესვლა</a>');
 if(stripeReturn?.id!==id||stripeReturn.actor!==actor){
  stripeReturn={id,actor,state:'pending',busy:false,cameBack:params.get('cancelled')==='1',checks:0};
  const r=stripeReturn;queueMicrotask(()=>void refreshStripeReturn(r,'status'));
 }
 const r=stripeReturn;
 if(r.state==='paid')return frame('<div class="se-pay-result-head" data-tone="positive" role="status"><span aria-hidden="true">✓</span><div><h2>გადახდა დადასტურებულია</h2><p>მაღაზიასა და ადმინს შეკვეთის შეტყობინება მიუვიდათ. რეალური თანხა არ ჩამოჭრილა.</p></div></div><a class="btn btn-purple" href="#/demo-order?id='+id+'&role=buyer">შეკვეთისა და მიწოდების ნახვა</a>');
 if(r.state==='expired')return frame('<div class="se-pay-result-head" data-tone="warning"><span aria-hidden="true">!</span><div><h2>გადახდა არ დასრულებულა</h2><p>შეკვეთა გაუქმდა ან ვადა გავიდა. დაჯავშნილი მარაგი გათავისუფლდა.</p></div></div><a class="btn btn-white" href="#/cart">კალათაში დაბრუნება</a>');
 if(r.state==='reconciliation_required')return frame('<div class="se-pay-result-head" data-tone="warning"><span aria-hidden="true">!</span><div><h2>გადახდა გადასამოწმებელია</h2><p>ხელახლა არ გადაიხადო. შეკვეთის ნომერია '+safe(id)+'.</p></div></div>');
 const disabled=r.busy?' disabled':'';
 return frame('<div class="se-pay-result-head" role="status"><span aria-hidden="true">…</span><div><h2>'+(r.cameBack?'გადახდა ჯერ არ დასრულებულა':'Stripe-ის პასუხს ვამოწმებთ')+'</h2><p>'+ (r.cameBack?'იმავე შეკვეთის გადახდას შეგიძლია დაუბრუნდე.':'ჯერ არ გადაიხადო ხელახლა. დადასტურება ამავე გვერდზე გამოჩნდება.')+'</p></div></div>'+
  (r.error?'<p role="alert">სტატუსი ვერ ჩაიტვირთა. განაახლე ან ნახე „ჩემი შეკვეთები“.</p>':'')+
  '<div class="se-pay-actions">'+(r.cameBack?'<button class="btn btn-purple" type="button" data-stripe-return="resume"'+disabled+'>გადახდის გაგრძელება</button>':'')+
  '<button class="btn btn-white" type="button" data-stripe-return="status"'+disabled+'>სტატუსის განახლება</button>'+
  '<button class="btn btn-white" type="button" data-stripe-return="cancel"'+disabled+'>შეკვეთის გაუქმება</button></div>');
}
async function refreshStripeReturn(r,operation){
 const active=()=>r&&stripeReturn===r&&route()===stripeRoute&&api.state.localUserId===r.actor;
 if(!active()||r.busy)return;
 r.busy=true;r.error=false;
 try{
  const result=await request({action:operation,id:r.id},AbortSignal.timeout(14000),stripeUrl);
  if(operation==='resume'){
   const dest=new URL(result.url);
   if(dest.origin!=='https://checkout.stripe.com'||dest.username||dest.password||
     !/^\/(?:c|g)\/pay\/cs_test_[A-Za-z0-9]+$/.test(dest.pathname))throw Error('stripe_redirect_invalid');
   if(active())location.assign(dest.href);
   return;
  }
  if(!['pending','paid','expired','reconciliation_required'].includes(result.state))throw Error('stripe_unknown_status');
  if(active()){
   r.state=result.state;
   const saved=read();
   if(['paid','expired'].includes(result.state)&&saved?.demo?.id===r.id){
    if(result.state==='paid')saved.demo.state='paid';else saved.demo=null;
    save();
   }
  }
 }catch{if(active())r.error=true;}
 finally{
  r.busy=false;
  if(active()){
   api.render();
   clearTimeout(r.checkTimer);
   if(operation==='status'&&!r.cameBack&&!r.error&&r.state==='pending'&&r.checks<3)
    r.checkTimer=setTimeout(()=>void refreshStripeReturn(r,'status'),[2200,4000,7000][r.checks++]);
  }
 }
}
api.views[stripeRoute]=stripeReturnView;
if(cardOrders){
 root.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-stripe-return]');
  if(button)void refreshStripeReturn(stripeReturn,button.dataset.stripeReturn);
 });
}
const mainTestKey='se_trial_selection_v2';
let testDraft,testBusy=false,testError='',testReceipt=null;
const testActor=()=>api.state.localUserId||null;
const hostedTestUrl=value=>{
 try{
  const u=new URL(value);
  return u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&
   /^\/(?:c|g)\/pay\/cs_test_[a-zA-Z0-9]{10,250}$/.test(u.pathname)&&
   u.href.length<6000?u.href:null;
 }catch{return null;}
};
function storeMainTest(){
 try{
  if(testDraft)sessionStorage.setItem(mainTestKey,JSON.stringify(testDraft));
  else sessionStorage.removeItem(mainTestKey);
 }catch{}
}
function beginMainTest(selection,back){
 const items=cleanIntent(selection);
 if(!items){api.toast('გადაამოწმე არჩეული პროდუქტი და რაოდენობა.');return;}
 const old=getMainTest();
 if(!(window.ShopEasyIntegratedTrial===true&&testActor()&&old?.actor===testActor()&&old?.hosted&&
     hostedTestUrl(old.hosted)&&marketplaceKey(old.items)===marketplaceKey(items))){
  testDraft={items,at:Date.now(),nonce:crypto.randomUUID(),back:back==='detail'?'detail':'cart',actor:testActor()};
  storeMainTest();
 }
 clearTimeout(testReceipt?.retry);testReceipt=null;testError='';
 api.go(demoRoute);
}
function getMainTest(){
 if(!testDraft)try{testDraft=JSON.parse(sessionStorage.getItem(mainTestKey)||'null');}catch{}
 if(!testDraft)return null;
 if(!Number.isFinite(testDraft.at)||Date.now()-testDraft.at>60*60_000||Date.now()-testDraft.at<0||!uuid(testDraft.nonce)||!cleanIntent(testDraft)){
  testDraft=null;trialDelivery=null;storeMainTest();return null;
 }
 if(testDraft.actor&&testDraft.actor!==testActor())return null;
 return testDraft;
}
function releaseHostedTest(session,expired){
 const d=getMainTest(),url=hostedTestUrl(d?.hosted);
 if(!url||!new URL(url).pathname.endsWith('/'+session))return;
 if(expired){delete d.hosted;d.nonce=crypto.randomUUID();}
 else testDraft=null;
 storeMainTest();
}
const currentMainTest=()=>['checkout',demoRoute].includes(route());
async function mainTrialRequest(payload){
 const integrated=window.ShopEasyIntegratedTrial===true;
 const result=await fetch(integrated?'/api/v1/account/storefront-rehearsal':window.ShopEasyTrialCheckout,{method:'POST',credentials:integrated?'same-origin':'omit',cache:'no-store',redirect:'error',
   referrerPolicy:'no-referrer',signal:AbortSignal.timeout(24000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const data=await result.json().catch(()=>({}));
 if(!result.ok)throw Error(data.error||'test_payment_unavailable');
 return data;
}
function mainTestReturn(x){
 if(testReceipt!==x||x.state!=='waiting')return;
 void mainTrialRequest({action:'status',session:x.session,proof:x.proof}).then(d=>{
  if(!['paid','pending','expired'].includes(d.state)||!Number.isSafeInteger(d.amount)||d.amount<1||
    window.ShopEasyIntegratedTrial&&d.state==='paid'&&(!Array.isArray(d.orders)||!d.orders.length||d.orders.some(id=>!uuid(id))))throw Error();
  if(testReceipt!==x||x.actor!==api.state.localUserId)return;
  Object.assign(x,d);
  if(d.state==='paid'||d.state==='expired')releaseHostedTest(x.session,d.state==='expired');
  if(window.ShopEasyIntegratedTrial&&d.state==='pending'&&(x.checks||0)<3){
   const delay=[1600,3200,6200][x.checks||0];x.checks=(x.checks||0)+1;
   x.retry=setTimeout(()=>{
    if(currentMainTest()&&testReceipt===x&&x.state==='pending'&&x.actor===api.state.localUserId){x.state='waiting';mainTestReturn(x);}
   },delay);
  }
 }).catch(e=>{
  if(testReceipt!==x||x.actor!==api.state.localUserId)return;
  x.state=e.message==='trial_receipt_not_found'?'unlinked':e.message==='trial_provider_expired'?'expired':'error';
  if(x.state==='expired')releaseHostedTest(x.session,true);
 }).finally(()=>{if(currentMainTest()&&testReceipt===x)api.render();});
}
const trialDeliveryMethods={courier:'კურიერი',post:'ფოსტა',express:'ექსპრესი'};
const trialCityKey=c=>c.country+'|'+c.city;
let trialDelivery=null;
async function trialDeliveryFetch(path,params){
 const response=await fetch('/api/v1/marketplace/'+path+'?'+new URLSearchParams(params),{
  cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('delivery_rate_failed');
 return response.json();
}
function trialDeliveryQuote(d,products,restart=false){
 if(!d||!d.items.every(l=>products.has(l.productId)))return null;
 if(trialDelivery?.draft===d&&!restart)return trialDelivery;
 const stores=new Map();
 for(const l of d.items){
  const p=products.get(l.productId),k=p.sellerId||p.id;
  if(!stores.has(k))stores.set(k,{id:p.id,name:p.sellerName||'მაღაზია'});
 }
 const t=trialDelivery={draft:d,stores:[...stores.values()],cities:null,selected:'',results:null,error:false};
 const validCity=c=>c&&/^[A-Z]{2}$/.test(c.country||'')&&typeof c.city==='string'&&c.city.length>0&&c.city.length<=100;
 void Promise.all(t.stores.map(s=>trialDeliveryFetch('delivery-cities',{productId:s.id}))).then(rows=>{
  const citySets=rows.map(r=>new Map((Array.isArray(r?.cities)?r.cities:[]).slice(0,200).filter(validCity).map(c=>[trialCityKey(c),c])));
  t.cities=[...citySets[0]].filter(([k])=>citySets.every(set=>set.has(k))).map(([,c])=>c);
 }).catch(()=>{t.error=true;}).finally(()=>{if(trialDelivery===t&&currentMainTest())api.render();});
 return t;
}
async function setTrialDelivery(t,key){
 if(!t||trialDelivery!==t)return;
 const city=t.cities?.find(c=>trialCityKey(c)===key);
 t.selected=city?key:'';t.results=null;t.rateError=false;api.render();
 if(!city)return;
 const stamp=t.stamp=Symbol();
 try{
  const result=await Promise.all(t.stores.map(s=>trialDeliveryFetch('delivery-quote',{productId:s.id,country:city.country,city:city.city})));
  if(trialDelivery!==t||t.stamp!==stamp||t.selected!==key)return;
  t.results=result.map((r,i)=>{
   const rates=r?.status==='available'&&Array.isArray(r.options)?r.options.filter(x=>x&&Object.hasOwn(trialDeliveryMethods,x.method)&&
    x.currency==='GEL'&&Number.isFinite(x.fee)&&x.fee>=0&&Number.isSafeInteger(x.minDays)&&Number.isSafeInteger(x.maxDays)&&
    x.minDays>=0&&x.maxDays>=x.minDays&&x.maxDays<=365):[];
   return {name:t.stores[i].name,rates};
  });
 }catch{if(trialDelivery===t&&t.stamp===stamp&&t.selected===key)t.rateError=true;}
 finally{if(trialDelivery===t&&t.stamp===stamp&&t.selected===key&&currentMainTest())api.render();}
}
function trialDeliveryMarkup(t){
 const message=!t?'':t.error?'ქალაქების სიის ჩატვირთვა ვერ მოხერხდა.':t.cities===null?'მიწოდების ქალაქები იტვირთება…':
  !t.cities.length?'ამ არჩევანისთვის გამოქვეყნებული საკურიერო ტარიფი არ არის.':t.rateError?'ტარიფი ვერ ჩაიტვირთა.':t.selected&&!t.results?'ტარიფი მოწმდება…':'';
 const quote=t?.results?.map(s=>'<li><strong>'+safe(s.name)+'</strong><span>'+
  (s.rates.length?s.rates.map(x=>safe(trialDeliveryMethods[x.method]+' · '+api.pound(x.fee,'GEL')+' · '+
    (x.minDays===x.maxDays?(x.minDays===0?'იმავე დღეს':x.minDays+' დღე'):x.minDays+'–'+x.maxDays+' დღე'))).join('<br>'):
   'ხელმისაწვდომი ტარიფი ვერ მოიძებნა.')+'</span></li>').join('')||'';
 return '<section class="se-trial-delivery"><h3>მიწოდების წინასწარი პირობები</h3>'+
  (t?.cities?.length?'<label>მიწოდების ქალაქი<select data-trial-city aria-label="მიწოდების ქალაქი"><option value="">აირჩიე ქალაქი</option>'+
   t.cities.map(c=>'<option value="'+safe(trialCityKey(c))+'"'+(t.selected===trialCityKey(c)?' selected':'')+'>'+safe(c.city+(c.country==='GE'?'':' ('+c.country+')'))+'</option>').join('')+'</select></label>':'')+
  '<p role="status">'+safe(message)+'</p>'+(quote?'<ul>'+quote+'</ul>':'')+
  (t?.error||t?.rateError?'<button class="btn btn-white" type="button" data-main-test="delivery-retry">ტარიფის ხელახლა შემოწმება</button>':'')+
  '<p>ადგილზე გატანის პირობები მაღაზიასთან შეათანხმე. ეს ტარიფები საცდელ ჯამს არ ემატება და მიწოდება არ იწყება.</p></section>';
}
root.addEventListener('change',e=>{
 if(e.target.matches('[data-trial-city]'))void setTrialDelivery(trialDelivery,e.target.value);
});
function mainTestView(){
 const d=getMainTest();
 const id=d?.back==='detail'&&d.items[0]?.productId;
 const back=id?'detail?id='+encodeURIComponent(id):'cart';
 const params=new URLSearchParams(location.hash.split('?')[1]||'');
 const proof=params.get('trial'),session=params.get('session');
 const shell=(title,body)=>'<main class="screen has-nav se-real-checkout">'+api.referenceCompactHeading(title,back)+body+'</main>';
 const backLink='<a class="btn btn-white" href="#/'+safe(back)+'">'+(id?'პროდუქტზე დაბრუნება':'კალათაში დაბრუნება')+'</a>';
 const integrated=window.ShopEasyIntegratedTrial===true;
 if(integrated&&window.ShopEasyAccountLoading)return shell('გადახდა','<p role="status">ანგარიში მოწმდება…</p>');
 if(integrated&&!api.state.localUserId)return shell('გადახდა','<section class="se-co-card"><h2>შედი შეკვეთის გასაფორმებლად</h2><p>შეკვეთა შენს ანგარიშში გამოჩნდება. რეალური თანხა არ ჩამოგეჭრება.</p><button class="btn btn-purple" type="button" data-main-test="login">ანგარიშში შესვლა</button>'+backLink+'</section>');
 if(/^[a-f0-9]{64}$/.test(proof||'')&&/^cs_test_[a-zA-Z0-9]{10,250}$/.test(session||'')){
  if(testReceipt?.session!==session||testReceipt?.proof!==proof||testReceipt?.actor!==api.state.localUserId){
   testReceipt={session,proof,actor:api.state.localUserId,state:'waiting'};const x=testReceipt;queueMicrotask(()=>mainTestReturn(x));
  }
  const r=testReceipt, headings={waiting:'გადახდას ვამოწმებთ',pending:'გადახდა ჯერ არ დასრულებულა',paid:'სატესტო გადახდა წარმატებულია',expired:'გადახდის სესია დასრულდა',error:'სტატუსის შემოწმება ვერ მოხერხდა',unlinked:'ამ ანგარიშზე შეკვეთა ვერ მოიძებნა'};
  return shell('სატესტო გადახდა','<section class="se-co-card se-pay-receipt" aria-live="polite"><span>Stripe Sandbox</span><h2>'+headings[r.state]+'</h2>'+
   (r.state==='paid'?'<p><strong>'+safe(money(r.amount,'GEL'))+'</strong> · '+(integrated?'შეკვეთა მიღებულია. მაღაზიასა და ადმინს გაეგზავნათ შეტყობინება. თანხა არ ჩამოჭრილა.':'თანხა არ ჩამოჭრილა და რეალური შეკვეთა არ შექმნილა.')+'</p>'+
    (integrated?'<a class="btn btn-purple" href="#/orders">ჩემი შეკვეთები</a>':''):
    r.state==='unlinked'?'<p>გამოიყენე ის ანგარიში, რომლითაც გადახდა დაიწყე. წინა ვერსიაში გაკეთებული საცდელი გადახდები შეკვეთად არ ითვლება.</p>':'<p>ნამდვილი მარაგი და კალათა არ შეცვლილა.</p>')+
   (['pending','error'].includes(r.state)?'<button class="btn btn-purple" type="button" data-main-test="refresh">სტატუსის განახლება</button>':'')+
   (integrated&&r.state==='pending'&&d?.actor===testActor()&&hostedTestUrl(d.hosted)?'<button class="btn btn-white" type="button" data-main-test="resume">იგივე გადახდის გაგრძელება</button>':'')+backLink+'</section>');
 }
 if(!d)return shell('სატესტო გადახდა','<section class="se-co-card"><h2>ჯერ აირჩიე პროდუქტი</h2><p>გახსენით პროდუქტი ან მონიშნეთ ნივთები კალათაში.</p>'+backLink+'</section>');
 const products=new Map((api.state.items||[]).map(p=>[p.id,p]));
 const hosted=integrated&&d.actor===testActor()&&hostedTestUrl(d.hosted);
 if(hosted)return shell('სატესტო გადახდა','<section class="se-co-card se-main-test"><span class="se-main-test-badge">Stripe Sandbox</span>'+
  '<h2>განაგრძე დაწყებული გადახდა</h2><p>იგივე საცდელი გადახდა გაიხსნება. ახალი შეკვეთა ან ჩამოჭრა არ დაიწყება.</p>'+
  '<div class="se-pay-actions"><button class="btn btn-purple" type="button" data-main-test="resume">იგივე გადახდის გაგრძელება</button>'+backLink+'</div></section>');
 const delivery=integrated?trialDeliveryMarkup(trialDeliveryQuote(d,products)):'';
 const lines=d.items.map(l=>{const p=products.get(l.productId);
  const title=p?.title||l.productId, resolved=p&&window.ShopVariants?.resolve(p,Object.fromEntries(l.options));
  return {title,details:l.options.map(v=>v[1]).join(' · '),quantity:l.quantity,price:resolved?.price,currency:p?.currency};});
 const total=lines.every(l=>Number.isFinite(l.price)&&l.currency==='GEL')?lines.reduce((n,l)=>n+l.price*l.quantity,0):null;
 return shell('სატესტო გადახდა','<section class="se-co-card se-main-test" aria-labelledby="se-main-test-title"><span class="se-main-test-badge">Stripe Sandbox</span>'+
 '<h2 id="se-main-test-title">შენი არჩევანი</h2><p>ბარათის ფორმა გაიხსნება Stripe-ზე ამავე ნივთებისთვის. გამოიყენე მხოლოდ სატესტო ბარათი.</p>'+
 '<ul>'+lines.map(l=>'<li><div><strong>'+safe(l.title)+'</strong><small>'+safe([l.details,l.quantity+' ც.'].filter(Boolean).join(' · '))+'</small></div>'+
  (Number.isFinite(l.price)?'<strong>'+safe(api.pound(l.price*l.quantity,l.currency))+'</strong>':'')+'</li>').join('')+'</ul>'+
 delivery+(total!==null?'<p class="se-main-test-total"><strong>სატესტო ჯამი</strong><strong>'+safe(api.pound(total,'GEL'))+'</strong></p>':'')+
 '<p class="se-main-test-note">თანხა არ ჩამოგეჭრება, ნივთი არ დაიჯავშნება და არ გაიგზავნება.</p>'+
 '<div class="se-pay-actions"><button class="btn btn-purple" type="button" data-main-test="start"'+(testBusy?' disabled':'')+'>'+(testBusy?'Stripe იტვირთება…':'გაგრძელება Stripe-ზე')+'</button>'+backLink+'</div>'+
 '<p role="status">'+safe(testError||(params.has('testCanceled')?'გადახდა შეწყდა. შეგიძლია ხელახლა სცადო.':''))+'</p></section>');
}
root.addEventListener('click',async e=>{
 const action=e.target.closest?.('[data-main-test]')?.dataset.mainTest;
 if(!currentMainTest()||!(window.ShopEasyTrialCheckout||window.ShopEasyIntegratedTrial)||!action)return;
 if(action==='login'){
  const q=new URLSearchParams(location.hash.split('?')[1]||''),trial=q.get('trial'),session=q.get('session');
  const next=/^[a-f0-9]{64}$/.test(trial||'')&&/^cs_test_[a-zA-Z0-9]{10,250}$/.test(session||'')?demoRoute+'?trial='+trial+'&session='+session:demoRoute;
  try{sessionStorage.setItem('se_trial_login_resume',next);}catch{}
  api.go('login');return;
 }
 if(action==='refresh'&&testReceipt){clearTimeout(testReceipt.retry);testReceipt.state='waiting';mainTestReturn(testReceipt);api.render();return;}
 const d=getMainTest();
 if(action==='delivery-retry'&&d){
  if(trialDelivery?.rateError)void setTrialDelivery(trialDelivery,trialDelivery.selected);
  else {trialDeliveryQuote(d,new Map((api.state.items||[]).map(p=>[p.id,p])),true);api.render();}
  return;
 }
 if(action==='resume'){
  const url=window.ShopEasyIntegratedTrial===true&&d?.actor===testActor()&&hostedTestUrl(d?.hosted);
  if(url)location.assign(url);return;
 }
 if(action!=='start'||!d||testBusy)return;
 const integrated=window.ShopEasyIntegratedTrial===true,actor=testActor();
 if(integrated&&!actor)return;
 if(integrated&&d.actor===actor&&hostedTestUrl(d.hosted)){location.assign(hostedTestUrl(d.hosted));return;}
 if(integrated){d.actor=actor;storeMainTest();}
 testBusy=true;testError='';api.render();
 try{
  const result=await mainTrialRequest({action:'start',nonce:d.nonce,items:d.items});
  const url=hostedTestUrl(result.url);if(!url)throw Error('trial_invalid_redirect');
  if(testDraft===d&&(!integrated||actor===testActor())){
   if(integrated)d.hosted=url;else d.nonce=crypto.randomUUID();
   storeMainTest();if(currentMainTest())location.assign(url);
  }
 }catch(e){
  testError=e.message==='seller_orders_paused'?'მაღაზია ამჟამად ახალ შეკვეთებს არ იღებს.':e.message==='trial_already_started'?'ამ არჩევანზე გადახდა უკვე დაწყებულია. გადაამოწმე Stripe-ის გახსნილი გვერდი ან დაბრუნდი გადახდის ბმულით.':[
   'trial_selection_changed','test_invalid_selection'].includes(e.message)?'ფასი, ვარიანტი ან მარაგი შეიცვალა. დაბრუნდი და გადაამოწმე.':
   e.message==='trial_provider_expired'?'საცდელი გადახდის სერვისის ვადა ამოიწურა.':e.message==='trial_rate_limit'?'ცოტა ხანში სცადე ხელახლა.':'გადახდის გვერდი ვერ გაიხსნა. სცადე ხელახლა.';
 }
 finally{testBusy=false;if(currentMainTest())api.render();}
});
window.addEventListener('eshop-account-changed',()=>{
 if(window.ShopEasyAccountLoading)return;
 // Read even when getMainTest would discard a draft bound to another account.
 if(!testDraft)try{testDraft=JSON.parse(sessionStorage.getItem(mainTestKey)||'null');}catch{}
 if(testDraft?.actor&&testDraft.actor!==testActor()){testDraft=null;trialDelivery=null;storeMainTest();}
 if(testReceipt&&testReceipt.actor!==api.state.localUserId){clearTimeout(testReceipt.retry);testReceipt=null;}
});
const useMainTest=cardOrders&&!useStripe&&Boolean(window.ShopEasyTrialCheckout||window.ShopEasyIntegratedTrial);
api.views.checkout=useMainTest?mainTestView:cardOrders?fillCard:fill;
api.views[demoRoute]=useMainTest?mainTestView:fillCard;
window.ShopEasyCheckout={begin,resumeAfterLogin};
root.addEventListener('click',e=>{
 const button=e.target.closest('[data-checkout-action],[data-act^="checkout-product:"],[data-act^="checkout-group:"],[data-act="checkout-selected"],[data-act="checkout-marketplace"],[data-act="checkout-detail"],[data-act="checkout-test-cart"]');if(!button)return;
 e.preventDefault();e.stopPropagation();
 if(button.dataset.act==='checkout-test-cart'){
  const c=api.checkoutCartGroups?.();
  if(c?.groups?.length&&!c.unavailable?.length&&c.groups.every(g=>g.currency==='GEL'))begin({items:c.groups.flatMap(g=>g.items)},'cart');
  return;
 }
 if(button.dataset.act==='checkout-detail'){begin(api.purchaseDetailSelection?.(),'detail');return;}
 if(button.dataset.act?.startsWith('checkout-product:')){begin(api.checkoutFromCard(button.dataset.act.slice('checkout-product:'.length)),'detail');return;}
 if(button.dataset.act?.startsWith('checkout-group:')){startCartGroup(Number(button.dataset.act.slice('checkout-group:'.length)));return;}
 if(button.dataset.act==='checkout-marketplace'){startMarketplace();return;}
 if(button.dataset.act==='checkout-selected'){begin(api.checkoutFromCart(),'cart');return;}
 const c=context;if(!c||!current(c))return;
 if(button.dataset.checkoutAction==='login'){
  c.d.resume=route();save();api.go('login');
 }else if(button.dataset.checkoutAction==='retry'){
  c.quote=null;void preview(c);api.render();
 }else if(button.dataset.checkoutAction==='submit')void submit(c,button);
 else if(button.dataset.checkoutAction==='quote-demo')void quoteDemo(c);
 else if(button.dataset.checkoutAction==='pay-demo')void payDemo(c);
 else if(button.dataset.checkoutAction==='repeat-marketplace'&&c.d.marketplace&&c.d.demo?.state==='paid'){
  c.d.demo=null;c.d.at=Date.now();save();stop();api.render();
 }
 else if(button.dataset.checkoutAction==='next-split'&&c.d.demo?.state==='paid')nextSplit(c.d);
 else if(button.dataset.checkoutAction==='close-demo-error'){
  c.demoError='';
  const el=button.closest('dialog');el?.close();el?.remove();(root.querySelector('[data-checkout-action="pay-demo"]:not(:disabled)')||root.querySelector('[data-checkout-action="quote-demo"]'))?.focus();
 }
});
root.addEventListener('input',e=>{
 const c=context,field=e.target.dataset?.deliveryAddressField;
 if(c&&e.target.matches?.('[data-demo-coupon]')&&useStripe&&demoLive(c)&&!c.busy&&!c.demoQuoting&&!draftPending(c.d)){
  const value=e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,32);
  if(e.target.value!==value)e.target.value=value;
  c.d.demoOptions={...c.d.demoOptions,coupon:value};save();
  if(c.demoQuote||c.demoQuoteError){c.demoQuote=null;c.demoQuoteError='';api.render();const next=root.querySelector('[data-demo-coupon]');next?.focus();next?.setSelectionRange(value.length,value.length);}
  return;
 }
 if(!c||!field||!Object.hasOwn(addressFields,field)||!demoLive(c)||c.busy)return;
 (c.shippingDraft??={})[field]=e.target.value.slice(0,addressFields[field][3]);
 const status=root.querySelector('[data-delivery-address-error]');if(status)status.textContent='';
});
root.addEventListener('change',e=>{
 const c=context,el=e.target;
 if(!el.matches?.('[data-demo-option]')||!demoLive(c)||c.busy||c.demoQuoting||draftPending(c.d))return;
 const key=el.dataset.demoOption, options={...c.d.demoOptions,...demoOptions(c.d)};
 switch(key){
  case 'promotion':if(!useStripe||c.d.marketplace||!['none','coupon','credit'].includes(el.value))return;
    options.promotion=el.value;if(el.value!=='coupon')delete options.coupon;break;
  case 'delivery':if(!['courier','pickup'].includes(el.value))return;options.delivery=el.value;if(el.value==='pickup'){options.city='';c.shippingDraft=null;}break;
  case 'city':options.city=Object.hasOwn(cities,el.value)?el.value:'';break;
  default:return;
 }
 c.d.demoOptions=options;c.demoQuote=null;c.demoQuoteError='';save();api.render();(key==='promotion'?(el.value==='coupon'?root.querySelector('[data-demo-coupon]'):root.querySelector('[name="stripe-promotion"]:checked')):root.querySelector('[data-demo-option="'+key+'"]'))?.focus();
});
window.addEventListener('hashchange',()=>{if(!['checkout',demoRoute].includes(route()))stop();});
window.addEventListener('eshop-account-changed',()=>{
 const next=api.state.localUserId||null;
 if((lastActor&&lastActor!==next)||(draft?.actor&&draft.actor!==next)){draft=null;save();try{sessionStorage.removeItem(splitKey);sessionStorage.removeItem(marketplaceMemo);}catch{}}
 lastActor=next;stop();
});
})();
