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
 const items=cleanIntent(intent);
 if(!items){api.toast('გადაამოწმე არჩეული პროდუქტი და რაოდენობა.');return;}
 const campaign=items.length===1?window.ShopEasyGrowth?.campaign?.(items[0].productId):null;
 if(marketplace){
  const existing=marketplaceDrafts(api.state.localUserId).find(x=>x.key===marketplaceKey(items));
  if(existing){stop();draft={...existing.d,at:Date.now()};save();api.go(demoRoute);return;}
 }
 stop();draft={items,marketplace,at:Date.now(),back:back==='detail'?'detail':'cart',actor:api.state.localUserId||null,...(uuid(campaign)?{campaign}:{}),...(split?{split}:{})};save();
 api.go(marketplace||eligibleDemo(localPreview(draft))?demoRoute:'checkout',{fresh:true});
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
 if(items.length>10){api.toast('ერთ სატესტო გადახდაზე მაქსიმუმ 10 პოზიცია შეგიძლია აირჩიო.');return;}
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
 if(c.d.marketplace){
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
   !checked?'<p role="status">ფასი და მარაგი მოწმდება…</p>':checked.demoOnly?'<p class="se-co-note">ეს სატესტო პროდუქტია და რეალურ შეკვეთად არ იგზავნება.</p>':
   !checked.orderable?'<p class="se-co-note">არჩეული რაოდენობა მარაგში აღარ არის.</p>':action('შეკვეთის მოთხოვნის გაგზავნა','submit'))+
  '</section><section class="se-co-card se-co-demo"><span>DEMO · რეალური თანხის გარეშე</span><h2>გადახდის სიმულაცია</h2><p>სცადე შეძენა სატესტო ბარათით. რეალური შეკვეთა არ შეიქმნება.</p>'+(eligibleDemo(q)?'<a class="btn btn-purple" href="#/checkout-card">ბარათით გადახდა · DEMO</a>':'<p>სიმულაცია ხელმისაწვდომია შესაბამისი თანხისთვის ლარში.</p>')+'</section></div>');
}
const eligibleDemo=q=>q?.currency==='GEL'&&Number.isSafeInteger(q.totalMinor)&&q.totalMinor>=1&&q.totalMinor<=10000000;
const testCards={
 approve:{number:'4242 4242 4242 4242',label:'წარმატებული ტესტი'},
 decline:{number:'4000 0000 0000 0002',label:'უარყოფილი ტესტი'},
 delay:{number:'4000 0000 0000 3220',label:'დაგვიანებული დადასტურება'}
};
const demoUrl='/api/v1/account/demo-commerce';
const cities={tbilisi:'თბილისი',kutaisi:'ქუთაისი',batumi:'ბათუმი'};
const demoOptions=d=>{
 const options=d.demoOptions||{};
 const delivery=options.delivery==='courier'?'courier':'pickup';
 return {delivery,city:delivery==='courier'&&Object.hasOwn(cities,options.city)?options.city:'',...(options.coupon==='DEMO5'?{coupon:'DEMO5'}:{}),useCredit:options.useCredit===true};
};
const amountsOk=q=>eligibleDemo(q)&&['subtotalMinor','shippingMinor','discountMinor','creditMinor'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)
 &&q.subtotalMinor+q.shippingMinor-q.discountMinor-q.creditMinor===q.totalMinor;
