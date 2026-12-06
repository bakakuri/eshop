(()=>{
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const cardOrders=window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
 const trialArchive=()=>cardOrders&&args().get('view')==='trial-history';
 const archived=()=>cardOrders&&['local-history','trial-history'].includes(args().get('view'));
 const currentCopy=()=>window.ShopEasyIntegratedTrial?'დადასტურებული შეკვეთები და მათი მიმდინარეობა. საცდელი გადახდისას თანხა არ ჩამოიჭრება.':window.ShopEasyStripeSandbox===true?'Stripe Sandbox · რეალური თანხა არ ჩამოიჭრება.':'ონლაინ გადახდა ჯერ არ არის ჩართული.';
 const endpoint='/api/v1/account/local-commerce',safe=api.safe;
 const routes={buyer:'demo-orders',seller:'demo-seller-orders',admin:'demo-admin-orders'};
 const titles={buyer:'ჩემი შეკვეთები',seller:'მაღაზიის შეკვეთები',admin:'შეკვეთების მართვა'};
 const labels={buyer:'მყიდველი',seller:'მაღაზია',admin:'ადმინი',founder:'ადმინი',system:'სისტემა'};
 const payment={cancelled:'გაუქმებულია',pending:'ელოდება დადასტურებას',processing:'დადასტურება მოწმდება',declined:'შეკვეთა ვერ დადასტურდა',paid:'ადგილობრივად დადასტურებულია',partially_refunded:'ნაწილობრივი დაბრუნება აღრიცხულია',refunded:'დაბრუნება აღრიცხულია',expired:'დადასტურების ვადა ამოიწურა'};
 const fulfillment={pending:'დადასტურებას ელოდება',unfulfilled:'მომზადებას ელოდება',awaiting_payment:'დადასტურებას ელოდება',new:'ახალი შეკვეთა',confirmed:'შეკვეთა მიღებულია',preparing:'მზადდება',shipped:'გაიგზავნა',delivered:'ჩაბარებულია',cancelled:'გაუქმებულია'};
 const events={created:'შეკვეთა შეიქმნა',payment_pending:'დადასტურება დაიწყო',payment_processing:'დადასტურება მოწმდება',payment_paid:'შეკვეთა ადგილობრივად დადასტურდა',payment_declined:'შეკვეთა ვერ დადასტურდა',payment_expired:'დადასტურების ვადა ამოიწურა',payment_cancelled:'დადასტურება გაუქმდა',fulfillment_preparing:'შეკვეთა მზადდება',fulfillment_shipped:'შეკვეთა გაიგზავნა',fulfillment_delivered:'შეკვეთა ჩაბარდა',return_approved:'დაბრუნება დადასტურდა',return_rejected:'დაბრუნებაზე უარი ითქვა',pending:'ელოდება დადასტურებას',processing:'დადასტურება მოწმდება',paid:'ადგილობრივად დადასტურებულია',declined:'შეკვეთა ვერ დადასტურდა',expired:'დადასტურების ვადა ამოიწურა',return_requested:'დაბრუნება მოითხოვეს',refund_approved:'დაბრუნება დადასტურდა',refund_rejected:'დაბრუნებაზე უარი ითქვა',refunded:'დაბრუნება აღირიცხა',partially_refunded:'ნაწილობრივი დაბრუნება აღირიცხა',preparing:'შეკვეთა მზადდება',shipped:'შეკვეთა გაიგზავნა',delivered:'შეკვეთა ჩაბარდა'};
 Object.assign(events,{stripe_refund_queued:'დაბრუნება Stripe-ს გადაეცა',stripe_refund_failed:'Stripe-მა დაბრუნება ვერ შეასრულა',stripe_card_dispute_opened:'ბარათის დავა Stripe-ში გაიხსნა',stripe_card_dispute_updated:'Stripe-ის დავის სტატუსი განახლდა',dispute_opened:'დავა გაიხსნა',dispute_resolved:'დავა გადაწყდა',receipt_confirmed:'მყიდველმა მიღება დაადასტურა',seller_settlement_recorded:'გამყიდველის წილი ადგილობრივად აღირიცხა'});
 Object.assign(events,{pickup_proposed:'გატანის დრო და ადგილი შემოთავაზებულია',pickup_confirmed:'გატანის დრო და ადგილი შეთანხმებულია',pickup_overdue:'გატანისთვის 24-საათიანი ვადა გავიდა'});
 const refundProgress={queued:'Stripe-ს ელოდება',pending:'Stripe ამუშავებს დაბრუნებას',requires_action:'Stripe დამატებით მოქმედებას ითხოვს',succeeded:'Stripe-მა თანხის დაბრუნება დაადასტურა',failed:'Stripe-მა თანხა ვერ დააბრუნა',canceled:'Stripe-ის დაბრუნება გაუქმდა',reconciliation_required:'დაბრუნება დამატებით გადამოწმებას საჭიროებს'};
 const disputeProgress={warning_needs_response:'Stripe ითხოვს პასუხს',warning_under_review:'Stripe ამოწმებს',warning_closed:'Stripe-ის მოკვლევა დაიხურა',needs_response:'Stripe ითხოვს პასუხს',under_review:'ბარათის დავა განხილვაშია',won:'ბარათის დავა მოგებულია',lost:'ბარათის დავა წაგებულია',prevented:'ბარათის დავა არ დაწყებულა'};
 const pendingRefund=r=>r&&['queued','pending','requires_action'].includes(r.status);
 const stripeIntro=o=>'<aside class="se-dco-info" aria-label="ანგარიშსწორების რეჟიმი"><span>Stripe Checkout · Sandbox</span><p>სტატუსებს Stripe-ის სატესტო გარემო ადასტურებს. რეალური თანხა არ მოძრაობს.</p></aside>';
 const stripeJob=(o,kind,id)=>arr(o.stripeAftercare?.refunds).find(j=>j.kind===kind&&(kind!=='return'||j.returnId===id));
 const stripeLabel=j=>j&&refundProgress[j.status]?'<p role="status">'+safe(refundProgress[j.status])+'</p>':'';
 const documentLink=(o,role)=>role==='buyer'&&o.stripeAftercare?.mode==='sandbox'&&
  ['paid','partially_refunded','refunded'].includes(o.paymentStatus)&&uuid(o.id)?
  '<a class="btn btn-white" href="/api/v1/account/stripe-order-document?orderId='+encodeURIComponent(o.id)+'" target="_blank" rel="noopener noreferrer">გადახდის ჩანაწერის ნახვა</a>':'';
 const financeLink=role=>'<a class="btn btn-white" href="#/'+({buyer:'stripe-finance',seller:'seller-stripe-finance',admin:'admin-stripe-finance'}[role])+'">Stripe-ის ფინანსური ანგარიში</a>';
 const stripeLink=o=>'<a class="btn btn-purple" href="#/stripe-return?order='+safe(o.stripeAftercare.checkoutId||o.id)+'">Stripe-ის სტატუსი</a>';
 const returns={requested:'განხილვაშია',pending:'განხილვაშია',approved:'დადასტურდა',rejected:'უარყოფილია'};
 const errors={stripe_delivery_unconfirmed:'მიწოდების შეცვლა მხოლოდ გადახდის დადასტურების შემდეგ შეგიძლია.',stripe_delivery_tracking_invalid:'გადაამოწმე კურიერის ტრეკინგის კოდი.',stripe_provider_required:'ეს ძველი გადახდის მეთოდი აღარ გამოიყენება.',unauthorized:'გასაგრძელებლად შედი საკუთარ ანგარიშში.',forbidden:'ამ შეკვეთაზე ამ მოქმედების უფლება არ გაქვს.',not_found:'შეკვეთა ვერ მოიძებნა.',conflict:'ამ ეტაპზე ეს მოქმედება შეუძლებელია. განაახლე შეკვეთა.',invalid:'შეყვანილი მონაცემები გადაამოწმე.',stock:'ხელმისაწვდომი რაოდენობა აღარ არის საკმარისი.',limit:'შეკვეთების ლიმიტი ამოიწურა.',tracking_required:'კურიერისთვის მიუთითე ტრეკინგის კოდი.',return_pending:'ამ შეკვეთაზე ერთ დაბრუნებას უკვე განვიხილავთ.',try_again_later:'დაელოდე და სცადე ხელახლა.'};
 Object.assign(errors,{legacy_amount_refund:'ამ შეკვეთაზე ძველი დაბრუნებაა. დახმარებისთვის გახსენი დავა.',return_quote_changed:'თანხა შეიცვალა. თავიდან გამოთვალე.',return_quantity:'არჩეული რაოდენობა აღარ არის დასაბრუნებელი. განაახლე შეკვეთა.',return_no_amount:'ამ ნივთზე დასაბრუნებელი ოდენობა არ არის.',batch_required:'დადასტურება საერთო შეკვეთის გვერდიდან მართე.',settlement_not_ready:'წილი ჯერ ვერ აღირიცხება. გადაამოწმე ჩაბარება, დავა და დაბრუნებები.'});
 Object.assign(errors,{pickup_changed:'შეთანხმება შეიცვალა ან დრო გავიდა. განაახლე შეკვეთა.',pickup_time:'აირჩიე მომავალი დრო მითითებულ ვადაში (საქართველოს დროით).',pickup_receipt_required:'ჩაბარება მხოლოდ მყიდველმა უნდა დაადასტუროს შეთანხმების შემდეგ.'});
 Object.assign(errors,{trial_handoff_required:'მიღების დასადასტურებლად გამოიყენე ერთჯერადი კოდი.',trial_handoff_wait:'ახალი კოდის მიღებამდე დაელოდე მიმდინარე კოდის ვადის გასვლას.',trial_handoff_expired:'კოდის ვადა გასულია ან კოდი ჯერ არ შექმნილა.',trial_handoff_wrong:'კოდი არ ემთხვევა. გადაამოწმე და სცადე ხელახლა.',trial_handoff_invalid:'ჩაწერე კოდის ზუსტი 10 სიმბოლო.'});
 Object.assign(errors,{stripe_return_evidence_invalid:'ფოტოს ფორმატი ან ზომა არ არის მხარდაჭერილი.',stripe_return_evidence_conflict:'ფოტო ვერ დაერთო. მოთხოვნა არ გაგზავნილა; განაახლე შეკვეთა.'});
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
 const orderNo=id=>uuid(id)?'ES-'+id.toUpperCase():'ES';
 const subject='შეკვეთები ადგილობრივად დასტურდება. რეალური თანხა არ ჩამოიჭრება და არ გადაირიცხება.';
 const btn=(title,style='white',key='')=>'<button type="'+(key?'button':'submit')+'" class="btn btn-'+style+'"'+(key?' data-dco-action="'+key+'"':'')+'>'+title+'</button>';
 const section=(title,body,more='')=>'<section class="se-dco-box'+(more?' '+more:'')+'"><h2>'+safe(title)+'</h2>'+body+'</section>';
 function badge(label,state){
  const tone=['paid','delivered','approved'].includes(state)?'good':
   ['declined','expired','rejected','cancelled'].includes(state)?'bad':
   ['pending','processing','requested'].includes(state)?'wait':'neutral';
  return '<span class="se-dco-pill" data-tone="'+tone+'">'+safe(label)+'</span>';
 }
 function marks(o){
  if(o.rehearsal)return '<div class="se-dco-badges">'+badge('საცდელი შეკვეთა','neutral')+badge(rehearsalStages[o.fulfillmentStatus]?.[0]||'შეკვეთა მიღებულია',o.fulfillmentStatus==='delivered'?'delivered':'pending')+'</div>';
  const stripePayment={paid:'Stripe-ზე დადასტურებულია',pending:'Stripe-ის გადახდას ელოდება',partially_refunded:'Stripe-ზე ნაწილობრივ დაბრუნებულია',refunded:'Stripe-ზე სრულად დაბრუნებულია'};
  const label=(o.stripeAftercare||o.stripeMode)&&stripePayment[o.paymentStatus]||lookup(payment,o.paymentStatus,'დადასტურების სტატუსი უცნობია');
  const fulfillmentLabel=o.delivery==='pickup'&&o.fulfillmentStatus==='shipped'?'მზადაა გასატანად':
   lookup(fulfillment,o.fulfillmentStatus,'მიწოდების სტატუსი უცნობია');
  return '<div class="se-dco-badges">'+badge(label,o.paymentStatus)+
   (o.fulfillmentStatus?badge(fulfillmentLabel,o.fulfillmentStatus):'')+'</div>';
 }
 function shell(title,body,back='profile'){
  return '<main class="screen has-nav se-demo-commerce">'+api.referenceCompactHeading(title,back)+'<div class="se-dco-wrap">'+body+'</div></main>';
 }
 const intro=(legacy=false)=>'<aside class="se-dco-info" aria-label="ანგარიშსწორების რეჟიმი"><span>'+(cardOrders?(legacy?'არქივი':'ონლაინ შეკვეთები'):'ადგილობრივი')+'</span><p>'+
  (cardOrders&&!legacy?currentCopy():subject)+'</p></aside>';
 const dateTag=v=>localTime(v)?'<time datetime="'+safe(v)+'">'+safe(localTime(v))+'</time>':'';
 let live=null;
 const valid=c=>c&&c===live&&api.state.localUserId===c.actor&&c.key===location.hash;
 function stop(){live?.controller.abort();live=null;}
 async function request(c,body,cursor){
  const query=new URLSearchParams(c.id?{id:c.id,role:c.role}:{role:c.role});
  if(cursor){query.set('before',cursor.before);query.set('beforeId',cursor.beforeId);}
  if(!c.id&&!body&&archived())query.set('view',trialArchive()?'trial-history':'archive');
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
  return c.id?(d.providerOutcome?{...d.order,stripeProviderOutcome:d.providerOutcome}:d.order):d;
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
  if(!api.state.localUserId)return shell(title,intro()+section('შედი ანგარიშში','<p>შეკვეთები პირადია.</p><a class="btn btn-purple" href="#/login">შესვლა</a>'),back);
  return '';
 }
 const filters={all:'ყველა',paid:'დადასტურებული',awaiting:'მოლოდინში',to_prepare:'მოსამზადებელი',to_ship:'გასაგზავნი',pickup_waiting:'შესათანხმებელი გატანა',pickup_overdue:'ვადაგასული გატანა',problem:'ვერ შესრულდა',returns:'დაბრუნებები',disputes:'ღია დავები',settlement_ready:'წილი აღსარიცხია',settlement_hold:'აღრიცხვა შეჩერებულია'};
 function isMatch(o,x){
  if(x==='to_prepare')return ['paid','partially_refunded'].includes(o.paymentStatus)&&['unfulfilled','pending','new','confirmed','not_started'].includes(o.fulfillmentStatus);
  if(x==='to_ship')return ['paid','partially_refunded'].includes(o.paymentStatus)&&o.fulfillmentStatus==='preparing';
  if(x==='pickup_waiting')return ['awaiting_proposal','awaiting_confirmation'].includes(o.stripePickup?.state);
  if(x==='pickup_overdue')return o.stripePickup?.state==='overdue';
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
  '<a href="#/orders"'+(!legacy?' aria-current="page"':'')+'><img alt="" src="/assets/icons/package-purple.png">შეკვეთების სია</a>'+
  '<a href="#/orders?view=legacy"'+(legacy?' aria-current="page"':'')+'><img alt="" src="/assets/icons/mail-purple.png">წინა შეკვეთები</a></nav>';
 const thumbnail=x=>typeof x==='string'&&/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(x)?'/assets/img/'+safe(x):'/assets/img/brand-bags.png';
 function listRow(o,role){
  const dest=detailLink(o.id,role);
  if(!dest)return '';
  const items=arr(o.items),first=items[0]?.title||o.firstItemTitle;
  return '<li class="se-dco-document"><a href="'+dest+'" class="se-dco-order-link"><img class="se-dco-order-image" src="'+thumbnail(items[0]?.image)+'" alt="" loading="lazy" decoding="async">'+
   '<div><strong>'+safe(first||'შეკვეთა')+'</strong><small>'+
   (items.length>1?num(items.length)+' პოზიცია · ':'')+safe(orderNo(o.id).slice(0,13))+'</small></div><b>'+money(o.totalMinor,o.currency)+'</b></a>'+
   '<div class="se-dco-document-meta">'+marks(o)+(o.stripePickup?.state==='overdue'?badge('გატანის ვადა გავიდა','pending'):'')+(o.disputeStatus==='open'?badge('ღია დავა','pending'):'')+(!cardOrders&&role!=='buyer'&&o.settlementStatus==='ready'?badge('წილი აღსარიცხია','approved'):'')+dateTag(o.createdAt)+'</div>'+
   '<footer class="se-dco-card-footer"><span>'+(o.rehearsal?'საცდელი გადახდა':o.stripeMode==='sandbox'?'Stripe Sandbox':o.stripeMode==='live'?'Stripe':cardOrders?'ადგილობრივი ჩანაწერი':'თანხა არ ჩამოჭრილა')+'</span><a href="'+dest+'">შეკვეთის დეტალები <span aria-hidden="true">→</span></a></footer></li>';
 }
 const panelHeadings={
  seller:{eyebrow:'მაღაზიის სამუშაო სივრცე',title:cardOrders?'შეკვეთების ყოველდღიური სამუშაო':'მომზადება და გაგზავნა',summary:cardOrders?'მოამზადე შეკვეთები, შეათანხმე გატანა, განაახლე მიწოდება და გადაამოწმე დაბრუნებები.':'მოამზადე შეკვეთები და განაახლე მიწოდების სტატუსი.',focus:['to_prepare','to_ship','disputes']},
  admin:{eyebrow:'ადმინისტრაცია',title:cardOrders?'გადახდები, დავები და დაბრუნებები':'დავები, დაბრუნებები და წილები',summary:cardOrders?'ნახე დადასტურებული შესყიდვები, განიხილე დავები და დაბრუნებები.':'განიხილე დავები, დაადასტურე დაბრუნებები და აღრიცხე გამყიდველის შესაბამისი წილი.',focus:cardOrders?['paid','disputes','returns']:['disputes','returns','settlement_ready']}
 };
 function panelHeader(c,role){
  const copy=panelHeadings[role];
  if(!copy)return '';
  const focus=role==='seller'&&cardOrders&&!archived()?['to_prepare','to_ship','pickup_waiting','pickup_overdue','returns']:copy.focus;
  const cells=focus.map(key=>'<button type="button" class="se-dco-queue-cell" data-dco-focus="'+key+'" aria-pressed="'+(c.filter===key)+'">'+
   '<strong>'+(Array.isArray(c.data)?num(c.data.filter(o=>isMatch(o,key)).length):'…')+'</strong><span>'+safe(filters[key])+'</span></button>').join('');
  return '<header class="se-order-hub se-dco-role-hub" data-role="'+role+'"><img src="/assets/icons/package-purple.png" alt=""><div><span>'+safe(copy.eyebrow)+'</span><h2>'+safe(copy.title)+'</h2><p>'+safe(copy.summary)+'</p></div></header>'+
   (Array.isArray(c.data)?'<div class="se-dco-queue" aria-label="ჩატვირთული შეკვეთების ამოცანები">'+cells+'</div><p class="se-dco-queue-caption">რაოდენობა ითვლება ჩატვირთულ შეკვეთებზე.</p>':'')+intro();
 }
 function list(role,integrated=false){
  const back=role==='buyer'?(integrated?'profile':'orders'):role==='seller'?'seller-dashboard':'admin-dashboard',title=integrated?'ჩემი შეკვეთები':titles[role];
  const gate=busyOrGuest(title,back);if(gate)return gate;
  const c=ensure('',role);
  const rows=arr(c.data).filter(x=>isMatch(x,c.filter));
  const actualCount=arr(c.data).length;
  const archive=archived(),listPath=integrated?'orders':routes[role];
  const archiveLink=cardOrders?'<nav class="se-order-mode" aria-label="შეკვეთების რეჟიმი">'+
   '<a href="#/'+listPath+'"'+(!archive?' aria-current="page"':'')+'>ონლაინ შეკვეთები</a>'+
   '<a href="#/'+listPath+'?view=local-history"'+(archive&&!trialArchive()?' aria-current="page"':'')+'>ადგილობრივი შეკვეთების არქივი</a>'+
   (!window.ShopEasyIntegratedTrial&&location.hostname==='eshop-five-puce.vercel.app'?'<a href="#/'+listPath+'?view=trial-history"'+(trialArchive()?' aria-current="page"':'')+'>საცდელი შეკვეთების არქივი</a>':'')+
   (integrated?'<a href="#/orders?view=legacy">ძველი მიმოწერის შეკვეთები</a>':'')+'</nav>':'';
  return shell(title,(cardOrders?archiveLink:integrated?orderModeTabs(false):'')+
   (archive?intro(true):role==='buyer'?'<header class="se-order-hub"><img src="/assets/icons/package-purple.png" alt=""><div><span>'+(cardOrders?'ონლაინ შეკვეთები':'ადგილობრივი დადასტურება')+'</span><h2>შენი შეკვეთების სია</h2><p>მიწოდება, მიმოწერა და დაბრუნებები ერთ გვერდზე.</p></div></header>'+(cardOrders?intro():''):panelHeader(c,role))+
   '<div class="se-dco-toolbar"><label>ფილტრი<select data-dco-filter>'+Object.entries(filters).filter(([v])=>(!cardOrders||!v.startsWith('settlement_'))&&(!v.startsWith('pickup_')||cardOrders&&!archive&&role!=='buyer')&&(role!=='buyer'||!v.startsWith('settlement_')&&!v.startsWith('to_'))).map(([v,label])=>
    '<option value="'+v+'"'+(c.filter===v?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   btn('განახლება','white','refresh')+(cardOrders&&!archive?'<a class="btn btn-white" href="#/order-notifications" data-demo-notice-link>შეკვეთების შეტყობინებები</a>'+financeLink(role)+(role==='buyer'?'<a class="btn btn-white" href="#/stripe-store-rewards">ქულები და კრედიტი</a>':role==='seller'?'<a class="btn btn-white" href="#/seller-stripe-store-rewards">კუპონები და კრედიტი</a>':''):'')+'</div>'+status(c)+(!cardOrders?listFinance(c.finance,role):'')+
   (!c.data&&!c.error?'<p role="status">იტვირთება…</p>': c.error&&!c.data?'':
    rows.length?'<ul class="se-dco-documents">'+rows.map(o=>listRow(o,role)).join('')+'</ul>':
    section(actualCount?'ამ ფილტრით შეკვეთები არ არის':'ჯერ შეკვეთა არ არის',
     role==='buyer'&&!actualCount?'<p>შეკვეთის დაწყება პროდუქტის გვერდიდან შეგიძლია.</p><a class="btn btn-white" href="#/home">პროდუქტების ნახვა</a>':'<p>აქ გამოჩნდება შენს ანგარიშზე ხელმისაწვდომი შეკვეთები.</p>'))+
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
  return section('ადგილობრივი ანგარიშსწორების შეჯამება','<p>ეს ციფრები შეკვეთების ჩანაწერებია და საბანკო ნაშთს არ ასახავს.</p><dl class="se-dco-costs">'+
   cleanRow('დადასტურებული ოდენობა',money(f.capturedMinor))+cleanRow('დაბრუნებად აღრიცხულია',money(f.refundedMinor))+
   cleanRow('საკომისიო',money(f.feeMinor))+cleanRow('ადგილობრივად აღრიცხული კრედიტი',money(f.creditMinor))+
   cleanRow('დარიცხული წილი ჩაბარებულზე',money(f.sellerBalanceMinor))+cleanRow('ადგილობრივად აღრიცხული ქულები',num(f.points))+'</dl>');
 }
 const cleanRow=(label,value)=>'<dt>'+safe(label)+'</dt><dd>'+value+'</dd>';
 const received=o=>o.rehearsal&&o.fulfillmentStatus==='delivered'||arr(o.events).some(e=>e.role==='buyer'&&e.kind==='receipt_confirmed');
 const paidOrder=o=>['paid','partially_refunded'].includes(o.paymentStatus);
 function orderJourney(o,role){
  if(!o.stripeAftercare)return '';
  const pickup=o.delivery==='pickup',confirmed=received(o),paid=paidOrder(o),
   out=o.fulfillmentStatus==='shipped',delivered=o.fulfillmentStatus==='delivered',
   stage=confirmed?5:delivered?4:out?3:o.fulfillmentStatus==='preparing'?2:paid?1:0;
  const bounced=['expired','declined','cancelled','refunded'].includes(o.paymentStatus);
  const openCase=o.disputeStatus==='open'||arr(o.returns).some(x=>x.status==='pending');
  const steps=['გადახდა','მომზადება',pickup?'გასატანად მზად':'გაგზავნა','ჩაბარება','დადასტურება'];
  const guidance=bounced?
   (o.paymentStatus==='refunded'?['თანხა დაბრუნებულია','შეკვეთის ჩანაწერი ისტორიაში რჩება.']:['გადახდა არ დასრულებულა','ეს შეკვეთა აღარ არის გასაგზავნი.']):
   openCase?['შეკვეთა განხილვაშია','დაბრუნების ან დავის მდგომარეობა დეტალებში ნახე.']:
   confirmed?['მიღება დადასტურებულია',role==='buyer'?'შეგიძლია მიღებული ნივთი შეაფასო და კომენტარი დაწერო.':'მყიდველმა შეკვეთის მიღება დაადასტურა.']:
   delivered?['მიღების დადასტურებას ელოდება','მყიდველმა შეკვეთის მიღება უნდა დაადასტუროს.']:
   out?[pickup?'მზადაა გასატანად':'შეკვეთა გზაშია',pickup?(o.stripeDelivery?.pickup?'გატანის შეთანხმება მიწოდების დეტალებშია.':'გატანის დრო და ადგილი შეკვეთის მიმოწერაში შეათანხმეთ.'):'ტრეკინგის კოდი მიწოდების დეტალებშია.']:
   stage===2?['მაღაზია ამზადებს შეკვეთას',role==='seller'?(pickup?'როცა მზად იქნება, მონიშნე რომ ნივთი გასატანია.':'გაგზავნისას ჩაწერე კურიერის ტრეკინგის კოდი.'):'მიწოდების განახლება აქ გამოჩნდება.']:
   paid?[o.rehearsal?'საცდელი გადახდა დადასტურდა':'Stripe-მა გადახდა დაადასტურა',role==='seller'?'დაიწყე შეკვეთის მომზადება.':'შეკვეთას მაღაზია მიიღებს მოსამზადებლად.']:
   ['გადახდის დადასტურებას ელოდება','მიწოდება არ იწყება, სანამ Stripe გადახდას არ დაადასტურებს.'];
  const history=arr(o.events).filter(e=>e.kind!=='message');
  const badgeLabel=role==='seller'?'მაღაზიის შეკვეთა':role==='admin'?'შეკვეთის ზედამხედველობა':'ჩემი შეკვეთა';
  return '<section class="se-dco-journey" data-stage="'+(bounced||openCase?'attention':confirmed?'complete':'active')+'" aria-label="შეკვეთის მიმდინარეობა">'+
    '<div class="se-dco-journey-head"><div><span class="se-dco-journey-kicker">'+badgeLabel+'</span><h2>'+safe(guidance[0])+'</h2><p>'+safe(guidance[1])+'</p></div>'+
    '<strong class="se-dco-journey-amount">'+money(o.totalMinor,o.currency)+'</strong></div>'+
    (!bounced?'<ol class="se-dco-journey-steps" aria-label="შეკვეთის ეტაპები">'+steps.map((label,i)=>{
     const completed=stage>i,current=!completed&&stage===i;
     return '<li data-step="'+(completed?'done':current?'current':'future')+'"'+(current?' aria-current="step"':'')+'><span aria-hidden="true">'+(completed?'✓':i+1)+'</span><b>'+label+'</b></li>';
    }).join('')+'</ol>':'')+
    (role==='buyer'&&o.stripeAftercare&&o.returnEvidenceEnabled!==false&&uuid(o.id)?'<a class="btn btn-white" href="#/support?order='+encodeURIComponent(o.id)+'">დახმარება ამ შეკვეთაზე</a>':'')+
   (history.length?'<details><summary>ეტაპების ისტორია · '+num(history.length)+'</summary><ol class="se-dco-history">'+
      history.map(e=>'<li>'+safe(labelByKind(e,o))+dateTag(e.at)+'</li>').join('')+'</ol></details>':'')+'</section>';
 }
 function receipt(o,role){
  const preDispatch=['unfulfilled','preparing'].includes(o.fulfillmentStatus);
  const canOpenReview=role==='buyer'&&o.inventoryMode==='physical-v1'&&o.fulfillmentStatus==='delivered'&&
   ['paid','partially_refunded'].includes(o.paymentStatus)&&o.disputeStatus!=='open'&&
   (o.stripeAftercare?received(o):arr(o.events).some(e=>e.role==='buyer'&&['receipt_confirmed','fulfillment_delivered'].includes(e.kind)));
  const approved=new Map();
  if(preDispatch||canOpenReview)for(const r of arr(o.returns))if(r.status==='approved')for(const line of arr(r.lines)){
   if(Number.isInteger(line.line)&&line.line>=0&&Number.isInteger(line.quantity)&&line.quantity>0)
    approved.set(line.line,(approved.get(line.line)||0)+line.quantity);
  }
  const rows=arr(o.items).map((i,index)=>{
   const selected=arr(i.selected).map(x=>[x?.label,x?.value||x?.valueId].filter(Boolean).join(': ')).filter(Boolean);
   return '<li><img class="se-dco-line-image" src="'+thumbnail(i.image)+'" alt="" loading="lazy" decoding="async"><div><strong>'+safe(i.title||'ნივთი')+'</strong><small>'+
    [i.sku,...selected].filter(Boolean).map(safe).join(' · ')+'</small>'+
    (preDispatch&&approved.has(index)?'<small>გასაგზავნია: '+num(Math.max(0,i.quantity-approved.get(index)))+' ც. · გაუქმებულია: '+num(approved.get(index))+' ც.</small>':'')+
    (canOpenReview&&typeof i.id==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(i.id)&&i.quantity>(approved.get(index)||0)?
     '<a class="se-dco-review-link" href="#/detail?id='+encodeURIComponent(i.id)+'&review=1"><span aria-hidden="true">★</span> შეაფასე ნივთი</a>':'')+
    '</div><span>'+num(i.quantity)+' ც. · '+money(i.unitMinor,o.currency)+'</span></li>';
  }).join('');
  const anyReturn=integer(o.refundedMinor);
  const parent=role==='buyer'&&uuid(o.checkoutId)?detailLink(o.checkoutId,'buyer'):'';
  const processing=!parent&&role==='buyer'&&o.paymentStatus==='processing',pending=!parent&&role==='buyer'&&o.paymentStatus==='pending';
  return section('შეკვეთის ნივთები და ღირებულება','<p>ეს შეკვეთის ჩანაწერია, არა გადახდის ქვითარი.</p><b class="se-dco-no">'+safe(orderNo(o.id))+'</b>'+marks(o)+
   '<ul class="se-dco-items">'+rows+'</ul><dl class="se-dco-costs">'+
   cleanRow('ნივთების ფასი',money(o.subtotalMinor,o.currency))+cleanRow('მიწოდება',money(o.shippingMinor,o.currency))+
   (integer(o.discountMinor)?cleanRow('ფასდაკლება','−'+money(o.discountMinor,o.currency)):'')+
   (integer(o.creditMinor)?cleanRow(o.stripeAftercare?'მაღაზიის კრედიტი':'ადგილობრივი კრედიტი','−'+money(o.creditMinor,o.currency)):'')+
   cleanRow('ჯამი',money(o.totalMinor,o.currency))+
   (anyReturn?cleanRow(o.stripeAftercare?'Stripe-მა დაბრუნება დაადასტურა':'დაბრუნებად აღირიცხა',money(o.refundedMinor,o.currency)):'')+
   (typeof o.points==='number'?cleanRow(o.stripeAftercare?'ჩაბარებული ნივთების ქულები':'ადგილობრივად აღრიცხული ქულები',num(o.points)):'')+'</dl>'+
   (parent?'<p><a class="btn btn-white" href="'+parent+'">საერთო შეკვეთა</a></p>':'')+documentLink(o,role)+
   ((processing||pending)&&o.stripeAftercare?stripeLink(o):'')+
   (processing&&!o.stripeAftercare&&!cardOrders?'<form data-dco-form="pay"><p>ახალი შეკვეთა არ შეიქმნება. მოწმდება იმავე დადასტურების სტატუსი.</p>'+
    btn('დადასტურების სტატუსის შემოწმება','purple')+'<p data-dco-status-line role="status"></p></form>':'')+
   (pending&&!o.stripeAftercare?'<form data-dco-form="cancel"><p>თუ შეკვეთას აღარ ადასტურებ, შეგიძლია მოთხოვნა გააუქმო.</p>'+
    btn('მოთხოვნის გაუქმება','white')+'<p data-dco-status-line role="status"></p></form>':''));
 }
 function destinationRows(destination){
  if(typeof destination?.street!=='string')return '';
  return cleanRow('მიმღები',safe(destination.recipient))+cleanRow('მისამართი',safe(destination.street))+
    (destination.postalCode?cleanRow('საფოსტო ინდექსი',safe(destination.postalCode)):'')+
    cleanRow('ტელეფონი კურიერისთვის',safe(destination.phone));
 }
 const georgiaTime=value=>{
  const date=new Date(value);
  return value&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat('ka-GE',{timeZone:'Asia/Tbilisi',dateStyle:'medium',timeStyle:'short'}).format(date):'';
 };
 function pickupAgreement(o,role,p){
  if(!p)return '';
  const pair=['buyer','seller'].includes(role);
  const active=!['closed','received'].includes(p.state);
  const canEdit=pair&&active&&paidOrder(o)&&o.disputeStatus!=='open'&&!o.pendingReturn;
  const waiting=p.state==='awaiting_confirmation'||p.state==='overdue'&&!p.confirmedAt;
  const showConfirm=canEdit&&waiting&&uuid(p.revision)&&role!==p.proposedBy&&Date.parse(p.appointmentAt)>Date.now();
  const statusText=lookup({awaiting_proposal:'ჯერ დრო და ადგილი არ შემოუთავაზებიათ.',awaiting_confirmation:'ელოდება მეორე მხარის დადასტურებას.',confirmed:'ორივე მხარემ დაადასტურა.',overdue:'გატანის ვადა გავიდა. შეკვეთა არ გაუქმებულა.',received:'ნივთი ჩაბარებულია.',closed:'გატანის შეთანხმება დახურულია.'},p.state,'გატანის შეთანხმება');
  const end=Date.parse(p.deadlineAt);
  const now=Date.now();
  if(!Number.isFinite(end))return '';
  const inputMax=new Date((end>now?end:now+86400000)+14400000).toISOString().slice(0,16);
  const inputMin=new Date(now+14400000+60000).toISOString().slice(0,16);
  return '<section class="se-dco-pickup" aria-label="გატანის შეთანხმება" data-pickup-state="'+safe(p.state)+'"><h3>გატანის შეთანხმება</h3>'+
   '<p role="status">'+safe(statusText)+'</p><dl class="se-dco-costs">'+cleanRow('პირველი ვადა',safe(georgiaTime(p.deadlineAt)))+
   (p.appointmentAt?cleanRow('შეთავაზებული დრო',safe(georgiaTime(p.appointmentAt))):'')+
   (pair&&p.location?cleanRow('შეხვედრის ადგილი',safe(p.location)):'')+'</dl>'+
   (showConfirm?'<form data-dco-form="pickup_confirm" data-pickup-revision="'+safe(p.revision)+'">'+btn('დრო და ადგილი მაწყობს','purple')+'<p data-dco-status-line role="status"></p></form>':'')+
   (canEdit&&inputMin<=inputMax?'<details'+(!p.revision?' open':'')+'><summary>'+(p.revision?'სხვა დროის შეთავაზება':'დროისა და ადგილის შეთავაზება')+'</summary>'+
    '<form data-dco-form="pickup_propose" data-pickup-revision="'+safe(p.revision||'')+'"><label>თარიღი და დრო (საქართველოს დროით)<input type="datetime-local" name="appointment" min="'+inputMin+'" max="'+inputMax+'" required></label>'+
    '<label>შეხვედრის ადგილი ახალ რუსთავში<input name="location" minlength="5" maxlength="180" required autocomplete="off"></label>'+
    '<p>შეხვედრის ადგილი მხოლოდ შენ და მეორე მხარეს გიჩანთ. პირადი მისამართის ნაცვლად მიუთითე შეთანხმებისთვის შესაფერისი საჯარო ადგილი.</p>'+
    btn('შეთავაზების გაგზავნა','white')+'<p data-dco-status-line role="status"></p></form></details>':'')+'</section>';
 }
 function delivery(o,role){
  const timeline=arr(o.events);
  const stripeDelivery=o.stripeAftercare&&o.stripeDelivery&&o.stripeDelivery.method===o.delivery?o.stripeDelivery:null;
  const tracking=stripeDelivery?stripeDelivery.tracking:o.tracking||timeline.findLast(e=>e.tracking)?.tracking;
  const next=stripeDelivery?stripeDelivery.next:lookup({unfulfilled:'preparing',pending:'preparing',new:'preparing',confirmed:'preparing',not_started:'preparing',preparing:'shipped',shipped:'delivered'},o.fulfillmentStatus,null);
  const ready=['paid','partially_refunded'].includes(o.paymentStatus);
  const confirm=stripeDelivery&&role==='buyer'&&ready&&o.fulfillmentStatus==='delivered'&&!received(o)?
   '<form data-dco-form="confirm_receipt"><p>თუ შენი შეკვეთა უკვე მიიღე, დაადასტურე მიღება.</p>'+btn('ნივთი მივიღე','purple')+'<p data-dco-status-line role="status"></p></form>':'';
  const destination=o.delivery==='courier'&&['buyer','seller'].includes(role)?o.deliveryAddress:null;
  const daysValid=o.delivery==='courier'&&Number.isSafeInteger(o.minDays)&&Number.isSafeInteger(o.maxDays)&&o.minDays>=0&&o.maxDays>=o.minDays;
  const label=role==='buyer'?(stripeDelivery?'ნივთი მივიღე':'ჩაბარების დადასტურება'):stripeDelivery?.method==='pickup'&&next==='shipped'?'მზადაა გასატანად':lookup({preparing:'მომზადების დაწყება',shipped:'გაგზავნის მონიშვნა',delivered:'ჩაბარების მონიშვნა'},next,'განახლება');
  return section('მიწოდება','<p>სტატუსის შეცვლა მხოლოდ ჩანაწერს ანახლებს და კურიერს არ იძახებს.</p><dl class="se-dco-costs">'+cleanRow('მეთოდი',o.delivery==='pickup'?'ადგილზე გატანა':'კურიერი')+
   (o.city?cleanRow('ქალაქი',safe(o.city)):'')+destinationRows(destination)+
   (stripeDelivery?.stage==='ready_for_pickup'?cleanRow('სტატუსი','მზადაა გასატანად'):'')+
   (stripeDelivery?.window?cleanRow('მაღაზიის მითითებული ვადა',num(stripeDelivery.window.minDays)+(stripeDelivery.window.maxDays===stripeDelivery.window.minDays?'':'–'+num(stripeDelivery.window.maxDays))+' დღე'):!stripeDelivery&&daysValid?cleanRow('სავარაუდო ვადა',num(o.minDays)+(o.maxDays===o.minDays?'':'–'+num(o.maxDays))+' დღე'):'')+(tracking?cleanRow('ტრეკინგის კოდი',safe(tracking)):'')+
   '</dl>'+pickupAgreement(o,role,stripeDelivery?.pickup)+(o.delivery==='pickup'&&!stripeDelivery?.pickup?'<p>გატანის ადგილსა და დროს მაღაზიასთან შეათანხმე.</p>':'')+(((role==='seller'||role==='admin')&&next||role==='buyer'&&next==='delivered')&&ready?'<form data-dco-form="fulfill" data-dco-status="'+next+'">'+
   (next==='shipped'&&(!stripeDelivery||stripeDelivery.requiresTracking)?'<label>ტრეკინგის კოდი <input name="tracking" maxlength="80" pattern="[A-Za-z0-9][A-Za-z0-9 ._\\/\\-]{0,79}" autocomplete="off"'+(o.delivery==='courier'?' required':'')+'></label>':'')+btn(label,'purple')+'<p data-dco-status-line role="status"></p></form>':'')+confirm);
 }
 function labelByKind(e,o){
  if(o.stripeAftercare&&e.kind==='payment_paid')return 'Stripe-მა გადახდა დაადასტურა';
  if(o.stripeAftercare&&o.delivery==='pickup'&&e.kind==='fulfillment_shipped')return 'შეკვეთა მზადაა გასატანად';
  return lookup(events,e.kind,'შეკვეთა განახლდა');
 }
 function chat(o,role){
  const history=arr(o.events).filter(e=>e.kind!=='message');
  const log=o.stripeAftercare?arr(o.events).filter(e=>e.kind==='message'):arr(o.events);
  const participant=Object.hasOwn(labels,role);
  const readState=['paid','partially_refunded','refunded'].includes(o.paymentStatus);
  const bubbles=log.map(e=>'<li class="se-dco-message'+(e.kind==='message'?'':' se-dco-auto')+'"><header><b>'+
   safe(e.kind==='message'?lookup(labels,e.role,'მონაწილე'):'სისტემა')+'</b>'+dateTag(e.at)+'</header><p>'+
   (e.kind==='message'?safe(e.text):safe(labelByKind(e,o))+(e.tracking?' · '+safe(e.tracking):''))+'</p></li>').join('');
  return section('შეკვეთის პირადი მიმოწერა','<p>მყიდველი, ამ შეკვეთის მაღაზია და დამფუძნებელი.</p>'+
   (log.length?'<ol class="se-dco-messages" aria-label="მიმოწერა და სტატუსები">'+bubbles+'</ol>':'<p>მიმოწერა ჯერ არ დაწყებულა.</p>')+
   (participant&&readState?'<form data-dco-form="message"><label>შეტყობინება<textarea name="text" maxlength="1000" rows="3" required placeholder="დაწერე შეკვეთის შესახებ"></textarea></label>'+
    btn('გაგზავნა','purple')+'<p data-dco-status-line role="status"></p></form>': '')+
   (!o.stripeAftercare&&history.length?'<details><summary>ეტაპების ისტორია · '+num(history.length)+'</summary><ol class="se-dco-history">'+
    history.map(e=>'<li>'+safe(labelByKind(e,o))+dateTag(e.at)+'</li>').join('')+'</ol></details>':''));
 }
 // Canvas discards the original metadata, though browsers may add a new color
 // profile; discard JPEG application/comment segments from the generated header.
 function bareJpeg(photo){
  if(!photo.startsWith('data:image/jpeg;base64,'))return '';
  const ascii=atob(photo.slice(23));let pos=2,out=ascii.slice(0,2);
  while(pos+4<ascii.length&&ascii.charCodeAt(pos)===0xff){
   const marker=ascii.charCodeAt(pos+1);
   if(marker===0xda)return btoa(out+ascii.slice(pos));
   const n=ascii.charCodeAt(pos+2)*256+ascii.charCodeAt(pos+3);
   if(n<2||pos+2+n>ascii.length)return '';
   if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)out+=ascii.slice(pos,pos+2+n);
   pos+=2+n;
  }
  return '';
 }
 async function prepareReturnPhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('stripe_return_evidence_invalid');
  const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');
  try{
   const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.floor(bitmap.width*scale));canvas.height=Math.max(1,Math.floor(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb'});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.84,.72,.60,.46,.32]){
    const photo=bareJpeg(canvas.toDataURL('image/jpeg',quality));
    if(photo&&photo.length<=256000)return photo;
   }
   throw Error('stripe_return_evidence_invalid');
  }finally{bitmap.close();canvas.width=0;canvas.height=0;}
 }
 function returnForm(o,c){
  const eligibility=o.returnLineEligibility;
  if(eligibility?.reason==='legacy_amount_refund')return '<p>ამ შეკვეთაზე დაბრუნება ადრე ნივთების მითითების გარეშე აღირიცხა. დარჩენილი დაბრუნებისთვის გახსენი დავა.</p>';
  if(!eligibility?.canRequest)return '';
  const pick=c.returnDraft||{},q=c.returnQuote;
  const lines=arr(eligibility.available).filter(x=>Number.isSafeInteger(x.line)&&integer(x.quantity)>0&&o.items?.[x.line]).map(x=>{
   const item=o.items[x.line],selected=arr(item.selected).map(t=>[t?.label,t?.value||t?.valueId].filter(Boolean).join(': ')).filter(Boolean);
   return '<label>'+safe(item.title||'ნივთი')+(selected.length?' · '+safe(selected.join(' / ')):'')+' (მაქს. '+num(x.quantity)+')'+
    '<input aria-label="'+safe('რაოდენობა: '+(item.title||'ნივთი')+' · '+(x.line+1))+'" data-dco-return-line="'+x.line+'" name="item-'+x.line+'" type="number" inputmode="numeric" min="0" max="'+x.quantity+'" step="1" value="'+Math.min(integer(pick[x.line]),x.quantity)+'"></label>';
  }).join('');
  if(!lines)return '';
  const summary=q?'<div data-dco-return-summary role="status"><strong>დაბრუნებად აღსარიცხი ოდენობა: '+money(q.amountMinor,o.currency)+'</strong>'+
   (q.shippingMinor?'<p>მიწოდების ჩათვლით: '+money(q.shippingMinor,o.currency)+'</p>':'')+'</div>':'';
  return '<form data-dco-form="return_lines"><p>მიუთითე თითოეული დასაბრუნებელი ნივთის რაოდენობა. თანხას სისტემა დაითვლის ფასდაკლებისა და კრედიტის გათვალისწინებით.</p>'+
   lines+summary+'<label>დაბრუნების მიზეზი<textarea aria-label="დაბრუნების მიზეზი" name="reason" rows="2" minlength="3" maxlength="500">'+safe(c.returnReason||'')+'</textarea></label>'+
   (o.stripeAftercare&&o.returnEvidenceEnabled!==false?'<div class="se-dco-return-photo"><label>ნივთის ფოტო (სურვილისამებრ)<input type="file" accept="image/jpeg,image/png,image/webp" data-dco-evidence aria-describedby="se-dco-return-photo-help"></label>'+
    '<small id="se-dco-return-photo-help">JPG, PNG ან WebP · მაქს. 12 მბ. ფოტოს მხოლოდ შენ, ამ შეკვეთის მაღაზია და დამაარსებელი ნახავთ. არ გადაიღო დოკუმენტები ან გადახდის მონაცემები.</small>'+
    (c.returnEvidence?'<img alt="დაბრუნების ფოტოს წინასწარი ნახვა" src="data:image/jpeg;base64,'+safe(c.returnEvidence)+'">':'')+
    (c.returnEvidence||c.evidenceError||c.evidenceLoading?'<button type="button" class="btn btn-white" data-dco-action="remove-evidence">ფოტოს მოხსნა</button>':'')+
    '<p role="status">'+safe(c.evidenceStatus||'')+'</p></div>':'')+
   '<button type="submit" class="btn btn-white" data-dco-quote>თანხის გამოთვლა</button>'+
   '<button type="submit" class="btn btn-purple" data-dco-confirm'+(q&&!c.evidenceLoading&&!c.evidenceError?'':' disabled')+'>დაბრუნების მოთხოვნა</button><p data-dco-status-line role="status"></p></form>';
 }
 function aftercare(o,role,c){
  const entries=arr(o.returns);
  const physicalInspection=(entry)=>{
   if(!['seller','admin'].includes(role)||o.rehearsal||o.inventoryMode!=='physical-v1'||
      !['shipped','delivered'].includes(o.fulfillmentStatus)||entry.status!=='approved'||!arr(entry.lines).length)return '';
   const legacyInspection=role==='admin'&&!o.stripeAftercare&&typeof api.views['admin-return-inspection']==='function';
   return '<p>მარაგში დაბრუნებამდე ფიზიკურად შეამოწმე ნივთი. თანხის დაბრუნების დასტური ნივთის მდგომარეობას არ ამოწმებს.</p>'+
    (legacyInspection?'<a class="btn btn-white" href="#/admin-return-inspection">დაბრუნებული ნივთების შემოწმება</a>':'');
  };
  const decisionForm=(r)=>{
   if(!uuid(r.id))return '';
   const j=stripeJob(o,'return',r.id), inFlight=pendingRefund(j), failed=j&&['failed','canceled'].includes(j.status);
   return '<form data-dco-form="refund" data-dco-return="'+safe(r.id)+'">'+
    (inFlight?'<input type="hidden" name="decision" value="approved">':
     '<label>გადაწყვეტილება<select name="decision">'+(!failed?'<option value="approved">'+(o.stripeAftercare?'Stripe-ზე დაბრუნება':'დადასტურება')+'</option>':'')+'<option value="rejected">უარყოფა</option></select></label>')+
    '<label>გადაწყვეტილების მიზეზი<textarea name="reason" minlength="3" maxlength="500" required'+(inFlight?' readonly':'')+'>'+safe(inFlight?j.decisionReason||'':'')+'</textarea></label>'+
    btn(inFlight?'Stripe-ის სტატუსის გადამოწმება':'გადაწყვეტილების შენახვა','purple')+'<p data-dco-status-line role="status"></p></form>';
  };
  return section('დაბრუნების მოთხოვნები',(o.stripeAftercare?'<p>თანხის დაბრუნება ჩაითვლება დასრულებულად მხოლოდ Stripe-ის დადასტურების შემდეგ.</p>':'<p>გადაწყვეტილება შეკვეთაზე აღირიცხება. რეალური თანხა არ დაბრუნდება.</p>')+
   (entries.length?'<ul class="se-dco-returns">'+entries.map(r=>'<li><div class="se-dco-document-meta"><strong>'+money(r.amountMinor,o.currency)+'</strong>'+badge(lookup(returns,r.status,'უცნობი სტატუსი'),r.status)+'</div>'+
    (arr(r.lines).length?'<ul>'+r.lines.map(x=>'<li>'+safe(x.title||'ნივთი')+' · '+num(x.quantity)+' ც. · '+money(x.amountMinor,o.currency)+'</li>').join('')+
    (r.shippingMinor?'<li>მიწოდება · '+money(r.shippingMinor,o.currency)+'</li>':'')+'</ul>':'')+
    (r.reason?'<p>'+safe(r.reason)+'</p>':'')+(r.resolution||r.decisionReason?'<small>'+safe(r.resolution||r.decisionReason)+'</small>':'')+
    (r.hasEvidence&&uuid(r.id)?'<div class="se-dco-return-photo"><button type="button" class="btn btn-white" data-dco-action="show-evidence" data-dco-evidence-id="'+safe(r.id)+'">თანდართული ფოტოს ნახვა</button><div data-dco-evidence-view role="status"></div></div>':'')+
    stripeLabel(stripeJob(o,'return',r.id))+physicalInspection(r)+(role==='admin'&&['pending','requested'].includes(r.status)?decisionForm(r):'')+'</li>').join('')+'</ul>':'<p>დაბრუნების მოთხოვნა ჯერ არ არის.</p>')+
   (role==='buyer'?returnForm(o,c):''));
 }
 function dispute(o,role){
  const entry=o.dispute,j=stripeJob(o,'dispute'), inFlight=pendingRefund(j), failed=j&&['failed','canceled'].includes(j.status);
  const cardCases=arr(o.stripeAftercare?.cardDisputes).map(d=>'<p>'+safe(disputeProgress[d.status]||'ბარათის დავა მოწმდება')+'</p>').join('');
  const providerCases=cardCases?section('ბარათის დავა Stripe-ზე',cardCases):'';
  const form=(kind,label)=>'<form data-dco-form="'+kind+'">'+
   (kind==='adjudicate_dispute'?(inFlight?'<input type="hidden" name="decision" value="full_refund">':
    '<label>გადაწყვეტილება<select name="decision" required><option value="">აირჩიე</option><option value="continue">მოხსენი დავის შეჩერება</option>'+
    (failed?'':'<option value="full_refund">'+(o.stripeAftercare?'Stripe-ზე სრული დაბრუნება':'სრული დაბრუნების აღრიცხვა')+'</option>')+'</select></label>'):'')+
   '<label>მიზეზი<textarea name="reason" minlength="3" maxlength="500" required'+(inFlight?' readonly':'')+'>'+safe(inFlight?j.decisionReason||'':'')+'</textarea></label>'+
   btn(inFlight?'Stripe-ის სტატუსის გადამოწმება':label,'purple')+'<p data-dco-status-line role="status"></p></form>';
  return providerCases+section('შეკვეთის დავა',entry?
   '<p>'+badge(entry.status==='open'?'განხილვაშია':'გადაწყვეტილია',entry.status==='open'?'pending':'approved')+'</p>'+
   '<p>'+safe(entry.reason)+'</p>'+(entry.resolution?'<p><strong>ადმინის პასუხი:</strong> '+safe(entry.resolution)+'</p>':'')+
   (entry.decision?'<p>'+safe(entry.decision==='full_refund'?'გადაწყვეტილება: სრული დაბრუნების აღრიცხვა':'გადაწყვეტილება: დავის შეჩერება მოიხსნა')+'</p>':'')+
   stripeLabel(j)+(entry.status==='open'&&role==='admin'?form('adjudicate_dispute','დავის გადაწყვეტის შენახვა'):''):
   '<p>თუ დადასტურების ან მიწოდების პრობლემა გაქვს, გაუგზავნე ადმინს განსახილველად. დავის გახსნა თანხის მოძრაობას არ იწვევს.</p>'+
   (role==='buyer'&&o.paymentStatus!=='pending'?form('dispute','დავის გახსნა'):''));
 }
 const settlementLabels={unfunded:'შეკვეთა არ არის დადასტურებული',awaiting_delivery:'მიღების დადასტურებას ელოდება',
   dispute_hold:'დავის გამო შეჩერებულია',return_hold:'დაბრუნების განხილვას ელოდება',ready:'წილი აღსარიცხია',
   released:'წილი ადგილობრივად აღირიცხა',refunded:'დაბრუნება სრულად აღირიცხა',nothing_due:'აღსარიცხი წილი არ არის',
   adjustment_due:'დაბრუნების შემდეგ ბალანსი გამოსასწორებელია',post_payout_dispute:'დავა წილის აღრიცხვის შემდეგ გაიხსნა'};
 function settlement(o,role){
  const x=o.settlement;
  if(!x)return '';
  const form=(action,label)=>'<form data-dco-form="'+action+'">'+btn(label,'purple')+'<p data-dco-status-line role="status"></p></form>';
  if(role==='buyer')return !o.stripeAftercare&&x.canConfirmReceipt?section('მიღების დადასტურება',
    '<p>თუ შეკვეთა უკვე მიიღე, დაადასტურე მიღება.</p>'+form('confirm_receipt','ნივთი მივიღე')):'';
  if(o.stripeAftercare)return section('გამყიდველთან ანგარიშსწორება','<p>საბანკო ჩარიცხვა ამ ვერსიაში გამორთულია.</p>');
  if(!settlementLabels[x.status])return '';
  return section('გამყიდველთან ანგარიშსწორება','<p>გამყიდველის წილი მხოლოდ სისტემაში აღირიცხება. საბანკო გადარიცხვა არ ხდება.</p><p>'+
   badge(settlementLabels[x.status],x.status==='ready'?'approved':['dispute_hold','return_hold'].includes(x.status)?'pending':'')+'</p>'+
   '<dl class="se-dco-costs">'+cleanRow('გამყიდველის წილი',money(x.sellerMinor,o.currency))+
   (x.releasedMinor?cleanRow('ადგილობრივად აღრიცხული წილი',money(x.releasedMinor,o.currency)):'')+
   (x.adjustmentMinor?cleanRow('კორექტირების თანხა',money(x.adjustmentMinor,o.currency)):'')+'</dl>'+
   (x.releasedAt?'<p>'+dateTag(x.releasedAt)+'</p>':'')+
   (role==='admin'&&x.status==='ready'?form('settle_seller','წილის აღრიცხვა'):''));
 }
 function financial(o,role){
  if(role!=='admin'&&role!=='seller')return '';
  const ledger=arr(o.ledger), hasStats=!o.stripeAftercare&&(typeof o.sellerBalanceMinor==='number'||typeof (o.feeMinor??o.commissionMinor)==='number');
  if(!ledger.length&&!hasStats&&role!=='admin')return '';
  const names={capture:o.stripeAftercare?'Stripe-ის დადასტურებული გადახდა':'ადგილობრივი დადასტურება',points:'ადგილობრივი ქულები',fee:'აღრიცხული საკომისიო',credit:'ადგილობრივი კრედიტი',payment:'ადგილობრივი დადასტურება',refund:'დაბრუნების აღრიცხვა',commission:'აღრიცხული საკომისიო',loyalty:'ადგილობრივი ქულები',seller_credit:'წილის აღრიცხვა',seller_debit:'ბალანსის კორექტირება'};
  return section(o.stripeAftercare?'Stripe-ის ფინანსური ჩანაწერები':'ადგილობრივი ფინანსური ჩანაწერები',(ledger.length?'<ul class="se-dco-ledger">'+ledger.map(x=>'<li><span>'+safe(lookup(names,x.kind,'შეკვეთის ჩანაწერი'))+'</span><b>'+
   (x.kind==='points'||typeof x.points==='number'?safe(new Intl.NumberFormat('ka-GE').format(x.delta??x.points))+' ქულა':money(x.delta??x.amountMinor,o.currency))+'</b></li>').join('')+'</ul>':'')+
   (hasStats?'<dl class="se-dco-costs">'+(typeof (o.feeMinor??o.commissionMinor)==='number'?cleanRow('საკომისიო',money(o.feeMinor??o.commissionMinor,o.currency)):'')+
   (typeof o.sellerBalanceMinor==='number'?cleanRow('გამყიდველის აღრიცხული ბალანსი',money(o.sellerBalanceMinor,o.currency)):'')+'</dl>':'')+
   (!ledger.length&&!hasStats?'<p>ფინანსური ჩანაწერები ჯერ არ არის.</p>':''));
 }
 function combinedOrder(o,c){
  const pending=['pending','processing'].includes(o.paymentStatus);
  const control=(name,label,style)=>'<form data-dco-form="'+name+'">'+btn(label,style)+'<p data-dco-status-line role="status"></p></form>';
  return shell('საერთო შეკვეთა',(o.stripeAftercare?stripeIntro(o):intro(cardOrders))+status(c)+section('შეკვეთის შეჯამება',
   '<p>ერთი დადასტურებით რამდენიმე დამოუკიდებელი შეკვეთა იქმნება. მიწოდებას, დაბრუნებასა და დავებს შესაბამისი მაღაზიის შეკვეთაში მართავ.</p>'+
   '<div>'+marks(o)+'</div><dl class="se-dco-costs">'+cleanRow('შეკვეთების ჯამი',money(o.totalMinor))+destinationRows(o.deliveryAddress)+'</dl>'+documentLink(o,'buyer')+
   (pending&&o.stripeAftercare?stripeLink(o):'')+(pending&&!o.stripeAftercare&&!cardOrders?control('pay',o.paymentStatus==='processing'?'დადასტურების სტატუსის შემოწმება':'შეკვეთის დადასტურება','purple'):'')+
   (o.paymentStatus==='pending'&&!o.stripeAftercare?control('cancel','ყველა მოთხოვნის გაუქმება','white'):'')+
   (o.paymentStatus==='declined'||o.paymentStatus==='expired'?'<a class="btn btn-white" href="#/cart">კალათაში დაბრუნება</a>':''))+
   section('შეკვეთები მაღაზიების მიხედვით','<ul class="se-dco-returns">'+arr(o.children).filter(x=>uuid(x.id)).map((x,i)=>
     '<li><div class="se-dco-document-meta"><strong>'+safe(x.storeName||'მაღაზია '+(i+1))+'</strong><b>'+money(x.totalMinor)+'</b></div>'+
     '<p>'+safe(x.firstItemTitle||'')+'</p>'+marks(x)+'<a href="'+detailLink(x.id,'buyer')+'">შეკვეთის დეტალები</a></li>').join('')+'</ul>'),'orders');
 }
 const rehearsalStages={
  unfulfilled:['შეკვეთა მიღებულია','მომზადებას ელოდება'],
  preparing:['მზადდება','მაღაზიამ მომზადება დაიწყო'],
  shipped:['გაგზავნა მონიშნულია','მიღების დადასტურებას ელოდება'],
  delivered:['მიღება დადასტურებულია','შეკვეთა დასრულებულია']
 };
 const rehearsalEvents={payment_paid:'გადახდა დადასტურდა',fulfillment_preparing:'მომზადება დაიწყო',fulfillment_shipped:'გაგზავნა მონიშნულია',fulfillment_delivered:'მიღება დადასტურდა'};
 function rehearsalDetail(o,role,workspaceLink){
  const steps=['მიღებულია','მომზადება','გაგზავნა','ჩაბარება'];
  const current=Math.max(0,Object.keys(rehearsalStages).indexOf(o.fulfillmentStatus));
  const [heading,description]=rehearsalStages[o.fulfillmentStatus]||rehearsalStages.unfulfilled;
  const next=!o.rehearsalReadOnly&&role==='seller'?({unfulfilled:'preparing',preparing:'shipped'})[o.fulfillmentStatus]:null;
  const receive=!o.rehearsalReadOnly&&role==='buyer'&&o.fulfillmentStatus==='shipped';
  let handoffAction='';
  if(!o.rehearsalReadOnly&&o.handoff&&o.fulfillmentStatus==='shipped'){
   const active=o.handoff.active&&Date.parse(o.handoff.expiresAt)>Date.now();
   if(role==='buyer'){
    const code=active&&/^[0-9A-F]{10}$/.test(o.handoff.code||'')?o.handoff.code:'';
    handoffAction='<div class="se-dco-trial-handoff"><h3>მიღების ერთჯერადი კოდი</h3>'+
     (code?'<p role="status"><strong data-dco-handoff-code>'+safe(code)+'</strong> · '+dateTag(o.handoff.expiresAt)+'-მდე</p>'+btn('კოდის კოპირება','white','copy-handoff')+'<p data-dco-handoff-copy role="status"></p><p>საცდელი ჩაბარებისთვის კოდი მხოლოდ ამ შეკვეთის გამყიდველს აჩვენე. კოდი არქივში არ ინახება.</p>':
      active?'<p>კოდი უკვე გამოიცა. თუ ჩაინიშნე, გამოიყენე ვადის ამოწურვამდე. თუ დაკარგე, ვადის გასვლის შემდეგ განაახლე გვერდი და აიღე ახალი.</p>':
      '<p>კოდი მოქმედებს 10 წუთი და მხოლოდ ამ საცდელი შეკვეთისთვის გამოიყენება.</p><form data-dco-form="issue_handoff">'+btn('ერთჯერადი კოდის მიღება','purple')+'<p data-dco-status-line role="status"></p></form>')+'</div>';
   }else if(role==='seller'){
    handoffAction='<div class="se-dco-trial-handoff"><h3>მიღების დასტური</h3><p>საცდელი ჩაბარების დასასრულებლად ჩაწერე ამ შეკვეთის მყიდველის მიერ მიღებული კოდი.</p>'+
     '<form data-dco-form="verify_handoff"><label>მყიდველის ერთჯერადი კოდი<input name="code" type="text" minlength="10" maxlength="10" pattern="[0-9A-Fa-f]{10}" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>'+
     btn('კოდით დადასტურება','purple')+'<p data-dco-status-line role="status"></p></form></div>';
   }
  }
  const action=next?'<form data-dco-form="fulfill" data-dco-status="'+next+'">'+btn(next==='preparing'?'მომზადების დაწყება':'გაგზავნის მონიშვნა','purple')+'<p data-dco-status-line role="status"></p></form>':
   handoffAction||(receive?'<form data-dco-form="confirm_receipt">'+btn('მიღების დადასტურება','purple')+'<p data-dco-status-line role="status"></p></form>':'');
  const ref=orderNo(o.id).split('-').slice(0,2).join('-');
  const rows=arr(o.items).map(i=>{
   const selected=arr(i.selected).map(x=>[x?.label,x?.value||x?.valueId].filter(Boolean).join(': ')).filter(Boolean);
   const img=i.image&&(!selected.length||i.selectedImage===true)?
    '<img class="se-dco-line-image" src="'+thumbnail(i.image)+'" alt="" decoding="async">':
    '<span class="se-dco-trial-item-placeholder" aria-hidden="true"><img src="/assets/icons/package-purple.png" alt=""></span>';
   return '<li>'+img+'<div><strong>'+safe(i.title||'ნივთი')+'</strong><small>'+
    [i.sku,...selected].filter(Boolean).map(safe).join(' · ')+'</small></div><span>'+num(i.quantity)+' ც. · '+money(i.unitMinor,o.currency)+'</span></li>';
  }).join('');
  const history=arr(o.events).filter(e=>Object.hasOwn(rehearsalEvents,e.kind));
  return '<div class="se-dco-trial">'+
   '<aside class="se-dco-trial-note"><strong>'+ (o.rehearsalReadOnly?'საცდელი შეკვეთის არქივი':'საცდელი შეკვეთა')+'</strong><span>თანხა არ ჩამოჭრილა და ნივთი არ გაიგზავნება.</span></aside>'+
   '<section class="se-dco-journey se-dco-trial-status" data-stage="'+(current===3?'complete':'active')+'" aria-label="შეკვეთის მიმდინარეობა">'+
    '<div class="se-dco-trial-meta"><b>№ '+safe(ref)+'</b>'+dateTag(o.createdAt)+'</div>'+
    '<div class="se-dco-journey-head"><div><h2>'+safe(heading)+'</h2><p>'+safe(description)+'</p></div></div>'+
    '<ol class="se-dco-journey-steps" aria-label="შეკვეთის ეტაპები">'+steps.map((label,i)=>{
     const done=i<current||current===3,active=i===current;
     return '<li data-step="'+(done?'done':active?'current':'future')+'"'+(active?' aria-current="step"':'')+'><span aria-hidden="true">'+(done?'✓':i+1)+'</span><b>'+label+'</b></li>';
    }).join('')+'</ol>'+action+'</section>'+
   '<div class="se-dco-detail-grid">'+section('შეკვეთის ნივთები',
    (o.storeName?'<p class="se-dco-trial-store">'+safe(o.storeName)+'</p>':'')+'<ul class="se-dco-items">'+rows+'</ul>'+
    '<dl class="se-dco-costs">'+cleanRow('ნივთების ფასი',money(o.subtotalMinor,o.currency))+
    (integer(o.shippingMinor)?cleanRow('მიწოდება',money(o.shippingMinor,o.currency)):'')+
    cleanRow('შეკვეთის ჯამი',money(o.totalMinor,o.currency))+'</dl>')+
    section('ეტაპების ისტორია',history.length?'<ol class="se-dco-trial-history">'+history.slice().reverse().map(e=>
     '<li><span>'+safe(rehearsalEvents[e.kind])+'</span>'+dateTag(e.at)+'</li>').join('')+'</ol>':'<p>ისტორია შეკვეთის განახლებისას გამოჩნდება.</p>')+
    '</div><div class="se-dco-toolbar">'+workspaceLink+btn('განახლება','white','refresh')+'</div></div>';
 }
 function detail(){
  const {id,role:raw}=context(),role=roleOrBuyer(raw),back=role==='buyer'?'orders':routes[role],title='შეკვეთა';
  const gate=busyOrGuest(title,back);if(gate)return gate;
  if(!uuid(id))return shell(title,intro()+section('შეკვეთა ვერ მოიძებნა','<a class="btn btn-white" href="#/'+back+'">შეკვეთებში დაბრუნება</a>'),back);
  const c=ensure(id,role),o=c.data;
  if(o?.kind==='marketplace_batch'&&o.role==='buyer')return combinedOrder(o,c);
  // URL role is only context for the back link and GET request; do not infer permissions from it.
  const actual=['buyer','seller','admin','founder'].includes(o?.role)?(o.role==='founder'?'admin':o.role):'';
  const workspace=cardOrders&&o?.stripeMode?(actual==='admin'?'admin-dashboard?area=orders':actual==='seller'?'seller-dashboard?section=orders':''):'';
  const workspaceLink=workspace?'<a class="btn btn-white" href="#/'+workspace+'">სამუშაო რიგში დაბრუნება</a>':'';
  if(o?.rehearsal)return shell(title,status(c)+rehearsalDetail(o,actual,workspaceLink),back);
  return shell(title,(o?.stripeAftercare?stripeIntro(o):intro(cardOrders&&!!o))+'<div class="se-dco-toolbar">'+(o?'<span>'+dateTag(o.createdAt)+'</span>':'<span></span>')+
   workspaceLink+btn('განახლება','white','refresh')+'</div>'+status(c)+
   (o?orderJourney(o,actual)+'<div class="se-dco-detail-grid"><div>'+delivery(o,cardOrders&&!o.stripeAftercare?'':actual)+receipt(o,actual)+
     (cardOrders&&!o.stripeAftercare?'':settlement(o,actual))+financial(o,actual)+'</div><div>'+chat(o,cardOrders&&!o.stripeMode?'':actual)+
     (cardOrders&&!o.stripeAftercare?'':aftercare(o,actual,c)+dispute(o,actual))+'</div></div>':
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
    if(body.action==='return_lines'){c.returnQuote=null;c.returnDraft=null;c.returnReason='';c.returnEvidence=null;c.evidenceStatus='';c.evidenceError=false;}
    c.data=result;c.error='';c.notice=refundProgress[result.stripeProviderOutcome?.state]||{pickup_propose:'წინადადება გაიგზავნა.',pickup_confirm:'გატანის დრო და ადგილი შეთანხმებულია.',message:'შეტყობინება გაიგზავნა.',fulfill:'მიწოდების სტატუსი განახლდა.',return_lines:'მოთხოვნა გაიგზავნა.',refund:'გადაწყვეტილება შენახულია.',pay:result.paymentStatus==='processing'?'დადასტურება ჯერ მოწმდება.':'დადასტურების სტატუსი განახლდა.',cancel:'მოთხოვნა გაუქმდა.',dispute:'დავა გაიხსნა.',resolve_dispute:'დავის გადაწყვეტილება შენახულია.',adjudicate_dispute:'დავის გადაწყვეტილება შენახულია.',confirm_receipt:'მიღება დადასტურდა.',settle_seller:'წილი ადგილობრივად აღირიცხა.'}[body.action];
    if(['message','verify_handoff'].includes(body.action))form.reset();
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
  }else if(action==='pickup_propose'||action==='pickup_confirm'){
   body.role=c.data.role;
   body.revision=f.dataset.pickupRevision||null;
   if(action==='pickup_propose'){
    body.location=get('location');
    body.appointmentAt=get('appointment')+':00+04:00';
   }
  }else if(action==='issue_handoff'||action==='verify_handoff'){
   body.role=c.data.role;
   if(action==='verify_handoff')body.code=get('code').toUpperCase();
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
     f.querySelector('[data-dco-status-line]').textContent='ჯერ გამოთვალე დაბრუნებად აღსარიცხი ოდენობა.';return;
    }
    if(c.evidenceLoading||c.evidenceError)return;
    body.expected=c.returnQuote.token;body.reason=c.returnReason;
    if(c.returnEvidence)body.evidenceJpeg=c.returnEvidence;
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
  const focused=e.target.closest?.('[data-dco-focus]'),c=live;
  if(focused&&valid(c)&&c.role!=='buyer'&&Object.hasOwn(filters,focused.dataset.dcoFocus)){
   c.filter=c.filter===focused.dataset.dcoFocus?'all':focused.dataset.dcoFocus;
   api.render();document.querySelector('[data-dco-focus="'+focused.dataset.dcoFocus+'"]')?.focus();return;
  }
  const b=e.target.closest?.('[data-dco-action]');if(!b||!valid(c))return;
  if(b.dataset.dcoAction==='refresh')void load(c,true);
  else if(b.dataset.dcoAction==='more'&&c.cursor)void load(c,false,true);
  else if(b.dataset.dcoAction==='copy-handoff'){
   const v=c.data?.handoff,notice=b.parentElement.querySelector('[data-dco-handoff-copy]');
   if(c.data?.role!=='buyer'||c.data.rehearsalReadOnly||!v||Date.parse(v.expiresAt)<=Date.now()||!/^[0-9A-F]{10}$/.test(v.code||''))return;
   if(!navigator.clipboard?.writeText){notice.textContent='კოდი მონიშნე და დააკოპირე.';return;}
   void navigator.clipboard.writeText(v.code).then(()=>{if(valid(c)&&notice.isConnected)notice.textContent='კოდი დაკოპირდა.';})
    .catch(()=>{if(valid(c)&&notice.isConnected)notice.textContent='კოდი მონიშნე და დააკოპირე.';});
  }
  else if(b.dataset.dcoAction==='remove-evidence'){
   c.evidenceSequence=(c.evidenceSequence||0)+1;c.returnEvidence=null;c.evidenceLoading=false;c.evidenceError=false;c.evidenceStatus='';api.render();
  }else if(b.dataset.dcoAction==='show-evidence'&&uuid(b.dataset.dcoEvidenceId)){
   const box=b.nextElementSibling;
   if(box.firstElementChild){box.replaceChildren();b.textContent='თანდართული ფოტოს ნახვა';return;}
   const q=new URLSearchParams({id:c.id,role:c.role,returnEvidence:b.dataset.dcoEvidenceId});
   b.disabled=true;box.textContent='იტვირთება…';
   void fetch(endpoint+'?'+q,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([c.controller.signal,AbortSignal.timeout(15000)])}).then(async res=>{
    const d=await res.json();
    if(!res.ok||typeof d.jpeg!=='string'||d.jpeg.length>256000||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.jpeg))throw Error();
    if(!valid(c)||!box.isConnected)return;
    const image=document.createElement('img');image.alt='დაბრუნების მოთხოვნის ფოტო';image.src='data:image/jpeg;base64,'+d.jpeg;
    box.replaceChildren(image);b.textContent='ფოტოს დამალვა';
   }).catch(()=>{if(valid(c)&&box.isConnected)box.textContent='ფოტო ვერ ჩაიტვირთა. სცადე ხელახლა.';}).finally(()=>{b.disabled=false;});
  }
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
  if(input.matches?.('[data-dco-evidence]')&&valid(c)){
   const file=input.files?.[0];if(!file)return;
   const seq=c.evidenceSequence=(c.evidenceSequence||0)+1;
   c.returnEvidence=null;c.evidenceLoading=true;c.evidenceError=false;c.evidenceStatus='ფოტო მუშავდება…';api.render();
   void prepareReturnPhoto(file).then(photo=>{
    if(!valid(c)||c.evidenceSequence!==seq)return;
    c.returnEvidence=photo;c.evidenceStatus='ფოტო მზადაა.';
   }).catch(()=>{
    if(!valid(c)||c.evidenceSequence!==seq)return;
    c.evidenceError=true;c.evidenceStatus='ფოტო ვერ დამუშავდა. აირჩიე სხვა ფოტო ან გააგრძელე მის გარეშე.';
   }).finally(()=>{
    if(!valid(c)||c.evidenceSequence!==seq)return;
    c.evidenceLoading=false;api.render();
   });
   return;
  }
  if(!input.matches?.('[data-dco-filter]')||!valid(c)||!Object.hasOwn(filters,input.value))return;
  c.filter=input.value;api.render();document.querySelector('[data-dco-filter]')?.focus();
 });
 window.addEventListener('hashchange',()=>{if(live&&live.key!==location.hash)stop();});
 window.addEventListener('eshop-account-changed',stop);
 for(const [role,id] of Object.entries(routes))api.views[id]=()=>list(role);
 api.views['demo-order']=detail;
 api.views.orders=buyerOrders;
})();
