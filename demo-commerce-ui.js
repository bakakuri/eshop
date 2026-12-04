(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/demo-commerce',safe=api.safe;
 const routes={buyer:'demo-orders',seller:'demo-seller-orders',admin:'demo-admin-orders'};
 const titles={buyer:'ჩემი სატესტო შეკვეთები',seller:'მაღაზიის სატესტო შეკვეთები',admin:'სატესტო შეკვეთების მართვა'};
 const labels={buyer:'მყიდველი',seller:'მაღაზია',admin:'ადმინი',founder:'ადმინი',system:'სისტემა'};
 const payment={cancelled:'გაუქმებულია',pending:'ელოდება სატესტო გადახდას',processing:'ვამოწმებთ გადახდას',declined:'გადახდა ვერ შესრულდა',paid:'სატესტოდ გადახდილია',partially_refunded:'ნაწილობრივ დაბრუნებულია',refunded:'თანხა დაბრუნებულია',expired:'გადახდის ვადა ამოიწურა'};
 const fulfillment={pending:'დადასტურებას ელოდება',unfulfilled:'მომზადებას ელოდება',awaiting_payment:'გადახდას ელოდება',new:'ახალი შეკვეთა',confirmed:'შეკვეთა მიღებულია',preparing:'მზადდება',shipped:'გაიგზავნა',delivered:'ჩაბარებულია',cancelled:'გაუქმებულია'};
 const events={created:'შეკვეთა შეიქმნა',payment_pending:'გადახდა იწყება',payment_processing:'ვამოწმებთ გადახდას',payment_paid:'სატესტო გადახდა დადასტურდა',payment_declined:'გადახდა ვერ შესრულდა',payment_expired:'გადახდის ვადა ამოიწურა',payment_cancelled:'სატესტო გადახდა გაუქმდა',fulfillment_preparing:'შეკვეთა მზადდება',fulfillment_shipped:'შეკვეთა გაიგზავნა',fulfillment_delivered:'შეკვეთა ჩაბარდა',return_approved:'დაბრუნება დადასტურდა',return_rejected:'დაბრუნებაზე უარი ითქვა',pending:'ელოდება სატესტო გადახდას',processing:'ვამოწმებთ გადახდას',paid:'სატესტოდ გადახდილია',declined:'გადახდა ვერ შესრულდა',expired:'გადახდის ვადა ამოიწურა',return_requested:'დაბრუნება მოითხოვეს',refund_approved:'დაბრუნება დადასტურდა',refund_rejected:'დაბრუნებაზე უარი ითქვა',refunded:'სატესტო თანხა დაბრუნდა',partially_refunded:'სატესტო თანხა ნაწილობრივ დაბრუნდა',preparing:'შეკვეთა მზადდება',shipped:'შეკვეთა გაიგზავნა',delivered:'შეკვეთა ჩაბარდა'};
 Object.assign(events,{dispute_opened:'დავა გაიხსნა',dispute_resolved:'დავა გადაწყდა',receipt_confirmed:'მყიდველმა მიღება დაადასტურა',seller_settlement_recorded:'გამყიდველის სატესტო ჩარიცხვა დაფიქსირდა'});
 const returns={requested:'განხილვაშია',pending:'განხილვაშია',approved:'დადასტურდა',rejected:'უარყოფილია'};
 const errors={unauthorized:'გასაგრძელებლად შედი საკუთარ ანგარიშში.',forbidden:'ამ შეკვეთაზე ამ მოქმედების უფლება არ გაქვს.',not_found:'შეკვეთა ვერ მოიძებნა.',conflict:'ამ ეტაპზე ეს მოქმედება შეუძლებელია. განაახლე შეკვეთა.',invalid:'შეყვანილი მონაცემები გადაამოწმე.',stock:'სატესტო მარაგი აღარ არის საკმარისი.',limit:'სატესტო ჩანაწერების ლიმიტი ამოიწურა.',tracking_required:'კურიერისთვის მიუთითე სატესტო ტრეკინგის კოდი.',return_pending:'ამ შეკვეთაზე ერთ დაბრუნებას უკვე განვიხილავთ.',try_again_later:'დაელოდე და სცადე ხელახლა.'};
 Object.assign(errors,{legacy_amount_refund:'ამ შეკვეთაზე ძველი დაბრუნებაა. დახმარებისთვის გახსენი დავა.',return_quote_changed:'თანხა შეიცვალა. თავიდან გამოთვალე.',return_quantity:'არჩეული რაოდენობა აღარ არის დასაბრუნებელი. განაახლე შეკვეთა.',return_no_amount:'ამ ნივთს დასაბრუნებელი თანხა არ აქვს.',batch_required:'გადახდა საერთო შეკვეთის გვერდიდან მართე.',settlement_not_ready:'ჩარიცხვა ჯერ ვერ დაფიქსირდება. გადაამოწმე ჩაბარება, დავა და დაბრუნებები.'});
 const lookup=(dictionary,key,fallback)=>Object.hasOwn(dictionary,key)?dictionary[key]:fallback;
 const failText=error=>lookup(errors,String(error||'').replace(/^demo_commerce_/,''),'ვერ შესრულდა. სცადე ხელახლა.');
 const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
 const money=(minor,c='GEL')=>safe(api.pound(Number(minor||0)/100,c==='GEL'?c:'GEL'));
 const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 const num=n=>new Intl.NumberFormat('ka-GE').format(integer(n));
 const localTime=x=>{const d=new Date(x);return x&&Number.isFinite(d.getTime())?d.toLocaleString('ka-GE',{dateStyle:'medium',timeStyle:'short'}):'';};
 const arr=x=>Array.isArray(x)?x:[];
 const args=()=>new URLSearchParams(location.hash.split('?')[1]||'');
 const path=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const pageRole=()=>Object.keys(routes).find(key=>routes[key]===path());
 const context=()=>path()==='demo-order'?{id:args().get('id'),role:args().get('role')}: {id:'',role:pageRole()};
 const roleOrBuyer=x=>Object.hasOwn(routes,x)?x:'buyer';
 const detailLink=(id,role)=>uuid(id)?'#/demo-order?id='+encodeURIComponent(id)+'&role='+roleOrBuyer(role):'';
 const orderNo=id=>uuid(id)?'DEMO-'+id.toUpperCase():'DEMO';
 const subject='დემო სივრცე. რეალური თანხა, მარაგი, ქულები და ბალანსი არ იცვლება.';
 const btn=(title,style='white',key='')=>'<button type="'+(key?'button':'submit')+'" class="btn btn-'+style+'"'+(key?' data-dco-action="'+key+'"':'')+'>'+title+'</button>';
 const section=(title,body,more='')=>'<section class="se-dco-box'+(more?' '+more:'')+'"><h2>'+safe(title)+'</h2>'+body+'</section>';
 function badge(label,state){
  const tone=['paid','delivered','approved'].includes(state)?'good':
   ['declined','expired','rejected','cancelled'].includes(state)?'bad':
   ['pending','processing','requested'].includes(state)?'wait':'neutral';
  return '<span class="se-dco-pill" data-tone="'+tone+'">'+safe(label)+'</span>';
 }
 function marks(o){
  return '<div class="se-dco-badges">'+badge(lookup(payment,o.paymentStatus,'უცნობი გადახდა'),o.paymentStatus)+
   (o.fulfillmentStatus?badge(lookup(fulfillment,o.fulfillmentStatus,'მიწოდების სტატუსი უცნობია'),o.fulfillmentStatus):'')+'</div>';
 }
 function shell(title,body,back='profile'){
  return '<main class="screen has-nav se-demo-commerce">'+api.referenceCompactHeading(title,back)+'<div class="se-dco-wrap">'+body+'</div></main>';
 }
 const intro=()=>'<aside class="se-dco-info" aria-label="სატესტო რეჟიმი"><span>DEMO</span><p>'+subject+'</p></aside>';
 const dateTag=v=>localTime(v)?'<time datetime="'+safe(v)+'">'+safe(localTime(v))+'</time>':'';
 let live=null;
 const valid=c=>c&&c===live&&api.state.localUserId===c.actor&&c.key===location.hash;
 function stop(){live?.controller.abort();live=null;}
 async function request(c,body,cursor){
  const query=new URLSearchParams(c.id?{id:c.id,role:c.role}:{role:c.role});
  if(cursor){query.set('before',cursor.before);query.set('beforeId',cursor.beforeId);}
  const signal=AbortSignal.any([c.controller.signal,AbortSignal.timeout(15000)]);
  const r=await fetch(endpoint+(body?'':'?'+query),{credentials:'same-origin',cache:'no-store',signal,...(body?{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||d.mode!=='demo')throw Error(d.error||(r.status===401?'unauthorized':r.status===403?'forbidden':r.status===404?'not_found':'unavailable'));
  if(body?.action==='return_quote'){
   if(!/^[a-f0-9]{32}$/.test(d.quote?.token||'')||integer(d.quote.amountMinor)<1)throw Error('invalid');
   return d.quote;
  }
  if(c.id&&d.order?.id!==c.id)throw Error('not_found');
  if(!c.id&&!Array.isArray(d.orders))throw Error('unavailable');
  return c.id?d.order:d;
 }
 async function load(c,manual=false,more=false){
  if(!valid(c)||c.loading||c.busy)return;
  c.loading=true;
  if(manual){c.error='';c.notice='';api.render();}
  try{
   const data=await request(c,null,more?c.cursor:null);
   if(valid(c)){
    if(c.id)c.data=data;
    else {
     const records=more?[...arr(c.data),...data.orders]:data.orders;
     c.data=Array.from(new Map(records.map(o=>[o.id,o])).values());c.finance=data.finance;
     c.cursor=uuid(data.next?.beforeId)&&typeof data.next?.before==='string'?data.next:null;
    }
    c.error='';if(manual)c.notice='განახლდა.';
   }
  }
  catch(e){if(valid(c)&&e.name!=='AbortError')c.error=e.message;}
  finally{c.loading=false;if(valid(c))api.render();}
 }
 function ensure(id,role){
  const actor=api.state.localUserId;
  if(live?.actor!==actor||live?.key!==location.hash){
   stop();
   const c=live={actor,id,role,key:location.hash,controller:new AbortController(),data:null,error:'',notice:'',filter:'all',busy:false,loading:false};
   queueMicrotask(()=>void load(c));
  }
  return live;
 }
 const status=(c)=>c.error?'<p role="alert" class="se-dco-feedback">'+safe(failText(c.error))+'</p>':
  c.notice?'<p role="status" class="se-dco-feedback">'+safe(c.notice)+'</p>':'';
 function busyOrGuest(title,back){
  if(window.ShopEasyAccountLoading)return shell(title,intro()+'<p role="status">ანგარიში მოწმდება…</p>',back);
  if(!api.state.localUserId)return shell(title,intro()+section('შედი ანგარიშში','<p>სატესტო შეკვეთები პირადია.</p><a class="btn btn-purple" href="#/login">შესვლა</a>'),back);
  return '';
 }
 const filters={all:'ყველა',paid:'გადახდილი',awaiting:'მოლოდინში',problem:'ვერ შესრულდა',returns:'დაბრუნებები',disputes:'ღია დავები',settlement_ready:'გასაცემად მზადაა',settlement_hold:'ანგარიშსწორება შეჩერებულია'};
 function isMatch(o,x){
  if(x==='paid')return ['paid','partially_refunded'].includes(o.paymentStatus);
  if(x==='problem')return ['declined','expired','cancelled'].includes(o.paymentStatus);
  if(x==='awaiting')return ['pending','processing'].includes(o.paymentStatus);
  if(x==='disputes')return o.disputeStatus==='open';
  if(x==='settlement_ready')return o.settlementStatus==='ready';
  if(x==='settlement_hold')return ['dispute_hold','return_hold','post_payout_dispute'].includes(o.settlementStatus);
  if(x==='returns')return o.pendingReturn||arr(o.returns).length>0||['partially_refunded','refunded'].includes(o.paymentStatus);
  return true;
 }
 const orderModeTabs=legacy=>'<nav class="se-order-mode" aria-label="შეკვეთების ტიპი">'+
  '<a href="#/orders"'+(!legacy?' aria-current="page"':'')+'><img alt="" src="/assets/icons/package-purple.png">სატესტო შესყიდვები</a>'+
  '<a href="#/orders?view=legacy"'+(legacy?' aria-current="page"':'')+'><img alt="" src="/assets/icons/mail-purple.png">წინა შეკვეთები</a></nav>';
 const productId=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
 const reviewHref=x=>productId(x)?'#/detail?id='+encodeURIComponent(x)+'&demoReview=1':'';
 const thumbnail=x=>typeof x==='string'&&/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(x)?'/assets/img/'+safe(x):'/assets/img/brand-bags.png';
 function listRow(o,role){
  const dest=detailLink(o.id,role);
  if(!dest)return '';
  const items=arr(o.items),first=items[0]?.title||o.firstItemTitle;
  return '<li class="se-dco-document"><a href="'+dest+'" class="se-dco-order-link"><img class="se-dco-order-image" src="'+thumbnail(items[0]?.image)+'" alt="" loading="lazy" decoding="async">'+
   '<div><strong>'+safe(first||'სატესტო შეკვეთა')+'</strong><small>'+
   (items.length>1?num(items.length)+' პოზიცია · ':'')+safe(orderNo(o.id).slice(0,13))+'</small></div><b>'+money(o.totalMinor,o.currency)+'</b></a>'+
   '<div class="se-dco-document-meta">'+marks(o)+(o.disputeStatus==='open'?badge('ღია დავა','pending'):'')+(role!=='buyer'&&o.settlementStatus==='ready'?badge('გასაცემად მზადაა','approved'):'')+dateTag(o.createdAt)+'</div>'+
   '<footer class="se-dco-card-footer"><span>DEMO</span><a href="'+dest+'">შეკვეთის დეტალები <span aria-hidden="true">→</span></a></footer></li>';
 }
 function list(role,integrated=false){
  const back=role==='buyer'?(integrated?'profile':'orders'):role==='seller'?'seller-dashboard':'admin-dashboard',title=integrated?'ჩემი შეკვეთები':titles[role];
  const gate=busyOrGuest(title,back);if(gate)return gate;
  const c=ensure('',role);
  const rows=arr(c.data).filter(x=>isMatch(x,c.filter));
  const actualCount=arr(c.data).length;
  return shell(title,(integrated?orderModeTabs(false):'')+
   (role==='buyer'?'<header class="se-order-hub"><img src="/assets/icons/package-purple.png" alt=""><div><span>DEMO · რეალური თანხის გარეშე</span><h2>შენი სატესტო შესყიდვები</h2><p>გადახდა, მიწოდება და დაბრუნება ერთ გვერდზე.</p></div></header>':intro())+
   '<div class="se-dco-toolbar"><label>ფილტრი<select data-dco-filter>'+Object.entries(filters).filter(([v])=>role!=='buyer'||!v.startsWith('settlement_')).map(([v,label])=>
    '<option value="'+v+'"'+(c.filter===v?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   btn('განახლება','white','refresh')+'</div>'+status(c)+listFinance(c.finance,role)+
   (!c.data&&!c.error?'<p role="status">იტვირთება…</p>': c.error&&!c.data?'':
    rows.length?'<ul class="se-dco-documents">'+rows.map(o=>listRow(o,role)).join('')+'</ul>':
    section(actualCount?'ამ ფილტრით შეკვეთები არ არის':'ჯერ სატესტო შეკვეთა არ არის',
     role==='buyer'&&!actualCount?'<p>პროდუქტის გვერდიდან შეძლებ სატესტო შეძენის გავლას.</p><a class="btn btn-white" href="#/home">პროდუქტების ნახვა</a>':'<p>აქ მხოლოდ სატესტო შეკვეთები გამოჩნდება.</p>'))+
   (c.cursor&&!c.loading?btn('მეტი შეკვეთის ნახვა','white','more'):''),back);
 }
 const legacyOrders=api.views.orders;
 function buyerOrders(){
  if(args().get('view')!=='legacy'||!legacyOrders||!api.state.localUserId)return list('buyer',true);
  const t=document.createElement('template');t.innerHTML=legacyOrders();
  const base=t.content.querySelector('main');
  if(!base)return list('buyer',true);
  base.querySelector('.appbar')?.remove();
  base.querySelector('.phase-title')?.remove();
  base.querySelector('a[href="#/demo-orders"]')?.remove();
  base.classList.add('se-order-legacy');
  base.insertAdjacentHTML('afterbegin',api.referenceCompactHeading('ჩემი შეკვეთები','profile')+orderModeTabs(true));
  return t.innerHTML;
 }
 function listFinance(f,role){
  if(!f||role==='buyer')return '';
  return section('სატესტო ფინანსების შეჯამება','<dl class="se-dco-costs">'+
   cleanRow('გადახდილია',money(f.capturedMinor))+cleanRow('დაბრუნებულია',money(f.refundedMinor))+
   cleanRow('საკომისიო',money(f.feeMinor))+cleanRow('გამოყენებული სატესტო კრედიტი',money(f.creditMinor))+
   cleanRow('სატესტო ბალანსი ჩაბარებულზე',money(f.sellerBalanceMinor))+cleanRow('დარიცხული ქულები',num(f.points))+'</dl>');
 }
 const cleanRow=(label,value)=>'<dt>'+safe(label)+'</dt><dd>'+value+'</dd>';
 function receipt(o,role){
  const reviewOrder=role==='buyer'&&['paid','partially_refunded'].includes(o.paymentStatus);
  const fullLines=new Map();
  for(const refund of arr(o.returns))if(refund?.status==='approved')for(const line of arr(refund.lines))
   if(Number.isInteger(line.line))fullLines.set(line.line,(fullLines.get(line.line)||0)+integer(line.quantity));
  const rows=arr(o.items).map((i,index)=>{
   const selected=arr(i.selected).map(x=>[x?.label,x?.value||x?.valueId].filter(Boolean).join(': ')).filter(Boolean);
   const target=reviewOrder&&integer(i.quantity)>(fullLines.get(index)||0)?reviewHref(i.id):'';
   return '<li><img class="se-dco-line-image" src="'+thumbnail(i.image)+'" alt="" loading="lazy" decoding="async"><div><strong>'+safe(i.title||'ნივთი')+'</strong><small>'+
    [i.sku,...selected].filter(Boolean).map(safe).join(' · ')+'</small>'+
    (target?'<a class="se-dco-review-link" href="'+target+'"><span aria-hidden="true">★</span> სატესტო შეფასება</a>':'')+
    '</div><span>'+num(i.quantity)+' ც. · '+money(i.unitMinor,o.currency)+'</span></li>';
  }).join('');
  const anyReturn=integer(o.refundedMinor);
  const parent=role==='buyer'&&uuid(o.checkoutId)?detailLink(o.checkoutId,'buyer'):'';
  const processing=!parent&&role==='buyer'&&o.paymentStatus==='processing',pending=!parent&&role==='buyer'&&o.paymentStatus==='pending';
  return section('ნივთები და სატესტო ქვითარი','<b class="se-dco-no">'+safe(orderNo(o.id))+'</b>'+marks(o)+
   '<ul class="se-dco-items">'+rows+'</ul><dl class="se-dco-costs">'+
   cleanRow('ნივთების ფასი',money(o.subtotalMinor,o.currency))+cleanRow('მიწოდება',money(o.shippingMinor,o.currency))+
   (integer(o.discountMinor)?cleanRow('ფასდაკლება','−'+money(o.discountMinor,o.currency)):'')+
   (integer(o.creditMinor)?cleanRow('სატესტო კრედიტი','−'+money(o.creditMinor,o.currency)):'')+
   cleanRow('ჯამი',money(o.totalMinor,o.currency))+
   (anyReturn?cleanRow('სატესტოდ დაბრუნდა',money(o.refundedMinor,o.currency)):'')+
   (typeof o.points==='number'?cleanRow('დარიცხული სატესტო ქულები',num(o.points)):'')+'</dl>'+
   (parent?'<p><a class="btn btn-white" href="'+parent+'">საერთო სატესტო გადახდა</a></p>':'')+
   (processing?'<form data-dco-form="pay"><p>ახალი გადახდა არ გაიგზავნება. მოწმდება იმავე სიმულაციის პასუხი.</p>'+
    btn('გადახდის სტატუსის შემოწმება','purple')+'<p data-dco-status-line role="status"></p></form>':'')+
   (pending?'<form data-dco-form="cancel"><p>თუ გადახდას აღარ გააგრძელებ, შეგიძლია სატესტო დაჯავშნა გააუქმო.</p>'+
    btn('სატესტო დაჯავშნის გაუქმება','white')+'<p data-dco-status-line role="status"></p></form>':''));
 }
 function delivery(o,role){
  const timeline=arr(o.events);
  const tracking=o.tracking||timeline.findLast(e=>e.tracking)?.tracking;
  const next=lookup({unfulfilled:'preparing',pending:'preparing',new:'preparing',confirmed:'preparing',not_started:'preparing',preparing:'shipped',shipped:'delivered'},o.fulfillmentStatus,null);
  const ready=['paid','partially_refunded'].includes(o.paymentStatus);
  const daysValid=Number.isSafeInteger(o.minDays)&&Number.isSafeInteger(o.maxDays)&&o.minDays>=0&&o.maxDays>=o.minDays;
  const label=role==='buyer'?'ჩაბარების დადასტურება':lookup({preparing:'მომზადების დაწყება',shipped:'გაგზავნის მონიშვნა',delivered:'ჩაბარების მონიშვნა'},next,'განახლება');
  return section('მიწოდება','<dl class="se-dco-costs">'+cleanRow('მეთოდი',o.delivery==='pickup'?'ადგილზე გატანა':'კურიერი')+
   (o.city?cleanRow('ქალაქი',safe(o.city)):'')+(daysValid?cleanRow('სავარაუდო ვადა',num(o.minDays)+(o.maxDays===o.minDays?'':'–'+num(o.maxDays))+' დღე'):'')+(tracking?cleanRow('ტრეკინგის კოდი',safe(tracking)):'')+
   '</dl>'+(((role==='seller'||role==='admin')&&next||role==='buyer'&&next==='delivered')&&ready?'<form data-dco-form="fulfill" data-dco-status="'+next+'">'+
   (next==='shipped'?'<label>ტრეკინგის კოდი <input name="tracking" maxlength="80" pattern="[A-Za-z0-9][A-Za-z0-9 ._\\/\\-]{0,79}" autocomplete="off"'+(o.delivery==='courier'?' required':'')+'></label>':'')+btn(label,'purple')+'<p data-dco-status-line role="status"></p></form>':''));
 }
 function labelByKind(e){return lookup(events,e.kind,'შეკვეთა განახლდა');}
 function chat(o,role){
  const history=arr(o.events).filter(e=>e.kind!=='message');
  const log=arr(o.events);
  const participant=Object.hasOwn(labels,role);
  const readState=['paid','partially_refunded','refunded'].includes(o.paymentStatus);
  const bubbles=log.map(e=>'<li class="se-dco-message'+(e.kind==='message'?'':' se-dco-auto')+'"><header><b>'+
   safe(e.kind==='message'?lookup(labels,e.role,'მონაწილე'):'სისტემა')+'</b>'+dateTag(e.at)+'</header><p>'+
   (e.kind==='message'?safe(e.text):safe(labelByKind(e))+(e.tracking?' · '+safe(e.tracking):''))+'</p></li>').join('');
  return section('შეკვეთის პირადი მიმოწერა','<p>მყიდველი, ამ შეკვეთის მაღაზია და დამფუძნებელი.</p>'+
   (log.length?'<ol class="se-dco-messages" aria-label="მიმოწერა და სტატუსები">'+bubbles+'</ol>':'<p>მიმოწერა ჯერ არ დაწყებულა.</p>')+
   (participant&&readState?'<form data-dco-form="message"><label>შეტყობინება<textarea name="text" maxlength="1000" rows="3" required placeholder="დაწერე შეკვეთის შესახებ"></textarea></label>'+
    btn('გაგზავნა','purple')+'<p data-dco-status-line role="status"></p></form>': '')+
   (history.length?'<details><summary>ეტაპების ისტორია · '+num(history.length)+'</summary><ol class="se-dco-history">'+
    history.map(e=>'<li>'+safe(labelByKind(e))+dateTag(e.at)+'</li>').join('')+'</ol></details>':''));
 }
 function returnForm(o,c){
  const eligibility=o.returnLineEligibility;
  if(eligibility?.reason==='legacy_amount_refund')return '<p>ამ შეკვეთაზე ადრე თანხა ნივთების მიუთითებლად დაბრუნდა. დარჩენილი დაბრუნებისთვის გახსენი დავა.</p>';
  if(!eligibility?.canRequest)return '';
  const pick=c.returnDraft||{},q=c.returnQuote;
  const lines=arr(eligibility.available).filter(x=>Number.isSafeInteger(x.line)&&integer(x.quantity)>0&&o.items?.[x.line]).map(x=>{
   const item=o.items[x.line],selected=arr(item.selected).map(t=>[t?.label,t?.value||t?.valueId].filter(Boolean).join(': ')).filter(Boolean);
   return '<label>'+safe(item.title||'ნივთი')+(selected.length?' · '+safe(selected.join(' / ')):'')+' (მაქს. '+num(x.quantity)+')'+
    '<input aria-label="'+safe('რაოდენობა: '+(item.title||'ნივთი')+' · '+(x.line+1))+'" data-dco-return-line="'+x.line+'" name="item-'+x.line+'" type="number" inputmode="numeric" min="0" max="'+x.quantity+'" step="1" value="'+Math.min(integer(pick[x.line]),x.quantity)+'"></label>';
  }).join('');
  if(!lines)return '';
  const summary=q?'<div data-dco-return-summary role="status"><strong>დასაბრუნებელი თანხა: '+money(q.amountMinor,o.currency)+'</strong>'+
   (q.shippingMinor?'<p>მიწოდების ჩათვლით: '+money(q.shippingMinor,o.currency)+'</p>':'')+'</div>':'';
  return '<form data-dco-form="return_lines"><p>მიუთითე თითოეული დასაბრუნებელი ნივთის რაოდენობა. თანხას სისტემა დაითვლის ფასდაკლებისა და კრედიტის გათვალისწინებით.</p>'+
   lines+summary+'<label>დაბრუნების მიზეზი<textarea aria-label="დაბრუნების მიზეზი" name="reason" rows="2" minlength="3" maxlength="500">'+safe(c.returnReason||'')+'</textarea></label>'+
   '<button type="submit" class="btn btn-white" data-dco-quote>თანხის გამოთვლა</button>'+
   '<button type="submit" class="btn btn-purple" data-dco-confirm'+(q?'':' disabled')+'>დაბრუნების მოთხოვნა</button><p data-dco-status-line role="status"></p></form>';
 }
 function aftercare(o,role,c){
  const entries=arr(o.returns);
  const decisionForm=(r)=>uuid(r.id)?'<form data-dco-form="refund" data-dco-return="'+safe(r.id)+'">'+
   '<label>გადაწყვეტილება<select name="decision"><option value="approved">დადასტურება</option><option value="rejected">უარყოფა</option></select></label>'+
   '<label>გადაწყვეტილების მიზეზი<textarea name="reason" minlength="3" maxlength="500" required></textarea></label>'+
    btn('გადაწყვეტილების შენახვა','purple')+'<p data-dco-status-line role="status"></p></form>':'';
  return section('დაბრუნებები და თანხის დაბრუნება','<p>დაბრუნება სიმულირებულია და რეალურ თანხას არ შეეხება.</p>'+
   (entries.length?'<ul class="se-dco-returns">'+entries.map(r=>'<li><div class="se-dco-document-meta"><strong>'+money(r.amountMinor,o.currency)+'</strong>'+badge(lookup(returns,r.status,'უცნობი სტატუსი'),r.status)+'</div>'+
    (arr(r.lines).length?'<ul>'+r.lines.map(x=>'<li>'+safe(x.title||'ნივთი')+' · '+num(x.quantity)+' ც. · '+money(x.amountMinor,o.currency)+'</li>').join('')+
    (r.shippingMinor?'<li>მიწოდება · '+money(r.shippingMinor,o.currency)+'</li>':'')+'</ul>':'')+
    (r.reason?'<p>'+safe(r.reason)+'</p>':'')+(r.resolution||r.decisionReason?'<small>'+safe(r.resolution||r.decisionReason)+'</small>':'')+
    (role==='admin'&&['pending','requested'].includes(r.status)?decisionForm(r):'')+'</li>').join('')+'</ul>':'<p>დაბრუნების მოთხოვნა ჯერ არ არის.</p>')+
   (role==='buyer'?returnForm(o,c):''));
 }
 function dispute(o,role){
  const entry=o.dispute;
  const form=(kind,label)=>'<form data-dco-form="'+kind+'">'+
   (kind==='adjudicate_dispute'?'<label>გადაწყვეტილება<select name="decision" required><option value="">აირჩიე</option><option value="continue">მოხსენი დავის შეჩერება</option><option value="full_refund">დააბრუნე სრული დარჩენილი თანხა</option></select></label><p>ნაწილობრივი დაბრუნება შეგიძლია დაამტკიცო დაბრუნებების სექციაში, შემდეგ კი დაასრულო დავა აქ.</p>':'')+
   '<label>მიზეზი<textarea name="reason" minlength="3" maxlength="500" required></textarea></label>'+
   btn(label,'purple')+'<p data-dco-status-line role="status"></p></form>';
  return section('შეკვეთის დავა',entry?
   '<p>'+badge(entry.status==='open'?'განხილვაშია':'გადაწყვეტილია',entry.status==='open'?'pending':'approved')+'</p>'+
   '<p>'+safe(entry.reason)+'</p>'+(entry.resolution?'<p><strong>ადმინის პასუხი:</strong> '+safe(entry.resolution)+'</p>':'')+
   (entry.decision?'<p>'+safe(entry.decision==='full_refund'?'გადაწყვეტილება: თანხის სრული დაბრუნება':'გადაწყვეტილება: დავის შეჩერება მოიხსნა')+'</p>':'')+
   (entry.status==='open'&&role==='admin'?form('adjudicate_dispute','დავის გადაწყვეტის შენახვა'):''):
   '<p>თუ გადახდის ან მიწოდების პრობლემა გაქვს, გაუგზავნე ადმინს განსახილველად. დავა თავისით თანხას არ აბრუნებს.</p>'+
   (role==='buyer'&&o.paymentStatus!=='pending'?form('dispute','დავის გახსნა'):''));
 }
 const settlementLabels={unfunded:'გადახდა არ არის დადასტურებული',awaiting_delivery:'მიღების დადასტურებას ელოდება',
   dispute_hold:'დავის გამო შეჩერებულია',return_hold:'დაბრუნების განხილვას ელოდება',ready:'გასაცემად მზადაა',
   released:'სატესტო ჩარიცხვა დაფიქსირდა',refunded:'თანხა მყიდველს დაუბრუნდა',nothing_due:'გასაცემი თანხა არ არის',
   adjustment_due:'დაბრუნების შემდეგ ბალანსი გამოსასწორებელია',post_payout_dispute:'დავა ჩარიცხვის დაფიქსირების შემდეგ გაიხსნა'};
 function settlement(o,role){
  const x=o.settlement;
  if(!x)return '';
  const form=(action,label)=>'<form data-dco-form="'+action+'">'+btn(label,'purple')+'<p data-dco-status-line role="status"></p></form>';
  if(role==='buyer')return x.canConfirmReceipt?section('მიღების დადასტურება',
    '<p>თუ შეკვეთა უკვე მიიღე, დაადასტურე მიღება.</p>'+form('confirm_receipt','ნივთი მივიღე')):'';
  if(!settlementLabels[x.status])return '';
  return section('გამყიდველთან ანგარიშსწორება','<p>სიმულაციაა. რეალური თანხა არ ირიცხება.</p><p>'+
   badge(settlementLabels[x.status],x.status==='ready'?'approved':['dispute_hold','return_hold'].includes(x.status)?'pending':'')+'</p>'+
   '<dl class="se-dco-costs">'+cleanRow('გამყიდველის წილი',money(x.sellerMinor,o.currency))+
   (x.releasedMinor?cleanRow('სატესტოდ ჩარიცხული',money(x.releasedMinor,o.currency)):'')+
   (x.adjustmentMinor?cleanRow('კორექტირების თანხა',money(x.adjustmentMinor,o.currency)):'')+'</dl>'+
   (x.releasedAt?'<p>'+dateTag(x.releasedAt)+'</p>':'')+
   (role==='admin'&&x.status==='ready'?form('settle_seller','სატესტო ჩარიცხვის დაფიქსირება'):''));
 }
 function financial(o,role){
  if(role!=='admin'&&role!=='seller')return '';
  const ledger=arr(o.ledger), hasStats=typeof o.sellerBalanceMinor==='number'||typeof (o.feeMinor??o.commissionMinor)==='number';
  if(!ledger.length&&!hasStats&&role!=='admin')return '';
  const names={capture:'სატესტო გადახდა',points:'სატესტო ქულები',fee:'სატესტო საკომისიო',credit:'სატესტო კრედიტი',payment:'სატესტო გადახდა',refund:'სატესტო დაბრუნება',commission:'სატესტო საკომისიო',loyalty:'სატესტო ქულები',seller_credit:'სატესტო ჩარიცხვა',seller_debit:'სატესტო ჩამოჭრა'};
  return section('სატესტო ფინანსები',(ledger.length?'<ul class="se-dco-ledger">'+ledger.map(x=>'<li><span>'+safe(lookup(names,x.kind,'სატესტო მოძრაობა'))+'</span><b>'+
   (x.kind==='points'||typeof x.points==='number'?safe(new Intl.NumberFormat('ka-GE').format(x.delta??x.points))+' ქულა':money(x.delta??x.amountMinor,o.currency))+'</b></li>').join('')+'</ul>':'')+
   (hasStats?'<dl class="se-dco-costs">'+(typeof (o.feeMinor??o.commissionMinor)==='number'?cleanRow('საკომისიო',money(o.feeMinor??o.commissionMinor,o.currency)):'')+
   (typeof o.sellerBalanceMinor==='number'?cleanRow('გამყიდველის სატესტო ბალანსი',money(o.sellerBalanceMinor,o.currency)):'')+'</dl>':'')+
   (!ledger.length&&!hasStats?'<p>ფინანსური ჩანაწერები ჯერ არ არის.</p>':''));
 }
 function combinedOrder(o,c){
  const pending=['pending','processing'].includes(o.paymentStatus);
  const control=(name,label,style)=>'<form data-dco-form="'+name+'">'+btn(label,style)+'<p data-dco-status-line role="status"></p></form>';
  return shell('საერთო სატესტო გადახდა',intro()+status(c)+section('გადახდის შეჯამება',
   '<p>ერთ გადახდას რამდენიმე დამოუკიდებელი შეკვეთა აქვს. მიწოდებას, დაბრუნებასა და დავებს შესაბამისი მაღაზიის შეკვეთაში მართავ.</p>'+
   '<div>'+marks(o)+'</div><dl class="se-dco-costs">'+cleanRow('სატესტო ჯამი',money(o.totalMinor))+'</dl>'+
   (pending?control('pay',o.paymentStatus==='processing'?'გადახდის სტატუსის შემოწმება':'სატესტო გადახდის გაგრძელება','purple'):'')+
   (o.paymentStatus==='pending'?control('cancel','ყველა დაჯავშნის გაუქმება','white'):'')+
   (o.paymentStatus==='declined'||o.paymentStatus==='expired'?'<a class="btn btn-white" href="#/cart">კალათაში დაბრუნება</a>':''))+
   section('შეკვეთები მაღაზიების მიხედვით','<ul class="se-dco-returns">'+arr(o.children).filter(x=>uuid(x.id)).map((x,i)=>
     '<li><div class="se-dco-document-meta"><strong>'+safe(x.storeName||'მაღაზია '+(i+1))+'</strong><b>'+money(x.totalMinor)+'</b></div>'+
     '<p>'+safe(x.firstItemTitle||'')+'</p>'+marks(x)+'<a href="'+detailLink(x.id,'buyer')+'">შეკვეთის დეტალები</a></li>').join('')+'</ul>'),'orders');
 }
 function detail(){
  const {id,role:raw}=context(),role=roleOrBuyer(raw),back=role==='buyer'?'orders':routes[role],title='სატესტო შეკვეთა';
  const gate=busyOrGuest(title,back);if(gate)return gate;
  if(!uuid(id))return shell(title,intro()+section('შეკვეთა ვერ მოიძებნა','<a class="btn btn-white" href="#/'+back+'">სატესტო შეკვეთებში დაბრუნება</a>'),back);
  const c=ensure(id,role),o=c.data;
  if(o?.kind==='marketplace_batch'&&o.role==='buyer')return combinedOrder(o,c);
  // URL role is only context for the back link and GET request; do not infer permissions from it.
  const actual=['buyer','seller','admin','founder'].includes(o?.role)?(o.role==='founder'?'admin':o.role):'';
  return shell(title,intro()+'<div class="se-dco-toolbar">'+(o?'<span>'+dateTag(o.createdAt)+'</span>':'<span></span>')+
   btn('განახლება','white','refresh')+'</div>'+status(c)+
   (o?'<div class="se-dco-detail-grid"><div>'+receipt(o,actual)+delivery(o,actual)+settlement(o,actual)+financial(o,actual)+'</div><div>'+chat(o,actual)+aftercare(o,actual,c)+dispute(o,actual)+'</div></div>':
    c.error?'':'<p role="status">იტვირთება…</p>'),back);
 }
 function hear(c,form,body){
  const target=form.querySelector(body.action==='return_lines'?'[data-dco-confirm]':body.action==='return_quote'?'[data-dco-quote]':'button[type="submit"]'),row=form.querySelector('[data-dco-status-line]');
  if(c.busy||c.loading)return;
  c.busy=true;target.disabled=true;row.textContent='მიმდინარეობს…';
  void (async()=>{
   try{
    const result=await request(c,body);
    if(!valid(c))return;
    if(body.action==='return_quote'){
     const chosen=Object.entries(c.returnDraft||{}).filter(([,n])=>n>0).map(([line,quantity])=>({line:Number(line),quantity}));
     if(JSON.stringify(chosen)!==JSON.stringify(body.lines)){row.textContent='რაოდენობა შეიცვალა. თანხა თავიდან გამოთვალე.';return;}
     c.returnQuote=result;c.returnSignature=JSON.stringify(body.lines);api.render();return;
    }
    if(body.action==='return_lines'){c.returnQuote=null;c.returnDraft=null;c.returnReason='';}
    c.data=result;c.error='';c.notice={message:'შეტყობინება გაიგზავნა.',fulfill:'მიწოდების სტატუსი განახლდა.',return_lines:'მოთხოვნა გაიგზავნა.',refund:'გადაწყვეტილება შენახულია.',pay:result.paymentStatus==='processing'?'გადახდა ჯერ მოწმდება.':'გადახდის სტატუსი განახლდა.',cancel:'სატესტო დაჯავშნა გაუქმდა.',dispute:'დავა გაიხსნა.',resolve_dispute:'დავის გადაწყვეტილება შენახულია.',adjudicate_dispute:'დავის გადაწყვეტილება შენახულია.',confirm_receipt:'მიღება დადასტურდა.',settle_seller:'სატესტო ჩარიცხვა დაფიქსირდა.'}[body.action];
    if(body.action==='message')form.reset();
    api.render();
   }catch(e){
    if(valid(c)&&e.name!=='AbortError'){
     if(['demo_commerce_return_quote_changed','demo_commerce_return_quantity','demo_commerce_return_pending','demo_commerce_legacy_amount_refund'].includes(e.message)){
      c.returnQuote=null;c.returnSignature=null;
      const confirm=form.querySelector('[data-dco-confirm]');if(confirm)confirm.disabled=true;
      form.querySelector('[data-dco-return-summary]')?.remove();
     }
     row.textContent=failText(e.message);
    }
   }
   finally{c.busy=false;target.disabled=target.matches('[data-dco-confirm]')&&!c.returnQuote;}
  })();
 }
 document.addEventListener('submit',e=>{
  const f=e.target,c=live; if(!f.matches?.('[data-dco-form]')||!valid(c)||!c.id)return;
  e.preventDefault();
  const data=new FormData(f),action=f.dataset.dcoForm,get=key=>String(data.get(key)||'').trim();
  const body={action,id:c.id};
  if(action==='message'){
   body.text=get('text');body.role=c.data.role;
   if(!body.text){f.querySelector('[data-dco-status-line]').textContent='დაწერე შეტყობინება.';return;}
  }else if(action==='fulfill'){
   body.status=f.dataset.dcoStatus;body.role=c.data.role;
   if(get('tracking'))body.tracking=get('tracking');
  }else if(action==='return_lines'){
   const fields=[...f.querySelectorAll('[data-dco-return-line]')];
   c.returnReason=get('reason');
   c.returnDraft=Object.fromEntries(fields.map(x=>[Number(x.dataset.dcoReturnLine),Number(x.value||0)]));
   body.lines=fields.filter(x=>Number(x.value)>0).map(x=>({line:Number(x.dataset.dcoReturnLine),quantity:Number(x.value)}));
   if(!body.lines.length||fields.some(x=>!Number.isSafeInteger(Number(x.value||0))||Number(x.value)<0||Number(x.value)>Number(x.max))){
    f.querySelector('[data-dco-status-line]').textContent='აირჩიე ნივთი და მიუთითე დასაშვები რაოდენობა.';return;
   }
   if(e.submitter?.matches('[data-dco-confirm]')){
    if(!c.returnQuote||c.returnSignature!==JSON.stringify(body.lines)){
     f.querySelector('[data-dco-status-line]').textContent='ჯერ გამოთვალე დასაბრუნებელი თანხა.';return;
    }
    body.expected=c.returnQuote.token;body.reason=c.returnReason;
   }else{body.action='return_quote';}
  }else if(action==='refund'){
   body.returnId=f.dataset.dcoReturn;body.decision=get('decision');body.reason=get('reason');
  }else if(['dispute','resolve_dispute','adjudicate_dispute'].includes(action)){body.reason=get('reason');if(action==='adjudicate_dispute')body.decision=get('decision');}
  else if(!['pay','cancel','settle_seller','confirm_receipt'].includes(action))return;
  if(['return_lines','refund','dispute','resolve_dispute','adjudicate_dispute'].includes(body.action)&&body.reason.length<3){
   f.querySelector('[data-dco-status-line]').textContent='მიზეზი დაწერე მინიმუმ სამი სიმბოლოთი.';return;
  }
  void hear(c,f,body);
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-dco-action]'),c=live;if(!b||!valid(c))return;
  if(b.dataset.dcoAction==='refresh')void load(c,true);
  else if(b.dataset.dcoAction==='more'&&c.cursor)void load(c,false,true);
 });
 document.addEventListener('input',e=>{
  const field=e.target,c=live,f=field.closest?.('[data-dco-form="return_lines"]');
  if(!f||!valid(c))return;
  if(field.name==='reason'){c.returnReason=field.value;return;}
  if(!field.matches('[data-dco-return-line]'))return;
  (c.returnDraft||={})[Number(field.dataset.dcoReturnLine)]=Number(field.value||0);
  c.returnQuote=null;c.returnSignature=null;
  f.querySelector('[data-dco-confirm]').disabled=true;
  f.querySelector('[data-dco-return-summary]')?.remove();
 });
 document.addEventListener('change',e=>{
  const input=e.target,c=live;
  if(!input.matches?.('[data-dco-filter]')||!valid(c)||!Object.hasOwn(filters,input.value))return;
  c.filter=input.value;api.render();document.querySelector('[data-dco-filter]')?.focus();
 });
 window.addEventListener('hashchange',()=>{if(live&&live.key!==location.hash)stop();});
 window.addEventListener('eshop-account-changed',stop);
 for(const [role,id] of Object.entries(routes))api.views[id]=()=>list(role);
 api.views['demo-order']=detail;
 api.views.orders=buyerOrders;
})();