const quoteOk=q=>amountsOk(q)&&typeof q.token==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(q.token);
const draftPending=d=>d.demo?.protocol===2&&uuid(d.demo.id)&&['pending','processing'].includes(d.demo.state)&&quoteOk(d.demo.quote)&&Object.hasOwn(testCards,d.demo.outcome);
const demoLive=c=>current(c)&&route()===demoRoute;
const fmtDemo=n=>safe(money(n,'GEL'));
const getDemoError=e=>({
 declined:'სატესტო ბარათი უარყოფილია. შეგიძლია აირჩიო სხვა სატესტო ბარათი.',
 limit:'ამ ანგარიშზე სატესტო შეკვეთების ლიმიტი ამოიწურა.',
 demo_commerce_limit:'ამ ანგარიშზე სატესტო შეკვეთების ლიმიტი ამოიწურა.',
 expired:'მარაგის დროებითი დაჯავშნა გაუქმდა. გადაამოწმე შეკვეთა და ისევ სცადე.',
 stock:'სატესტო მარაგში არჩეული რაოდენობა აღარ არის.',
 demo_commerce_stock:'სატესტო მარაგში არჩეული რაოდენობა აღარ არის.',
 demo_commerce_stock_unavailable:'სატესტო მარაგი დაკავებულია. შეცვალე რაოდენობა ან მოგვიანებით სცადე.',
 demo_commerce_store_unavailable:'მაღაზია ამჟამად ვერ იღებს შეკვეთას.',
 demo_commerce_conflict:'ამ შეკვეთაზე მოქმედება ვერ შესრულდა. გადაამოწმე შეკვეთის მდგომარეობა.',
 demo_commerce_not_found:'ეს სატესტო შეკვეთა ვერ მოიძებნა. გადაამოწმე პირობები და თავიდან სცადე.',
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
 const c=checkoutContext(d), q=c.quote, demo=d.demo, options=demoOptions(d), pending=draftPending(d);
 const pick=pending?demo.outcome:(c.card||'');
 if(demo?.protocol===2&&demo.state==='paid'&&c.actor&&uuid(demo.id)&&amountsOk(demo.quote)){
  const lines=demo.quote.items,combined=demo.quote.kind==='marketplace_batch';
  return shell('<section class="se-co-card se-pay-receipt" role="status"><span>DEMO · წარმატებული</span><h2>სატესტო შეძენა დადასტურდა</h2><p>თანხა არ ჩამოჭრილა და ნივთები რეალურ შეკვეთად არ ითვლება.</p>'+
   '<div class="se-co-total"><span>სატესტო თანხა</span><strong>'+fmtDemo(demo.quote.totalMinor)+'</strong></div>'+
   (Array.isArray(lines)?demoLines(lines):'')+(combined?demoBreakdown(demo.quote):'')+splitSummary(d,true)+
   '<a class="btn btn-purple" href="#/demo-order?id='+demo.id+'">'+(combined?'შეკვეთებისა და გადახდის ნახვა':'ჩემი სატესტო შეკვეთა')+'</a>'+(combined?action('ახალი სატესტო შეძენის დაწყება','repeat-marketplace'):'')+'<a class="btn btn-white" href="#/'+(combined?'cart':'checkout')+'">'+(combined?'კალათაში დაბრუნება':'შეკვეთის გაფორმებაზე დაბრუნება')+'</a></section>');
 }
 const test=pick?testCards[pick]:null,summary=q||localPreview(d),quote=pending?demo.quote:c.demoQuote;
 const busy=c.busy||c.demoQuoting,locked=busy||pending,disable=locked?' disabled':'',selected=(a,b)=>a===b?' selected':'';
 const dialog=c.demoError?'<dialog class="se-pay-error" aria-labelledby="se-pay-error-title"><h2 id="se-pay-error-title">გადახდა ვერ შესრულდა</h2><p>'+
  safe(getDemoError(c.demoError))+'</p>'+action('დახურვა','close-demo-error',true)+'</dialog>':'';
 if(c.demoError)requestAnimationFrame(()=>{
  const el=root.querySelector('.se-pay-error');if(!demoLive(c)||!el||el.open)return;
  el.addEventListener('cancel',e=>{e.preventDefault();el.querySelector('button').click();},{once:true});el.showModal();
 });
 const step=(index,title)=>'<h3 class="se-pay-step"><span aria-hidden="true">'+index+'</span>'+title+'</h3>';
 const quoteButton=pending?'':'<button type="button" class="btn btn-white se-pay-quote" data-checkout-action="quote-demo"'+(busy||options.delivery==='courier'&&!options.city?' disabled':'')+'>'+(!quote?'გადაამოწმე საბოლოო თანხა':'ჯამის ხელახლა შემოწმება')+'</button>';
 const delivery='<section class="se-pay-fields se-pay-section">'+step(1,'მიწოდება')+
  '<div class="se-pay-fields-grid"><label>მიწოდების მეთოდი<select aria-label="მიწოდების მეთოდი" data-demo-option="delivery"'+disable+'>'+
   '<option value="pickup"'+selected(options.delivery,'pickup')+'>ადგილზე გატანა (ტესტი)</option>'+
   '<option value="courier"'+selected(options.delivery,'courier')+'>კურიერი (ტესტი)</option></select></label>'+
  (options.delivery==='courier'?'<label>სატესტო ქალაქი<select aria-label="სატესტო ქალაქი" data-demo-option="city"'+disable+'>'+
   '<option value=""'+selected(options.city,'')+'>აირჩიე ქალაქი</option>'+
   Object.entries(cities).map(([v,n])=>'<option value="'+v+'"'+selected(options.city,v)+'>'+n+'</option>').join('')+'</select></label>':'')+'</div>'+
  '<details class="se-pay-perks"'+(c.perksOpen??Boolean(options.coupon||options.useCredit)?' open':'')+'><summary>კუპონი და კრედიტი'+(options.coupon||options.useCredit?'<span>არჩეულია</span>':'')+'</summary>'+
  '<div class="se-pay-fields-grid"><label>სატესტო კუპონი<select aria-label="სატესტო კუპონი" data-demo-option="coupon"'+disable+'>'+
  '<option value=""'+selected('',options.coupon||'')+'>კუპონის გარეშე</option><option value="DEMO5"'+selected('DEMO5',options.coupon)+'>DEMO5</option></select></label>'+
  '<label class="se-pay-check"><input type="checkbox" data-demo-option="useCredit"'+disable+(options.useCredit?' checked':'')+'><span>სატესტო კრედიტის გამოყენება</span></label></div></details></section>';
 const payment='<section class="se-pay-fields se-pay-section">'+step(2,'სატესტო ბარათი')+
  '<div class="se-pay-bank-preview" data-card-state="'+(pick||'empty')+'"><div class="se-pay-bank-head"><span class="se-pay-chip" aria-hidden="true">▰</span><strong>EasyShop Test</strong><span>DEMO</span></div>'+
  '<label class="se-pay-bank-number"><span>ბარათის ნომერი</span><input type="text" readonly autocomplete="off" tabindex="-1" aria-label="ბარათის ნომერი" value="'+(test?test.number:'')+'" placeholder="•••• •••• •••• ••••"></label>'+
  '<small>'+(!test?'აირჩიე სცენარი ქვემოთ':test.label)+'</small></div>'+
  '<label class="se-pay-picker">სცენარი<select aria-label="სატესტო ბარათი" data-checkout-card'+disable+
   '><option value=""'+(!pick?' selected':'')+' disabled>აირჩიე სატესტო სცენარი</option>'+
   Object.entries(testCards).map(([v,t])=>'<option value="'+v+'"'+selected(pick,v)+'>'+t.label+'</option>').join('')+
   '</select></label></section>';
 const total='<section class="se-pay-fields se-pay-section se-pay-final">'+step(3,'შეჯამება და დადასტურება')+
   (quote?demoTotals(quote):eligibleDemo(summary)?'<div class="se-co-total se-pay-estimate"><span>ნივთების წინასწარი ჯამი</span><strong>'+fmtDemo(summary.totalMinor)+'</strong></div>':'')+
   (c.demoQuoting?'<p role="status">ჯამი მოწმდება…</p>':'')+
   (c.demoQuoteError?'<p class="se-pay-processing" role="alert">'+safe(getDemoError(c.demoQuoteError))+'</p>':'')+
   (pending?'<p class="se-pay-processing" role="status">ვამოწმებთ ამავე შეკვეთის სტატუსს. ახალი გადახდა არ იქმნება.</p>':'')+
   '<div class="se-pay-actions">'+(!quote||c.demoQuoting||c.demoQuoteError?quoteButton:'')+
   '<button type="button" class="btn btn-purple se-pay-confirm" data-checkout-action="pay-demo"'+(!test||busy||!quote?' disabled':'')+'>'+
   (c.busy?'დადასტურებას ველოდებით…':pending?'გადახდის სტატუსის შემოწმება':'სატესტო გადახდის დადასტურება')+'</button></div>'+
   (!quote&&!busy?'<p class="se-pay-helper">ჯერ გადაამოწმე ჯამი, შემდეგ დაადასტურე სატესტო გადახდა.</p>':'')+'</section>';
 const hasLines=Array.isArray(summary?.lines)&&summary.lines.length>0;
 return shell('<section class="se-co-card se-pay-card"><header class="se-pay-mast"><span class="se-pay-demo">DEMO · რეალური თანხის გარეშე</span>'+
  '<h2>შეკვეთის გაფორმება</h2><p>გამოიყენე მხოლოდ სატესტო ბარათი. ნამდვილ მონაცემებს არ ვითხოვთ.</p>'+
  (hasLines?'<details class="se-pay-order-items"><summary>შენი ნივთები <span>'+summary.lines.length+' პოზიცია</span></summary>'+demoLines(summary.lines)+'</details>':'')+'</header>'+
  (d.marketplace?'<p class="se-pay-split-status"><strong>ერთი სატესტო გადახდა</strong> · შეკვეთები, მიწოდება და დაბრუნებები თითოეულ მაღაზიას ცალ-ცალკე აქვს.</p>':splitSummary(d))+
  (!c.actor?action('შესვლა და გაგრძელება','login',true):
   c.error&&!pending?'<p role="alert">'+safe(errText(c.error))+'</p>'+action('ხელახლა შემოწმება','retry'):
   !q&&!pending?'<p role="status">შეკვეთა მოწმდება…</p>':
   !pending&&(!eligibleDemo(q)||(!q.orderable&&!q.demoOnly))?'<p role="alert">ამ არჩევანზე სატესტო გადახდა მიუწვდომელია.</p>':
    '<div class="se-pay-workflow">'+delivery+payment+total+'</div>')+
  (d.marketplace?'<a class="se-pay-secondary" href="#/cart">კალათაში დაბრუნება</a>':'<a class="se-pay-secondary" href="#/checkout">შეკვეთის გაფორმება გადახდის გარეშე</a>')+'</section>'+dialog);
}
function demoLines(lines){
 if(!Array.isArray(lines))return '';
 return '<ul class="se-pay-selection" aria-label="არჩეული ნივთები">'+lines.map(l=>'<li>'+safe(l.title)+' · '+safe(String(l.quantity))+' ცალი</li>').join('')+'</ul>';
}
function eta(q){
 const {minDays,maxDays}=q;
 if(!Number.isInteger(minDays)||!Number.isInteger(maxDays)||minDays<0||maxDays<minDays||maxDays>90)return '';
 const label=minDays===0&&maxDays===1?'დღეს ან მომდევნო სამუშაო დღეს':minDays===0&&maxDays===0?'დღეს':
  minDays===maxDays?minDays+' სამუშაო დღე':minDays+'–'+maxDays+' სამუშაო დღე';
 return '<p class="se-pay-eta"><strong>სატესტო ვადა:</strong> '+label+'. ეს არ არის რეალური მიწოდების დაპირება.</p>';
}
function demoBreakdown(q){
 const groups=Array.isArray(q.groups)?q.groups:[];
 if(groups.length<2)return '';
 return '<div class="se-pay-split-status"><strong>ჯამი მაღაზიების მიხედვით</strong><ul class="se-pay-selection">'+groups.map((g,i)=>
  '<li>'+safe(g.storeName||'მაღაზია '+(i+1))+' · '+fmtDemo(g.totalMinor)+(g.shippingMinor?' ('+(g.shippingSource==='store_rate'?'მაღაზიის ტარიფი ':'სატესტო მიწოდება ')+fmtDemo(g.shippingMinor)+')':'')+'</li>').join('')+'</ul></div>';
}
function demoTotals(q){
 return '<dl class="se-pay-breakdown">'+[['ნივთების ჯამი',q.subtotalMinor],[q.shippingSource==='store_rate'?'მიწოდება · მაღაზიის ტარიფი':'მიწოდება · სატესტო',q.shippingMinor],['სატესტო ფასდაკლება',-q.discountMinor],['სატესტო კრედიტი',-q.creditMinor]].map(([label,n])=>'<div><dt>'+label+'</dt><dd>'+fmtDemo(n)+'</dd></div>').join('')+'</dl>'+
  '<div class="se-co-total"><span>სატესტო ჯამი</span><strong>'+fmtDemo(q.totalMinor)+'</strong></div>'+demoBreakdown(q)+eta(q);
}
async function quoteDemo(c){
 if(!demoLive(c)||!c.actor||c.busy||c.demoQuoting||draftPending(c.d))return;
 const options=demoOptions(c.d);if(options.delivery==='courier'&&!options.city)return;
 c.demoQuoting=true;c.demoQuote=null;c.demoQuoteError='';api.render();
 try{
  const result=await request({action:'quote',items:c.d.items,...options},AbortSignal.any([c.controller.signal,AbortSignal.timeout(10000)]),demoUrl);
  if(!demoLive(c))return;
  if(result.mode!=='demo'||!quoteOk(result.quote))throw Error('request_failed');
  c.demoQuote=result.quote;
 }catch(e){if(demoLive(c))c.demoQuoteError=e.message||'request_failed';}
 finally{c.demoQuoting=false;if(demoLive(c)){
  api.render();
  requestAnimationFrame(()=>{
   if(!demoLive(c))return;
   const selector=c.demoQuote?(c.card?'[data-checkout-action="pay-demo"]':'[data-checkout-card]'):'[data-checkout-action="quote-demo"]';
   root.querySelector(selector)?.focus({preventScroll:true});
  });
 }}
}
async function payDemo(c){
 const old=draftPending(c.d)?c.d.demo:null,outcome=old?.outcome||c.card,q=old?.quote||c.demoQuote;
 if(!demoLive(c)||!c.actor||!Object.hasOwn(testCards,outcome)||!quoteOk(q)||c.busy||c.demoQuoting||c.d.demo?.state==='paid'&&c.d.demo.protocol===2)return;
 c.busy=true;c.demoError='';
 const id=old?.id||crypto.randomUUID();
 const demo=c.d.demo={protocol:2,outcome,id,quote:q,state:old?.state||'pending',created:old?.created===true};
 c.d.at=Date.now();save();api.render();
 const signal=AbortSignal.any([c.controller.signal,AbortSignal.timeout(14000)]);
 try{
  if(!demo.created){
   const initial=await request({action:'create',id,items:c.d.items,...demoOptions(c.d),expected:q.token,outcome},signal,demoUrl);
   if(initial.mode!=='demo'||initial.order?.id!==id)throw Error('request_failed');
   demo.created=true;save();
  }
  if(!demoLive(c))return;
  const result=await request({action:'pay',id},signal,demoUrl);
  if(!demoLive(c))return;
  const state=result.order?.paymentStatus;
  if(result.mode!=='demo'||result.order?.id!==id||!['paid','declined','pending','processing','expired'].includes(state))throw Error('request_failed');
  if(['declined','expired'].includes(state)){
   c.d.demo=null;c.demoError=state;if(state==='expired')c.demoQuote=null;
  }else if(state==='paid'){
   demo.state='paid';c.d.at=Date.now();
  }else{demo.state=state;}
  save();
 }catch(e){
  if(demoLive(c)){
   c.demoError=e.message||'request_failed';
   if(e.message==='demo_commerce_not_found'||!demo.created&&['price_changed','demo_commerce_price_changed','purchase_checkout_price_changed','purchase_checkout_demo_only','purchase_chat_stock_limit','purchase_chat_product_unavailable','stock','demo_commerce_stock','demo_commerce_stock_unavailable','demo_commerce_store_unavailable','invalid','demo_commerce_invalid','demo_commerce_conflict','limit','demo_commerce_limit'].includes(e.message)){
    c.d.demo=null;c.demoQuote=null;save();
   }
  }
 }finally{c.busy=false;if(demoLive(c))api.render();}
}
api.views.checkout=fill;
api.views[demoRoute]=fillCard;
window.ShopEasyCheckout={begin,resumeAfterLogin};
root.addEventListener('click',e=>{
 const button=e.target.closest('[data-checkout-action],[data-act^="checkout-product:"],[data-act^="checkout-group:"],[data-act="checkout-selected"],[data-act="checkout-marketplace"]');if(!button)return;
 e.preventDefault();e.stopPropagation();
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
  const el=button.closest('dialog');el?.close();el?.remove();root.querySelector('[data-checkout-card]')?.focus();
 }
});
root.addEventListener('toggle',e=>{
 const c=context;
 if(!c||!e.target.matches?.('.se-pay-perks')||!demoLive(c))return;
 c.perksOpen=e.target.open;
},true);
root.addEventListener('change',e=>{
 const c=context,el=e.target;
 if(!el.matches?.('[data-checkout-card],[data-demo-option]')||!demoLive(c)||c.busy||c.demoQuoting||draftPending(c.d))return;
 if(el.matches('[data-checkout-card]')){
  if(!Object.hasOwn(testCards,el.value))return;
  c.card=el.value;api.render();root.querySelector('[data-checkout-card]')?.focus();return;
 }
 const key=el.dataset.demoOption, options=demoOptions(c.d);
 switch(key){
  case 'delivery':if(!['courier','pickup'].includes(el.value))return;options.delivery=el.value;if(el.value==='pickup')options.city='';break;
  case 'city':options.city=Object.hasOwn(cities,el.value)?el.value:'';break;
  case 'coupon':if(el.value==='DEMO5')options.coupon='DEMO5';else delete options.coupon;break;
  case 'useCredit':options.useCredit=el.checked;break;
  default:return;
 }
 c.d.demoOptions=options;c.demoQuote=null;c.demoQuoteError='';save();api.render();root.querySelector('[data-demo-option="'+key+'"]')?.focus();
});
window.addEventListener('hashchange',()=>{if(!['checkout',demoRoute].includes(route()))stop();});
window.addEventListener('eshop-account-changed',()=>{
 const next=api.state.localUserId||null;
 if((lastActor&&lastActor!==next)||(draft?.actor&&draft.actor!==next)){draft=null;save();try{sessionStorage.removeItem(splitKey);sessionStorage.removeItem(marketplaceMemo);}catch{}}
 lastActor=next;stop();
});
})();
