(() => {
 'use strict';
 const pages=new Set(['seller-dashboard','seller-store']);
 const orderStates={all:'ყველა',overdue:'ვადაგადაცილებული',prepare:'მოსამზადებელი',dispatch:'გასაგზავნი',pickup:'გასატანი',returns:'დაბრუნება და დავა',closed:'დასრულებული'};
 const paymentLabels={paid:'გადახდა დადასტურებულია',partially_refunded:'ნაწილობრივ დაბრუნებულია',refunded:'თანხა დაბრუნებულია'};
 const deliveryLabels={pending:'მომზადებას ელოდება',new:'ახალი შეკვეთა',unfulfilled:'მომზადებას ელოდება',not_started:'მომზადებას ელოდება',confirmed:'მიღებულია',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია',cancelled:'გაუქმებულია'};
 const pickupLabels={awaiting_proposal:'გატანის დრო შესათანხმებელია',awaiting_confirmation:'გატანის დასტურს ელოდება',confirmed:'გატანა შეთანხმებულია',overdue:'გატანის ვადა გასულია'};
 const beforePreparing=new Set(['pending','new','unfulfilled','not_started','confirmed']);
 const trackablePayments=new Set(['paid','partially_refunded','refunded']);
 const actionablePayments=new Set(['paid','partially_refunded']);
 const stripeModes=new Set(['sandbox','live','off']);
 const dateTime=new Intl.DateTimeFormat('ka-GE',{timeZone:'Asia/Tbilisi',dateStyle:'short',timeStyle:'short'});
 const lari=new Intl.NumberFormat('ka-GE',{style:'currency',currency:'GEL',minimumFractionDigits:2});
 const countFormat=new Intl.NumberFormat('ka-GE');
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?dateTime.format(new Date(x)):'';
 const s=x=>String(x??'').replace(/[<>&"']/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[k]));
 const arr=x=>Array.isArray(x)?x:[];
 const label=(labels,key,fallback)=>Object.hasOwn(labels,key)?labels[key]:fallback;
 const since=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
 const trimTitle=x=>typeof x==='string'?Array.from(x.trim()).slice(0,200).join(''):'';
 const formatPrice=(amount,currency)=>currency==='GEL'&&Number.isSafeInteger(amount)&&amount>=0?lari.formatToParts(amount/100).map(part=>part.type==='currency'?'₾':part.value).join(''):'—';
 const routeLink=(route,title,primary=false)=>'<a class="se-command-button"'+(primary?' data-kind="primary"':'')+' href="#/'+s(route)+'"'+(route==='order-notifications'?' data-demo-notice-link':'')+'>'+s(title)+'</a>';
 const glyph=(name)=>'<img src="/assets/icons/'+s(name)+'-purple.png" alt="" width="24" height="24" loading="lazy">';
 const tool=(route,title,body,icon)=>'<a class="se-command-tool" href="#/'+s(route)+'">'+
  '<span class="se-command-tool-icon">'+glyph(icon)+'</span><span><strong>'+s(title)+'</strong><small>'+s(body)+'</small></span><i aria-hidden="true">›</i></a>';
 const pill=(text,tone='neutral')=>'<span class="se-command-pill" data-tone="'+tone+'">'+s(text)+'</span>';
 const status=(text,tone='neutral')=>'<p class="se-command-status" data-tone="'+tone+'"'+(tone==='bad'?' role="alert"':' role="status"')+'>'+s(text)+'</p>';
 const issue=(o)=>o.pendingReturn===true||o.disputeStatus==='open'||o.cardDisputeActive===true;
 const paid=(o)=>actionablePayments.has(o.paymentStatus);
 const canPack=o=>paid(o)&&!issue(o)&&(beforePreparing.has(o.fulfillmentStatus)||o.fulfillmentStatus==='preparing')&&o.packLines.length>0;
 const closed=o=>['delivered','cancelled'].includes(o.fulfillmentStatus)||o.paymentStatus==='refunded';
 const priority=o=>matches(o,'overdue')?0:matches(o,'prepare')?1:matches(o,'dispatch')?2:matches(o,'pickup')?3:matches(o,'returns')?4:closed(o)?6:5;
 const oldest=(a,b)=>(Date.parse(a.createdAt)||Infinity)-(Date.parse(b.createdAt)||Infinity);
 const packingLine=i=>{
  if(!i||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>1e6)return null;
  const variants=arr(i.selected||i.options).slice(0,20).map(value=>{
   const name=trimTitle(Array.isArray(value)?value[0]:value?.label);
   const item=trimTitle(Array.isArray(value)?value[1]:value?.value||value?.valueId);
   if(item)return name?name+': '+item:item;
   return '';
  }).filter(Boolean);
  if(!variants.length&&i.details){
   for(const [key,label] of [['color','ფერი'],['size','ზომა']]){
    const value=trimTitle(i.details[key]);if(value)variants.push(label+': '+value);
   }
  }
  return {title:trimTitle(i.title)||'ნივთი',sku:trimTitle(i.sku)||'—',quantity:i.quantity,variants};
 };
 function matches(o,filter){
  if(filter==='overdue')return paid(o)&&!closed(o)&&o.pickupState==='overdue';
  if(filter==='prepare')return paid(o)&&!issue(o)&&beforePreparing.has(o.fulfillmentStatus);
  if(filter==='dispatch')return paid(o)&&!issue(o)&&o.fulfillmentStatus==='preparing'&&o.delivery!=='pickup';
  if(filter==='pickup')return paid(o)&&!issue(o)&&o.delivery==='pickup'&&['preparing','shipped'].includes(o.fulfillmentStatus);
  if(filter==='returns')return issue(o)||o.paymentStatus==='partially_refunded'||o.paymentStatus==='refunded';
  if(filter==='closed')return closed(o);
  return true;
 }
 function strictRow(o,ctx){
  if(!o||!uuid(o.id)||o.storeId!==ctx.storeId||o.role!=='seller'||!trackablePayments.has(o.paymentStatus)||
     o.stripeMode!==ctx.mode||!['sandbox','live'].includes(o.stripeMode)||currencyInvalid(o.currency))return null;
  const items=arr(o.items),first=items[0];
  const title=trimTitle(first?.title)||trimTitle(o.firstItemTitle)||trimTitle(o.itemTitle)||'ონლაინ შეკვეთა';
  return {
   id:o.id,title,createdAt:o.createdAt,currency:o.currency,totalMinor:o.totalMinor,
   paymentStatus:o.paymentStatus,fulfillmentStatus:o.fulfillmentStatus,delivery:o.delivery,pendingReturn:o.pendingReturn===true,
   disputeStatus:o.disputeStatus,cardDisputeActive:o.cardDisputeActive===true,stripeMode:o.stripeMode,rehearsal:o.rehearsal===true,
   pickupState:label(pickupLabels,o.stripePickup?.state,'')&&o.stripePickup.state||'',itemCount:items.length,
   packLines:items.map(packingLine).filter(Boolean)
  };
 }
 function currencyInvalid(currency){return currency!=='GEL';}
 function folded(x){return String(x??'').normalize('NFC').trim().toLocaleLowerCase('ka-GE');}
 const idLabel=id=>'ES-'+id.slice(0,8).toUpperCase();
 function results(c){
  const needle=folded(c.search);
  return c.orders.filter(o=>matches(o,c.filter)&&(!needle||[o.title,o.id,idLabel(o.id)].some(v=>folded(v).includes(needle))))
   .sort((a,b)=>priority(a)-priority(b)||oldest(a,b)||a.id.localeCompare(b.id));
 }
 function renderOrder(o){
  const title=label(paymentLabels,o.paymentStatus,'');
  const step=o.delivery==='pickup'&&o.fulfillmentStatus==='shipped'?'მზადაა გასატანად':
   label(deliveryLabels,o.fulfillmentStatus,'მიწოდების სტატუსი დასაზუსტებელია');
  const parts=[idLabel(o.id),...(o.itemCount>1?[countFormat.format(o.itemCount)+' პოზიცია']:[]),date(o.createdAt)].filter(Boolean);
  return '<li class="se-command-order"><div class="se-command-order-head"><div><strong>'+s(o.title)+'</strong><small>'+s(parts.join(' · '))+'</small></div><b>'+s(formatPrice(o.totalMinor,o.currency))+'</b></div>'+
   '<div class="se-command-order-marks">'+
   (title?pill(title,o.paymentStatus==='paid'?'good':'wait'):'')+pill(step,['delivered','shipped'].includes(o.fulfillmentStatus)?'good':'neutral')+
   (o.pickupState?pill(pickupLabels[o.pickupState],o.pickupState==='overdue'?'bad':'wait'):'')+
   (o.pendingReturn?pill('დაბრუნება განხილვაშია','wait'):'')+
   (o.disputeStatus==='open'||o.cardDisputeActive?pill('ღია დავა','bad'):'')+
   (o.stripeMode==='sandbox'?pill(o.rehearsal?'საცდელი გადახდა':'Stripe Sandbox','neutral'):'')+'</div>'+
   '<div class="se-command-actions">'+routeLink('demo-order?id='+encodeURIComponent(o.id)+'&role=seller','შეკვეთის დეტალები')+
   (canPack(o)?'<button type="button" class="se-command-button" data-se-seller-center-print="'+s(o.id)+'">შეფუთვის ფურცელი</button>':'')+'</div></li>';
 }
 let current=null,packing=null;
 function closePacking(){
  if(!packing)return;
  const old=packing;packing=null;old.close();old.remove();
 }
 function showPacking(c,id){
  const o=c.orders.find(x=>x.id===id);if(!o||!canPack(o)||!valid(c))return;
  closePacking();
  const dialog=document.createElement('dialog');dialog.className='se-command-seller-slip';dialog.setAttribute('aria-label','შეფუთვის ფურცელი');
  dialog.innerHTML='<header><h2>შეფუთვის ფურცელი</h2><p>'+s(c.storeName)+' · '+s(idLabel(o.id))+'</p>'+
   (o.stripeMode==='sandbox'?'<p><strong>საცდელი შეკვეთა · არ გააგზავნო</strong></p>':'')+'</header>'+
   '<table><thead><tr><th scope="col">პროდუქტი / ვარიანტი</th><th scope="col">კოდი</th><th scope="col">რაოდენობა</th></tr></thead><tbody>'+
   o.packLines.map(i=>'<tr><td>'+s(i.title)+(i.variants.length?'<br><small>'+s(i.variants.join(' · '))+'</small>':'')+'</td><td>'+s(i.sku)+'</td><td>'+s(countFormat.format(i.quantity))+'</td></tr>').join('')+
   '</tbody></table><footer><button type="button" class="se-command-button" data-pack-print>დაბეჭდვა</button><button type="button" class="se-command-button" data-pack-close>დახურვა</button></footer>';
  dialog.querySelector('[data-pack-print]').addEventListener('click',()=>{if(valid(c)&&packing===dialog)window.print();});
  dialog.querySelector('[data-pack-close]').addEventListener('click',closePacking);
  dialog.addEventListener('close',()=>{if(packing===dialog)packing=null;dialog.remove();},{once:true});
  packing=dialog;document.body.append(dialog);dialog.showModal();
 }
 const valid=c=>!!c&&c===current&&c.api.state.localUserId===c.actor&&pages.has(c.api.state.page);
 function reset(){closePacking();current?.controller.abort();current=null;}
 async function json(url,signal){
  const r=await fetch(url,{cache:'no-store',credentials:'same-origin',signal});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!data||typeof data!=='object')throw Error(r.status===401?'login':r.status===403?'denied':r.status===429?'limit':'unavailable');
  return data;
 }
 function paint(c,focus=''){
  if(!valid(c))return;
  c.api.render();
  if(focus)queueMicrotask(()=>{if(valid(c))document.querySelector('[data-se-seller-center-action="'+focus+'"]')?.focus({preventScroll:true});});
 }
 async function load(c,{more=false,manual=false}={}){
  if(!valid(c)||c.busy||more&&!c.next)return;
  c.busy=true;c.error='';
  if(manual)paint(c);
  try{
   const signal=AbortSignal.any([c.controller.signal,AbortSignal.timeout(12000)]);
   const d=more?{mode:c.mode}:await json('/api/v1/stripe/mode',signal);
   if(!stripeModes.has(d.mode))throw Error('unavailable');
   if(!valid(c))return;
   if(!more)c.rehearsal=d.mode==='off'&&d.rehearsal===true;
   c.mode=c.rehearsal?'sandbox':d.mode;
   if(c.mode==='off'){c.orders=[];c.next=null;c.loaded=true;return;}
   const q=new URLSearchParams({role:'seller'});
   if(more){q.set('before',c.next.before);q.set('beforeId',c.next.beforeId);}
   const data=await json('/api/v1/account/local-commerce?'+q,signal);
   if(data.mode!=='demo'||!Array.isArray(data.orders))throw Error('unavailable');
   if(!valid(c))return;
   const rows=data.orders.map(x=>strictRow(x,c)).filter(Boolean);
   c.orders=Array.from(new Map((more?[...c.orders,...rows]:rows).map(o=>[o.id,o])).values());
   if(!more)c.cursors.clear();
   const next=uuid(data.next?.beforeId)&&since(data.next?.before)?data.next:null;
   const pair=next?next.before+'|'+next.beforeId.toLowerCase():'';
   c.next=pair&&!c.cursors.has(pair)?next:null;
   if(c.next)c.cursors.add(pair);
   c.loaded=true;
  }catch(e){
   if(!valid(c)||e.name==='AbortError')return;
   c.error=e.message;c.loaded=false;c.orders=[];c.next=null;
  }finally{c.busy=false;paint(c,manual?(more?'more':'refresh'):'');}
 }
 function modeCard(c){
  const content=c.rehearsal?'შეკვეთები ჩვეულებრივ ჩანს. მხოლოდ გადახდა და მიწოდებაა საცდელი, თანხა არ იჭრება.':c.mode==='sandbox'?'Stripe-ის სატესტო რეჟიმი ჩართულია. რეალური თანხა არ ჩამოიჭრება და არ ჩაირიცხება.':
   c.mode==='live'?'ნაჩვენებია Stripe-ის დადასტურებული გადახდები.':'საჯარო საიტზე ონლაინ გადახდა გამორთულია. პროდუქტის გვერდზე ცალკე საცდელი გადახდა ამ მაღაზიის შეკვეთას არ ქმნის.';
  return !c.mode?(c.error?'':status('გადახდის რეჟიმი მოწმდება…')):status(content,c.mode==='live'?'good':c.mode==='sandbox'?'wait':'neutral');
 }
 const control=(name,title,disabled=false)=>'<button type="button" class="se-command-button" data-se-seller-center-action="'+name+'"'+(disabled?' disabled':'')+'>'+title+'</button>';
 function output(c){
  if(c.error){
   const msg={login:'შეკვეთების სანახავად ხელახლა შედი ანგარიშში.',denied:'ამ მაღაზიის შეკვეთებზე წვდომა შეზღუდულია.',limit:'მოთხოვნები დროებით შეიზღუდა. ცოტა ხანში განაახლე.'};
   return status(label(msg,c.error,'შეკვეთების მონაცემები ვერ ჩაიტვირთა. განაახლე და სცადე ხელახლა.'),'bad');
  }
  if(c.busy&&!c.loaded||!c.loaded)return status('შეკვეთები იტვირთება…');
  if(c.mode==='off')return '<div class="se-command-empty"><strong>ონლაინ შეკვეთების რეჟიმი გამორთულია</strong><p>რიგი ხელმისაწვდომი გახდება შესაბამის Stripe გარემოში.</p></div>';
  const list=results(c);
  const caption=c.search||c.filter!=='all'?'ნაპოვნია '+countFormat.format(list.length):'ჩატვირთულია '+countFormat.format(c.orders.length);
  return '<p class="se-command-note" role="status">'+caption+' · ვადაგადაცილებული და მოსამზადებელი შეკვეთები პირველია.</p>'+
   (list.length?'<ul class="se-command-orders">'+list.map(renderOrder).join('')+'</ul>':
    '<div class="se-command-empty"><strong>'+s(c.search||c.filter!=='all'?'ამ ფილტრით შეკვეთები არ ჩანს':'ონლაინ შეკვეთა ჯერ არ ჩანს')+'</strong><p>'+
    s(c.next?'სხვა ჩანაწერების სანახავად გახსენი შემდეგი გვერდი.':'გადახდის დადასტურებული შეკვეთა ამ რიგში გამოჩნდება.')+'</p></div>')+
   (c.next?control('more',c.busy?'იტვირთება…':'შემდეგი შეკვეთების ნახვა',c.busy):'');
 }
 function queue(c){
  const options=Object.entries(orderStates).map(([v,n])=>'<option value="'+v+'"'+(v===c.filter?' selected':'')+'>'+s(n)+'</option>').join('');
  const totals=c.loaded&&c.mode!=='off'&&!c.error?'<div class="se-command-metrics" aria-label="ჩატვირთული შეკვეთების შეჯამება">'+
   ['overdue','prepare','dispatch','pickup','returns'].map(k=>'<button type="button" class="se-command-metric" data-se-seller-center-filter="'+k+'" aria-pressed="'+(k===c.filter)+'"><strong>'+countFormat.format(c.orders.filter(o=>matches(o,k)).length)+'</strong><span>'+s(orderStates[k])+'</span></button>').join('')+'</div>':'';
  return '<section class="se-command-section" id="seSellerCenterOrders" aria-labelledby="seSellerCenterOrdersTitle">'+
   '<header class="se-command-section-head"><div><span class="se-command-eyebrow">01 · ყოველდღიური სამუშაო</span><h2 id="seSellerCenterOrdersTitle" tabindex="-1">ონლაინ შეკვეთები</h2></div>'+control('refresh','განახლება',c.busy)+'</header>'+
   modeCard(c)+totals+
   (c.loaded&&c.mode!=='off'&&!c.error?'<form class="se-command-filter" data-se-seller-center-query role="search" aria-label="შეკვეთების ძებნა">'+
    '<label>შეკვეთის ძებნა<input type="search" name="search" aria-controls="seSellerCenterResults" maxlength="120" value="'+s(c.search)+'" placeholder="პროდუქტი ან შეკვეთის ნომერი"></label>'+
    '<label>ეტაპი<select name="filter" aria-controls="seSellerCenterResults">'+options+'</select></label></form>':'')+
   '<div id="seSellerCenterResults">'+output(c)+'</div></section>';
 }
 function keepOpen(c,key,sel){
  if(!valid(c))return false;
  const root=document.querySelector('[data-se-seller-center]');
  if(root?.dataset.seSellerCenter===c.storeId){const el=root.querySelector(sel);if(el)c.folds[key]=el.open;}
  return !!c.folds[key];
 }
 function advanced(c,store){
  const cityOpen=keepOpen(c,'city','[data-city-rates=seller]');
  const city=window.ShopEasyCityDelivery?.manage(false,cityOpen)?.replace('პირობები საბოლოოდ შეძენის ჩატში დასტურდება.','მიწოდების პირობები საბოლოოდ შეკვეთის გაფორმებისას მოწმდება.')||'';
  return '<section class="se-command-section" id="seSellerCenterDelivery" aria-labelledby="seSellerCenterDeliveryTitle"><header class="se-command-section-head"><div><span class="se-command-eyebrow">03 · მიწოდება</span><h2 id="seSellerCenterDeliveryTitle" tabindex="-1">გატანა და მიწოდება</h2></div></header>'+
   '<p>Stripe-ის შეკვეთაზე გატანის შეთანხმება, მომზადება და გაგზავნა უშუალოდ შეკვეთის დეტალებში მართე. გადახდას მხოლოდ Stripe ადასტურებს.</p>'+
   city+(window.ShopEasySellerPause?.panel()||'')+
   '<div class="se-command-tools">'+tool('marketplace-store?id='+encodeURIComponent(store.id),'საჯარო მაღაზია','ნახე გვერდი მყიდველის თვალით','eye')+'</div></section>';
 }
 function focusSection(key){
  const section=document.getElementById('seSellerCenter'+key);
  if(!section)return false;
  section.querySelector('h2')?.focus({preventScroll:true});
  section.scrollIntoView({block:'start'});
  return true;
 }
 function focusRequestedOrders(c,page){
  const hash=window.location?.hash||'';
  if(page!=='seller-dashboard'||new URLSearchParams(hash.split('?')[1]||'').get('section')!=='orders'){
   c.focusRequest='';return;
  }
  if(c.focusRequest===hash)return;
  c.focusRequest=hash;
  let frames=0;
  const tryFocus=()=>{
   if(!valid(c)||c.focusRequest!==hash||window.location?.hash!==hash)return;
   if(!focusSection('Orders')&&++frames<8)requestAnimationFrame(tryFocus);
  };
  requestAnimationFrame(tryFocus);
 }
 function render({store,api,page}){
  if(!store||store.status!=='approved'||!uuid(store.id)||!api.state.localUserId)return '';
  if(!current||current.actor!==api.state.localUserId||current.storeId!==store.id||current.api!==api){
   reset();const c=current={storeId:store.id,actor:api.state.localUserId,api,controller:new AbortController(),mode:'',error:'',busy:false,loaded:false,orders:[],next:null,cursors:new Set(),filter:'all',search:'',folds:{},focusRequest:''};
   queueMicrotask(()=>void load(c));
  }
  const c=current;c.storeName=trimTitle(store.name)||'მაღაზია';
  focusRequestedOrders(c,page);
  return '<main class="screen has-nav se-command-center se-command-seller se-account-page se-seller-workspace-page" data-se-seller-center="'+s(store.id)+'">'+
   '<div class="se-command-wrap"><div class="se-command-top">'+routeLink('profile','უკან · პროფილი')+
   routeLink('marketplace-store?id='+encodeURIComponent(store.id),'საჯარო მაღაზია')+'</div>'+
   '<header class="se-command-hero se-illustrated-hero se-shop-hero"><div class="se-command-hero-copy"><span class="se-command-eyebrow">EasyShop · მაღაზიის პანელი</span><h1>'+s(store.name||'ჩემი მაღაზია')+'</h1>'+
   pill('დამტკიცებული მაღაზია','good')+'</div>'+
   '<img class="se-command-hero-image" src="/assets/img/workspace-store-v1.png" width="384" height="384" alt="" decoding="async">'+
   '<div class="se-command-hero-actions">'+routeLink('seller-products?new=1','+ პროდუქტის დამატება',true)+routeLink('order-notifications','შეკვეთების შეტყობინებები')+'</div></header>'+
   '<nav class="se-command-jump se-command-icon-nav" aria-label="მაღაზიის პანელის სექციები">'+[
    ['Orders','შეკვეთები','package'],['Tools','კატალოგი და ფინანსები','grid'],['Delivery','მიწოდება','truck']
   ].map(([key,title,art])=>'<button type="button" class="se-command-button" data-se-seller-center-jump="'+key+'">'+glyph(art)+'<span>'+s(title)+'</span></button>').join('')+'</nav>'+
   '<div class="se-command-grid">'+queue(c)+
   '<section class="se-command-section" id="seSellerCenterTools" aria-labelledby="seSellerCenterToolsTitle"><header class="se-command-section-head"><div><span class="se-command-eyebrow">02 · მართვის ხელსაწყოები</span><h2 id="seSellerCenterToolsTitle" tabindex="-1">კატალოგი და ფინანსები</h2></div></header>'+
   '<div class="se-command-tools">'+
   tool('seller-products','პროდუქტები და მონახაზები','ფასები, ვარიანტები, ატვირთვა და გამოქვეყნება','package')+
   tool('shop-operations?tab=stock','მარაგი','თავისუფალი და დაჯავშნილი რაოდენობა, შევსება და ისტორია','grid')+
   tool('seller-taxonomy-requests','კატეგორიისა და ბრენდის მოთხოვნები','გაგზავნილი მოთხოვნების სტატუსი','info')+
   tool('seller-stripe-finance','Stripe-ის ფინანსები','გადახდები, თანხის დაბრუნება და მაღაზიის გამოთვლილი წილი','credit-card')+
   (c.mode==='sandbox'&&!c.rehearsal?tool('seller-stripe-store-rewards','კუპონები და კრედიტი','Stripe შეკვეთებზე მოქმედი შეთავაზებები','gift'):'')+
   tool('shop-operations?tab=hours','სამუშაო საათები','საჯარო განრიგის მართვა','clock')+
   tool('shop-operations?tab=staff','გუნდი','თანამშრომლების წვდომის მართვა','user')+
   '</div></section>'+advanced(c,store)+'</div>'+
   '<section class="se-command-section" aria-labelledby="seSellerCenterOffers"><h2 id="seSellerCenterOffers">შეთავაზებები მაღაზიებისთვის</h2>'+
   (api.sellerOfferBanner?.()||'')+'</section>'+
   '<details class="se-command-section se-command-fold"><summary>ონლაინ შეკვეთების ძველი ჩანაწერები</summary><p>არქივი მიმდინარე სამუშაო რიგში არ ითვლება.</p>'+
   routeLink('demo-seller-orders?view=local-history','წინა შეკვეთების არქივი')+'</details></div></main>';
 }
 function recalc(c){
  const dest=document.getElementById('seSellerCenterResults');if(dest)dest.innerHTML=output(c);
  document.querySelectorAll('[data-se-seller-center-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.seSellerCenterFilter===c.filter)));
 }
 document.addEventListener('click',e=>{
  const c=current,hit=e.target?.closest?.('[data-se-seller-center-action],[data-se-seller-center-filter],[data-se-seller-center-jump],[data-se-seller-center-print]');
  if(!hit||!hit.closest('[data-se-seller-center]')||!valid(c)||hit.disabled)return;
  if(hit.dataset.seSellerCenterPrint){showPacking(c,hit.dataset.seSellerCenterPrint);return;}
  const key=hit.dataset.seSellerCenterFilter,jump=hit.dataset.seSellerCenterJump,action=hit.dataset.seSellerCenterAction;
  if(Object.hasOwn(orderStates,key)){
   c.filter=c.filter===key?'all':key;
   const dropdown=document.querySelector('[data-se-seller-center-query] select');if(dropdown)dropdown.value=c.filter;
   recalc(c);return;
  }
  if(['Orders','Tools','Delivery'].includes(jump)){
   focusSection(jump);return;
  }
  if(action==='refresh'||action==='more')void load(c,{manual:true,more:action==='more'});
 });
 document.addEventListener('input',e=>{
  const c=current,form=e.target?.form;
  if(!valid(c)||!form?.matches('[data-se-seller-center-query]'))return;
  if(e.target.name==='search')c.search=String(e.target.value).slice(0,120);
  else if(e.target.name==='filter'&&Object.hasOwn(orderStates,e.target.value))c.filter=e.target.value;
  else return;
  recalc(c);
 });
 document.addEventListener('submit',e=>{if(e.target?.matches?.('[data-se-seller-center-query]'))e.preventDefault();});
 window.addEventListener('hashchange',()=>{if(!pages.has(location.hash.replace(/^#\/?/,'').split('?')[0]))reset();});
 window.addEventListener('eshop-account-changed',reset);
 window.ShopEasySellerCommandCenter=Object.freeze({render});
})();
