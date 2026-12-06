(() => {
 'use strict';
 const adminPages=new Set(['admin-dashboard','admin-menu']);
 const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
 const positive=v=>Number.isSafeInteger(v)&&v>=0;
 const arr=v=>Array.isArray(v)?v:[];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const count=new Intl.NumberFormat('ka-GE',{maximumFractionDigits:0});
 const gel=new Intl.NumberFormat('ka-GE',{style:'currency',currency:'GEL',minimumFractionDigits:2});
 const frac=new Intl.NumberFormat('ka-GE',{minimumIntegerDigits:2,useGrouping:false});
 const time=new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium',timeStyle:'short',hourCycle:'h23',timeZone:'Asia/Tbilisi'});
 const decimal=v=>typeof v==='string'&&/^(?:0|[1-9][0-9]{0,29})$/.test(v);
 const number=v=>decimal(v)?count.format(BigInt(v)):positive(v)?count.format(v):'—';
 function money(v){
  if(!decimal(v)&&!positive(v))return '—';
  const big=BigInt(v);
  return gel.formatToParts(big/100n).map(p=>p.type==='fraction'?frac.format(big%100n):p.type==='currency'?'₾':p.value).join('');
 }
 const date=v=>v&&Number.isFinite(Date.parse(v))?time.format(new Date(v)):'';
 const owned=api=>window.ShopEasyPublicStore===true&&
  (window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true)&&!window.ShopEasyAccountLoading&&
  api?.state?.publicFounder===true&&api.state.localRole==='admin'&&
  typeof api.state.localUserId==='string'&&api.state.localUserId.length>0;
 const route=(section,params)=>'admin-dashboard'+(section==='overview'?'':'?'+new URLSearchParams({area:section,...params}).toString());
 const navTitle={overview:'მიმოხილვა',orders:'შეკვეთები',payments:'ფინანსები',catalog:'კატალოგი',team:'გუნდი',readiness:'გაშვების მზაობა'};
 const navArt={overview:'home',orders:'package',payments:'credit-card',catalog:'grid',team:'user',readiness:'shield'};
 const payLabels={paid:'გადახდა დადასტურებულია',pending:'გადახდას ელოდება',processing:'Stripe ამოწმებს',partially_refunded:'ნაწილობრივ დაბრუნდა',refunded:'თანხა დაბრუნდა',declined:'გადახდა ვერ შესრულდა',expired:'გადახდის ვადა ამოიწურა',cancelled:'გაუქმებულია',canceled:'გაუქმებულია'};
 const fulfillLabels={unfulfilled:'მოსამზადებელია',pending:'მოსამზადებელია',awaiting_payment:'გადახდას ელოდება',new:'ახალი შეკვეთა',confirmed:'შეკვეთა მიღებულია',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია',cancelled:'გაუქმებულია',canceled:'გაუქმებულია'};
 const filters={all:'ყველა',unpaid:'გადახდის მოლოდინში',paid:'გადახდილი',fulfillment:'მოსამზადებელი / გასაგზავნი',pickup:'შესათანხმებელი გატანა',late:'დაგვიანებული გატანა',returns:'განსახილველი დაბრუნება',disputes:'ღია დავები',delivered:'ჩაბარებული',failed:'ვერ შესრულდა'};
 const mainCatalog=[
  ['პროდუქტები','განთავსება, რედაქტირება და არქივი','admin-products','package'],
  ['მარაგი','სრული, დაჯავშნილი და ხელმისაწვდომი რაოდენობა','admin-inventory','grid'],
  ['ძირითადი კატეგორიები','კატალოგის მთავარი განყოფილებები','admin-categories','grid'],
  ['ქვეკატეგორიები','სტრუქტურა, გადატანა და რედაქტირება','admin-subcategories','grid'],
  ['ბრენდები','ლოგოები და კატეგორიებთან კავშირი','admin-brands','star'],
  ['მედიათეკა','ფოტოების მართვა','admin-media','image'],
  ['კატალოგის კონტროლი','დუბლიკატები, ფოტოები და მარაგის ჩანაწერები','admin-catalog-ops','eye'],
  ['იმპორტი / ექსპორტი','კატალოგის ფაილები','admin-import-export','download']
 ];
 const storefrontCatalog=[
  ['მთავარი გვერდის ბანერები','საჯარო გვერდის სლაიდები და ისტორია','admin-banners','image'],
  ['მაღაზიების ბანერები','მაღაზიებისთვის განკუთვნილი შეთავაზებები','admin-seller-offers','image'],
  ['კამპანიები და კოლექციები','გამორჩეული პროდუქტების ნაკრები და რეკლამა','admin-promotions','star'],
  ['კატეგორიის მოთხოვნები','გამყიდველების ქვეკატეგორიებისა და ბრენდების მოთხოვნები','admin-taxonomy-requests','mail']
 ];
 const team=[
  ['განაცხადების ერთიანი რიგი','მაღაზიების, ქვეკატეგორიებისა და ბრენდების განხილვა','admin-requests?filter=pending','package','requests'],
  ['მაღაზიები','მაღაზიის განაცხადი და მიმდინარე სტატუსი','admin-sellers','package'],
  ['მომხმარებლები','ანგარიშების ნახვა და წვდომის კონტროლი','admin-customers','user'],
  ['როლები და უფლებები','მხოლოდ უფლებამოსილი ანგარიშებისთვის','admin-roles','shield'],
  ['მოქმედებების ჟურნალი','ვინ, როდის და რა შეცვალა','admin-audit','clock'],
  ['მხარდაჭერა','მიმართვები, მათ შორის შეკვეთაზე მიბმული დახმარება','admin-helpdesk','mail'],
  ['შეფასებების მოდერაცია','შეფასებები და საჩივრები','notifications','star'],
  ['განცხადებების საჩივრები','კატალოგის პროდუქტებზე შემოსული შეტყობინებები','notifications?panel=listing-reports','bell'],
  ['კითხვა-პასუხის მოდერაცია','პროდუქტებზე საჯარო კითხვების განხილვა','product-question-moderation','mail']
 ];
 const operations=[
  ['ლოგისტიკა','ტარიფები, საწყობები და კურიერები','business-logistics','truck'],
  ['ბიზნესის ინსტრუმენტები','კორპორაციული შესყიდვები და ანგარიშები','business-tools','grid'],
  ['ანალიტიკა','კამპანიები და წინა სისტემის ჩანაწერები','business-reporting','eye'],
  ['შეკვეთის შეტყობინებები','ცვლილებებისა და საჭირო მოქმედებების შეტყობინებები','order-notifications','bell'],
  ['შეკვეთების სამუშაო რიგი','სისტემიდან შემოსული დავები, დაბრუნებები და შეფერხებები','demo-order-queue','package']
 ];
 const fundMetrics=[
  ['orderCount','დადასტურებული შეკვეთები'],['capturedMinor','დადასტურებული გადახდები'],
  ['refundedMinor','თანხა დაბრუნდა'],['pendingRefundMinor','დაბრუნება მუშავდება'],
  ['netMinor','დაბრუნებების შემდეგ'],['sellerDueMinor','გამყიდველებისთვის გამოთვლილი წილი'],
  ['unknownCommissionCount','დაუზუსტებელი საკომისიო']
 ];
 let active=null;
 const assets=new Set(['home','grid','package','truck','eye','bell','mail','shield','user','star','credit-card','image','download','clock']);
 const icon=glyph=>{
  const fallback={image:'◇',download:'↓',clock:'◷'};
  return fallback[glyph]?'<span class="se-command-glyph" aria-hidden="true">'+fallback[glyph]+'</span>':
   '<span class="se-command-glyph" aria-hidden="true"><img src="/assets/icons/'+(assets.has(glyph)?glyph:'grid')+'-purple.png" alt="" width="24" height="24"></span>';
 };
 const link=(href,label,outline=false)=>'<a class="btn se-command-button '+(outline?'btn-white':'btn-purple')+'" data-kind="'+(outline?'secondary':'primary')+'" href="#/'+esc(href)+'"'+(href==='order-notifications'?' data-demo-notice-link':'')+'>'+esc(label)+'</a>';
 const control=(name,label,disabled=false)=>'<button type="button" class="btn btn-white se-command-button" data-admin-command="'+esc(name)+'"'+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
 const note=(text,tone='neutral',role='')=>'<p class="se-command-notice" data-tone="'+tone+'"'+(role?' role="'+role+'"':'')+'>'+esc(text)+'</p>';
 const section=(title,body,hint='',extra='')=>'<section class="se-command-section'+(extra?' '+extra:'')+'"><header class="se-command-section-head"><div><h2>'+esc(title)+'</h2>'+
  (hint?'<p>'+esc(hint)+'</p>':'')+'</div></header>'+body+'</section>';
 const links=items=>'<div class="se-command-links">'+items.map(([t,d,to,g,tag])=>
  '<a class="se-command-link" href="#/'+esc(to)+'">'+icon(g)+'<span><strong>'+esc(t)+'</strong><small'+(tag==='requests'?' data-owner-store-note aria-live="polite"':'')+'>'+esc(d)+
  '</small></span><i aria-hidden="true">→</i></a>').join('')+'</div>';
 const metric=(t,v,destination)=>'<'+(destination?'a href="#/'+esc(destination)+'"':'div')+' class="se-command-metric"><strong>'+esc(v)+'</strong><span>'+esc(t)+'</span></'+(destination?'a':'div')+'>';
 const pill=(t,tone='neutral')=>'<span class="se-command-pill" data-tone="'+tone+'">'+esc(t)+'</span>';
 function selection(page){
  const q=new URLSearchParams(location.hash.split('?')[1]||'');
  const area=page==='admin-menu'?'team':q.get('area');
  const filter=q.get('filter'), needle=(q.get('q')||'').trim().normalize('NFC').slice(0,100);
  return {area:Object.hasOwn(navTitle,area)?area:'overview',filter:Object.hasOwn(filters,filter)?filter:'all',needle};
 }
 function current(c){
  return !!c&&active===c&&owned(c.api)&&c.actor===c.api.state.localUserId&&adminPages.has(c.api.state.page);
 }
 const repaint=c=>{if(current(c))c.api.render();};
 function stop(){
  if(!active)return;
  for(const entry of Object.values(active.entries))entry.controller?.abort();
  active=null;
 }
 function rowMatches(o,what){
  if(what==='unpaid')return ['pending','processing'].includes(o.paymentStatus);
  if(what==='paid')return ['paid','partially_refunded'].includes(o.paymentStatus);
  if(what==='failed')return ['declined','expired','cancelled','canceled'].includes(o.paymentStatus);
  if(what==='fulfillment')return rowMatches(o,'paid')&&['unfulfilled','pending','new','confirmed','not_started','preparing'].includes(o.fulfillmentStatus);
  if(what==='pickup')return ['awaiting_proposal','awaiting_confirmation'].includes(o.stripePickup?.state);
  if(what==='late')return o.stripePickup?.state==='overdue';
  if(what==='returns')return o.pendingReturn===true||arr(o.returns).some(r=>['pending','requested'].includes(r.status));
  if(what==='disputes')return o.disputeStatus==='open';
  if(what==='delivered')return o.fulfillmentStatus==='delivered';
  return true;
 }
 function modeOf(c){return c.entries.mode?.data?.mode??null;}
 const rehearsal=c=>c.entries.mode?.data?.rehearsal===true;
 const providerScope=(mode,trial)=>String(mode)+'/'+(trial?'simulation':'provider');
 function makeData(c,type,data,cursor){
  if(type==='mode'){
   if(!['off','sandbox','live'].includes(data?.mode))throw Error('invalid_response');
   return {mode:data.rehearsal===true&&data.mode==='off'?'sandbox':data.mode,rehearsal:data.rehearsal===true&&data.mode==='off'};
  }
  if(type==='finance'){
   if(data?.provider!=='stripe'||data.view!=='admin'||data.mode!==modeOf(c)||data.report?.currency!=='GEL'||
    fundMetrics.some(([name])=>!decimal(data.report[name])))throw Error('invalid_response');
   return {report:Object.fromEntries(fundMetrics.map(([name])=>[name,data.report[name]]))};
  }
  if(type==='readiness'){
   if(!positive(data?.catalog?.availableListings)||typeof data.checkout?.hasPickupAgreementSchema!=='boolean'||
    typeof data.checkout?.hasReturnEvidenceSchema!=='boolean')throw Error('invalid_response');
   return data;
  }
  if(data?.mode!=='demo'||!Array.isArray(data.orders))throw Error('invalid_response');
  // Explicit mode annotation comes from the authenticated list endpoint; never
  // show unannotated legacy records, even if they look like paid orders.
  const entries=data.orders.filter(o=>uuid(o?.id)&&o.stripeMode===modeOf(c)&&(o.rehearsal===true)===rehearsal(c));
  const merged=cursor?[...arr(c.entries.orders.data?.records),...entries]:entries;
  const next=uuid(data.next?.beforeId)&&typeof data.next?.before==='string'&&Number.isFinite(Date.parse(data.next.before))&&
   (!cursor||cursor.beforeId!==data.next.beforeId||cursor.before!==data.next.before)?
    {before:data.next.before,beforeId:data.next.beforeId}:null;
  return {records:[...new Map(merged.map(o=>[o.id,o])).values()],next};
 }
 function target(c,type,cursor){
  if(type==='mode')return '/api/v1/stripe/mode';
  if(type==='finance')return '/api/v1/account/stripe-order-finance?view=admin';
  if(type==='readiness')return '/api/v1/admin/release-readiness?'+new URLSearchParams({userId:c.actor});
  return '/api/v1/account/local-commerce?'+new URLSearchParams({role:'admin',...cursor});
 }
 function entry(c,type){return c.entries[type]??(c.entries[type]={data:null,error:'',busy:false,controller:null});}
 function needed(c){
  const {area}=selection(c.api.state.page),mode=modeOf(c);
  const wants=['mode'];
  if(area==='readiness'||area==='payments')wants.push('readiness');
  if(mode==='sandbox'||mode==='live'){
   if(area==='overview'||area==='orders')wants.push('orders');
   if(area==='payments'&&!rehearsal(c))wants.push('finance');
  }
  return wants;
 }
 function ensure(c){
  for(const type of needed(c)){
   const e=entry(c,type);
   if(!e.busy&&!e.error&&!e.data)void load(c,type);
  }
 }
 async function load(c,type,cursor=null){
  if(!current(c))return;
  const e=entry(c,type);
  if(e.busy)return;
  if(['finance','orders'].includes(type)&&!['sandbox','live'].includes(modeOf(c)))return;
  const controller=e.controller=new AbortController();
  const scope=providerScope(modeOf(c),rehearsal(c));
  e.busy=true;e.error='';
  try{
   const response=await fetch(target(c,type,cursor),{credentials:'same-origin',cache:'no-store',
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
   if(!response.ok)throw Error(response.status===401||response.status===403?'forbidden':'unavailable');
   const data=await response.json();
   if(!current(c)||controller.signal.aborted||(['finance','orders'].includes(type)&&scope!==providerScope(modeOf(c),rehearsal(c))))return;
   const cleaned=makeData(c,type,data,cursor);
   e.data=cleaned;
   if(type==='mode'&&scope!==providerScope(cleaned.mode,cleaned.rehearsal)){
    for(const key of ['orders','finance']){
     if(c.entries[key]){c.entries[key].controller?.abort();delete c.entries[key];}
    }
   }
  }catch(error){
   if(current(c)&&!controller.signal.aborted){
    e.error=error.message==='forbidden'?'forbidden':'unavailable';
    if(!cursor)e.data=null;
   }
  }finally{
   e.busy=false;if(e.controller===controller)e.controller=null;
   if(current(c)&&!controller.signal.aborted){ensure(c);repaint(c);}
  }
 }
 const modeText={
  off:['ონლაინ გადახდა გამორთულია','ახალი შეკვეთა ვერ გაფორმდება, სანამ რეალურ გადახდას არ დავაკავშირებთ. ძველი შეკვეთები არქივში ინახება.','neutral'],
  sandbox:['Stripe Sandbox','Stripe ადასტურებს სატესტო შეკვეთებს. რეალური თანხა არ ჩამოიჭრება და არ ირიცხება.','wait'],
  live:['Stripe ჩართულია','ნაჩვენებია Stripe-ის მიმდინარე რეჟიმის ჩანაწერები. სტატუსები Stripe-ის დადასტურებას ეფუძნება.','good']
 };
 function modeBanner(c){
  const e=entry(c,'mode'),mode=modeOf(c);
  if(e.error)return note('Stripe-ის მდგომარეობა ვერ შემოწმდა. განახლების შემდეგ სცადე ხელახლა.','error','alert');
  if(!mode)return note('Stripe-ის მდგომარეობა მოწმდება…','neutral','status');
  const [title,copy,tone]=rehearsal(c)?['საცდელი ანგარიშსწორება','შეკვეთის ეტაპები მუშაობს ჩვეულებრივ. თანხა არ ჩამოიჭრება და მარაგი არ იცვლება.','wait']:modeText[mode];
  return '<aside class="se-command-notice" aria-label="გადახდის რეჟიმი" data-tone="'+tone+'"><strong>'+esc(title)+'</strong><p>'+esc(copy)+'</p></aside>';
 }
 const unavailable=(e,noun)=>note(e.error==='forbidden'?'ამ მონაცემებზე წვდომა ვერ დადასტურდა.':noun+' ვერ ჩაიტვირთა. განაახლე და სცადე ხელახლა.','error','alert');
 const orderViewLink=(filter='all')=>route('orders',filter==='all'?{}:{filter});
 function overview(c){
  const q=entry(c,'orders');
  const records=q.data?.records;
  const cards=[['fulfillment','მომზადება / გაგზავნა'],['late','გატანის ვადა გასულია'],['returns','განსახილველი დაბრუნება'],['disputes','ღია დავა']];
  const summary=modeOf(c)==='off'?note('ონლაინ შეკვეთების სამუშაო რიგი გამოჩნდება Stripe-ის შეკვეთების ჩართვის შემდეგ.'):
   c.entries.mode?.error?note('Stripe-ის რეჟიმის გადამოწმებამდე სამუშაო რიგს ვერ ვაჩვენებთ.'):
   q.error?unavailable(q,'შეკვეთების რიგი'):!records?note('სამუშაო რიგი იტვირთება…','neutral','status'):
    '<div class="se-command-metrics">'+cards.map(([key,title])=>metric(title,number(records.filter(r=>rowMatches(r,key)).length),orderViewLink(key))).join('')+'</div>'+
    '<p class="se-command-caption">რაოდენობა ითვლება შეკვეთების ჩატვირთულ პირველ გვერდზე.</p>';
  return section('მოქმედებები შეკვეთებზე',summary+'<div class="se-command-actions">'+link(route('orders'),'ონლაინ შეკვეთები')+
    link(route('payments'),'ფინანსები',true)+link('order-notifications','შეკვეთის შეტყობინებები',true)+'</div>','მომზადება, გატანა, დაბრუნებები და დავები')+
   section('ყოველდღიური მართვა',links([team[0],mainCatalog[0],mainCatalog[1],team[5],operations[0],operations[3],
    ['გაშვების მზაობა','მარაგი, გატანა და დაბრუნების მოდული',route('readiness'),'eye']]));
 }
 const orderTitle=o=>arr(o.items)[0]?.title||o.firstItemTitle||'შეკვეთა';
 const orderNo=id=>'ES-'+id.toUpperCase();
 const strip=v=>String(v??'').normalize('NFC').toLocaleLowerCase('ka-GE');
 function renderRow(o){
  const tone=rowMatches(o,'paid')?'good':rowMatches(o,'failed')?'error':rowMatches(o,'unpaid')?'wait':'neutral';
  const payment=payLabels[o.paymentStatus]||'გადახდის სტატუსი უცნობია';
  const fulfillment=o.delivery==='pickup'&&o.fulfillmentStatus==='shipped'?'მზადაა გასატანად':fulfillLabels[o.fulfillmentStatus];
  const what=uuid(o.id)&&'#/'+('demo-order?'+new URLSearchParams({id:o.id,role:'admin'}));
  const meta=[orderNo(o.id).slice(0,16),date(o.createdAt),o.delivery==='pickup'?'გატანა':o.delivery==='courier'?'კურიერი':''].filter(Boolean).join(' · ');
  return '<li class="se-command-row"><a href="'+esc(what)+'" class="se-command-row-link"><span><strong>'+esc(orderTitle(o))+'</strong><small>'+esc(meta)+'</small></span>'+
   '<strong>'+esc(o.currency==='GEL'?money(o.totalMinor):'—')+'</strong></a><div class="se-command-statuses">'+pill(o.rehearsal?'საცდელი გადახდა დადასტურებულია':payment,tone)+
   (fulfillment?pill(fulfillment,o.fulfillmentStatus==='delivered'?'good':'neutral'):'')+
   (rowMatches(o,'late')?pill('გატანის ვადა გავიდა','wait'):'')+(rowMatches(o,'returns')?pill('დაბრუნება განსახილველია','wait'):'')+
   (rowMatches(o,'disputes')?pill('ღია დავა','error'):'')+'</div></li>';
 }
 function orders(c,params){
  const e=entry(c,'orders'),mode=modeOf(c);
  const actions='<div class="se-command-actions">'+link('order-notifications','შეკვეთის შეტყობინებები',true)+
   link('admin-orders','წინა სისტემის არქივი',true)+link('demo-admin-orders?view=local-history','ადგილობრივი შეკვეთების არქივი',true)+(mode==='off'?link('demo-admin-orders?view=trial-history','საცდელი შეკვეთების არქივი',true):'')+'</div>';
  if(mode==='off')return section('ონლაინ შეკვეთები',note('ახალი შეკვეთების მიღება დროებით შეჩერებულია.')+actions);
  if(!mode)return section('ონლაინ შეკვეთები',note('სია Stripe-ის რეჟიმის დადასტურების შემდეგ გამოჩნდება.')+actions);
  const {needle,filter}=params;
  const records=e.data?.records,matching=arr(records).filter(o=>rowMatches(o,filter)&&
   (!needle||[orderTitle(o),o.id,orderNo(o.id)].some(v=>strip(v).includes(strip(needle)))));
  const form='<form class="se-command-filter" data-admin-command-form role="search" aria-label="ონლაინ შეკვეთის ძებნა">'+
   '<label>შეკვეთის სტატუსი<select name="filter">'+Object.entries(filters).map(([v,t])=>'<option value="'+v+'"'+(v===filter?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'+
   '<label>შეკვეთის კოდი ან პროდუქტი<input type="search" name="q" value="'+esc(needle)+'" maxlength="100" placeholder="მაგ. ES-1234…"></label>'+
   '<button class="btn btn-purple se-command-button" data-kind="primary" type="submit">ძებნა</button>'+
   (needle||filter!=='all'?link(orderViewLink(),'გასუფთავება',true):'')+'</form>';
  const content=e.error&&!records?unavailable(e,'შეკვეთები'):!records?note('შეკვეთები იტვირთება…','neutral','status'):
   form+(e.error?unavailable(e,'შემდეგი გვერდი'):'')+
   (matching.length?'<ul class="se-command-list" aria-label="Stripe-ის შეკვეთები">'+matching.map(renderRow).join('')+'</ul>':
    note(records.length?'ჩატვირთულ შეკვეთებში ამ ფილტრის შედეგი არ არის.':
     e.data.next?'ამ გვერდზე ამ რეჟიმის შეკვეთები არ ჩანს. შეგიძლია შემდეგი გვერდი ჩატვირთო.':'ამ რეჟიმში ჯერ შეკვეთა არ არის.','neutral','status'))+
   '<p class="se-command-caption" role="status">ნაჩვენებია '+number(matching.length)+' · ჩატვირთულია '+number(records.length)+'</p>'+
   (e.data.next?control('more',e.busy?'იტვირთება…':'შემდეგი გვერდის ჩატვირთვა',e.busy):'');
  return section('ონლაინ შეკვეთები',content+actions,rehearsal(c)?'აქ ჩანს დადასტურებული შეკვეთები და მათი მიმდინარე ეტაპები.':'გადახდა და თანხის დაბრუნება Stripe-ის დადასტურებით იცვლება.');
 }
 const healthLabels={
  paidWithoutOrder:'დადასტურებული გადახდა შეკვეთის გარეშე',paidOrderWithoutCapture:'გადახდილად მონიშნული შეკვეთა დადასტურების გარეშე',
  captureMismatch:'გადახდისა და შეკვეთის თანხა არ ემთხვევა',stuckPayment:'გადახდის ვადაგასული ჯავშანი',
  lateDelivery:'ვადაგადაცილებული მიწოდება / გატანის შეთანხმება',providerExceptions:'პროვაიდერის გამონაკლისები ბოლო 24 სთ-ში'
 };
 const healthCounts=o=>Object.keys(healthLabels).every(key=>positive(o?.[key]));
 function reconciliation(d){
  const cases=d?.operations?.reconciliations;
  if(!healthCounts(cases?.live)||!healthCounts(cases?.sandbox))return note('პროვაიდერის ჩანაწერების შემოწმება ამ გარემოში ხელმისაწვდომი არ არის.');
  return ['live','sandbox'].map(mode=>'<section aria-label="'+(mode==='live'?'რეალური Stripe':'Stripe Sandbox')+'"><h3>'+
   (mode==='live'?'რეალური Stripe':'Stripe Sandbox · საცდელი თანხები')+'</h3><div class="se-command-metrics">'+
   Object.entries(healthLabels).map(([key,title])=>metric(title,number(cases[mode][key]))).join('')+'</div></section>').join('');
 }
 function operationalAlerts(d){
  const images=d?.operations?.brokenPhotoReferences;
  return section('ოპერაციული პრობლემები',
   (positive(images)?metric('დაზიანებული ან დაკარგული ფოტოს მითითებები',number(images),'admin-catalog-ops?view=health&filter=image'):
   note('ფოტოების დაზიანებები ვერ შემოწმდა.'))+
   reconciliation(d)+'<div class="se-command-actions">'+link('admin-catalog-ops?view=health&filter=image','ფოტოების შემოწმება',true)+
    link(orderViewLink('late'),'გატანის დაგვიანებული შეკვეთები',true)+'</div>',
   'პროცესორის ჩანაწერები ნაჩვენებია რეჟიმების მიხედვით. საცდელი EasyShop შეკვეთები აქ არ ითვლება.');
 }
 function storeLaunch(c,d){
  const launch=d?.operations?.launch;
  if(!Array.isArray(launch?.stores))return section('მაღაზიების გაშვების სია',note('ამ გარემოში მაღაზიების მზაობის სია ხელმისაწვდომი არ არის.'));
  const checks=entry(c,'launchSave');
  const label={contact:'მყიდველისთვის საკონტაქტო ინფორმაცია',returns:'მყიდველისთვის დაბრუნების პირობები'};
  const manual=(s,kind,confirmed)=>'<div class="se-command-row"><dt>'+esc(label[kind])+'</dt><dd>'+
    pill(confirmed?'დადასტურებულია':'დასადასტურებელია',confirmed?'good':'wait')+
    '<form data-admin-launch-check data-store="'+esc(s.id)+'" data-check="'+kind+'" data-confirm="'+String(!confirmed)+'">'+
    '<button type="submit" class="btn btn-white se-command-button"'+(checks.busy?' disabled':'')+'>'+
    (confirmed?'დადასტურების მოხსნა':'დადასტურება')+'</button></form></dd></div>';
  const items=launch.stores.filter(s=>uuid(s?.id)).map(s=>'<section aria-label="'+esc(s.name)+'"><h3>'+esc(s.name)+'</h3><dl class="se-command-list">'+
   manual(s,'contact',s.contactConfirmed===true)+manual(s,'returns',s.returnsConfirmed===true)+
   '<div class="se-command-row"><dt>ლარში მიწოდების ტარიფი</dt><dd>'+pill(s.deliveryConfigured?'დაყენებულია':'არ არის დაყენებული',s.deliveryConfigured?'good':'wait')+'</dd></div>'+
   '<div class="se-command-row"><dt>დადასტურებული მარაგის მქონე საჯარო პროდუქტები</dt><dd>'+
    pill(number(s.verifiedListings),s.verifiedListings>0?'good':'wait')+'</dd></div>'+
   '<div class="se-command-row"><dt>ახალი შეკვეთების მიღება მაღაზიაში</dt><dd>'+
    pill(s.acceptingOrders?'პაუზა არ არის ჩართული':'შეჩერებულია',s.acceptingOrders?'good':'wait')+'</dd></div></dl></section>').join('');
  return section('მაღაზიების გაშვების სია',
   (checks.error?note('შემოწმების შენახვა ვერ მოხერხდა. სცადე ხელახლა.','error','alert'):checks.data?note('შემოწმება შენახულია.','good','status'):'')+
   (items||note('დამტკიცებული მაღაზიები არ არის.'))+(launch.more?note('ჩანს პირველი 50 დამტკიცებული მაღაზია.'):'' )+
   '<div class="se-command-actions">'+link('admin-sellers','მაღაზიები',true)+link('business-logistics','მიწოდების ტარიფები',true)+
    link('admin-catalog-ops?view=readiness','კატალოგის გადამოწმება',true)+'</div>',
   'საკონტაქტო ინფორმაცია და დაბრუნების პირობები მონიშნე მხოლოდ გადამოწმების შემდეგ. ეს მონიშვნა პირობებს საიტზე არ აქვეყნებს.');
 }
 async function saveLaunch(c,form){
  const e=entry(c,'launchSave'),{store:storeId,check:kind,confirm}=form.dataset;
  if(e.busy||!uuid(storeId)||!['contact','returns'].includes(kind)||!['true','false'].includes(confirm))return;
  e.busy=true;e.error='';e.data=null;
  const controller=e.controller=new AbortController();repaint(c);
  try{
   const response=await fetch(target(c,'readiness'),{method:'POST',credentials:'same-origin',cache:'no-store',
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({storeId,kind,confirmed:confirm==='true'})});
   if(!response.ok||(await response.json()).ok!==true)throw Error('save_failed');
   if(current(c)&&!controller.signal.aborted){await load(c,'readiness');e.data=true;}
  }catch{if(current(c)&&!controller.signal.aborted)e.error='save_failed';}
  finally{e.busy=false;if(e.controller===controller)e.controller=null;repaint(c);}
 }
 function finance(c){
  const e=entry(c,'finance'),mode=modeOf(c);
  const body=rehearsal(c)?note('საცდელი შეკვეთები ფინანსურ ანგარიშში არ ითვლება.'):e.error?unavailable(e,'ფინანსური ანგარიში'):mode==='off'?note('Stripe ახლა გამორთულია. გამორთულ რეჟიმში გადახდების ჯამები არ ითვლება.'):
   !mode?note('ანგარიში Stripe-ის რეჟიმის დადასტურების შემდეგ გამოჩნდება.'):
   !e.data?note('Stripe-ის ფინანსური ანგარიში იტვირთება…','neutral','status'):
    '<div class="se-command-metrics">'+fundMetrics.map(([key,t])=>metric(t,key.endsWith('Minor')?money(e.data.report[key]):number(e.data.report[key]))).join('')+'</div>';
  const ready=entry(c,'readiness').data, simulations=ready?.operations?.simulationOrderCount;
  const scope=mode==='live'?'რეალური Stripe-ის ჩანაწერები':mode==='sandbox'&&!rehearsal(c)?'Stripe Sandbox · საცდელი ჩანაწერები':'რეალური გადახდის ანგარიში';
  return section(scope,body+'<p class="se-command-caption">ეს შეკვეთების ანგარიშია და არა საბანკო ნაშთი. გამოთვლილი წილი ავტომატურ ჩარიცხვას არ ნიშნავს.</p>'+
   '<div class="se-command-actions">'+link('admin-stripe-finance','სრული ფინანსური ანგარიში',true)+
   link(orderViewLink('returns'),'დაბრუნებების რიგი',true)+link(orderViewLink('disputes'),'დავების რიგი',true)+'</div>')+
   section('EasyShop-ის საცდელი შეკვეთები',positive(simulations)?metric('საცდელი შეკვეთები',number(simulations)):note('საცდელი შეკვეთების რაოდენობა ვერ დადასტურდა.'),
    'ეს შეკვეთები არ შედის რეალურ შემოსავალში, მარაგში ან რეიტინგში.')+
   section('გადახდებისა და შეკვეთების შეჯერება',reconciliation(ready),'მოწმდება სისტემაში ჩაწერილი Stripe-ის სტატუსი, მიმაგრებული შეკვეთა და თანხა. საბანკო ამონაწერს არ ადარებს.');
 }
 function readiness(c){
  const e=entry(c,'readiness'),d=e.data;
  const state=(on,yes,no)=>pill(on?yes:no,on?'good':'wait');
  const rows=d?[
   ['ხელმისაწვდომი პროდუქტები',number(d.catalog.availableListings),d.catalog.availableListings>0?'good':'wait'],
   ...(typeof d.checkout.hasOrderSchema==='boolean'?[['Stripe-ის შეკვეთების მოდული',state(d.checkout.hasOrderSchema,'დაყენებულია','ჯერ არ არის დაყენებული')]]:[]),
   ...(typeof d.checkout.hasDeliverySchema==='boolean'?[['მიწოდების მოდული',state(d.checkout.hasDeliverySchema,'დაყენებულია','ჯერ არ არის დაყენებული')]]:[]),
   ['გატანის შეთანხმების მოდული',state(d.checkout.hasPickupAgreementSchema,'დაყენებულია','ჯერ არ არის დაყენებული')],
   ['დაბრუნების მტკიცებულების მოდული',state(d.checkout.hasReturnEvidenceSchema,'დაყენებულია','ჯერ არ არის დაყენებული')],
   ['წარმოების სრული სარეზერვო ასლი',pill('არ არის დადასტურებული','wait')]
  ]:[];
  return section('გაშვების მზაობა',e.error?unavailable(e,'მზაობა'):!d?note('მონაცემები მოწმდება…','neutral','status'):
   '<dl class="se-command-list">'+rows.map(([t,v,tone])=>'<div class="se-command-row"><dt>'+esc(t)+'</dt><dd>'+(tone?pill(v,tone):v)+'</dd></div>').join('')+'</dl>'+
   (date(d.checkedAt)?'<p class="se-command-caption">შემოწმდა: '+esc(date(d.checkedAt))+' · საქართველოს დრო</p>':''),
   'მოწმდება მონაცემთა ბაზის მდგომარეობა. მოდულის დაყენება არ ნიშნავს, რომ რეალური შეკვეთის სრული გზა უკვე დადასტურებულია.')+
   (d?storeLaunch(c,d)+operationalAlerts(d):'');
 }
 function render(page,api){
  if(!adminPages.has(page)||!owned(api))return null;
  if(!active||active.actor!==api.state.localUserId||active.api!==api){
   stop();
   active={api,actor:api.state.localUserId,entries:{}};
  }
  const c=active,params=selection(page),sectionKey=params.area;
  queueMicrotask(()=>{if(current(c))ensure(c);});
  const busy=needed(c).some(k=>c.entries[k]?.busy);
  const body=sectionKey==='orders'?orders(c,params):sectionKey==='payments'?finance(c):
   sectionKey==='catalog'?section('პროდუქტები და კატალოგი',links(mainCatalog))+section('საჯარო ვიტრინა',links(storefrontCatalog)):
   sectionKey==='team'?section('გუნდი და წვდომა',links(team))+section('ოპერაციები',links(operations))+
    (page==='admin-dashboard'?'<div data-admin-search-report class="se-command-section"></div>':''):
   sectionKey==='readiness'?readiness(c):overview(c);
  return '<main class="screen has-nav se-command-center" data-command-role="admin"><div class="se-command-wrap">'+
   '<header class="se-command-hero se-illustrated-hero se-admin-hero"><div class="se-command-hero-copy"><span class="se-command-eyebrow">EasyShop · დამაარსებელი</span><h1>მართვის პანელი</h1>'+
   '<p>შეკვეთები, მაღაზიები და კატალოგი ერთ სივრცეში.</p></div>'+
   '<img class="se-command-hero-image" src="/assets/img/workspace-admin-v1.png" width="384" height="384" alt="" decoding="async">'+
   '<div class="se-command-actions">'+link('profile','პროფილი',true)+control('refresh',busy?'მოწმდება…':'განახლება',busy)+'</div></header>'+
   '<nav class="se-command-nav se-command-icon-nav" aria-label="მართვის განყოფილებები">'+Object.entries(navTitle).map(([k,t])=>
    '<a href="#/'+route(k)+'"'+(k===sectionKey?' aria-current="page"':'')+'>'+icon(navArt[k])+'<span>'+esc(t)+'</span></a>').join('')+'</nav>'+
   modeBanner(c)+body+'</div></main>';
 }
 document.addEventListener('click',event=>{
  const el=event.target.closest?.('[data-command-role="admin"] [data-admin-command]'),c=active;
  if(!el||!c||!current(c)||el.disabled)return;
  if(el.dataset.adminCommand==='more'){
   const data=entry(c,'orders').data;
   if(data?.next){void load(c,'orders',data.next);repaint(c);}
  }else if(el.dataset.adminCommand==='refresh'){
   // Resolve provider mode first; never refresh order/finance rows against a
   // switch to another mode or retain stale balances after a failed refresh.
   void load(c,'mode').then(()=>{
    if(!current(c)||entry(c,'mode').error)return;
    for(const key of needed(c))if(key!=='mode')void load(c,key);
    repaint(c);
   });
   repaint(c);
  }
 });
 document.addEventListener('submit',event=>{
  const form=event.target,c=active;
  if(!c||!current(c))return;
  if(form.matches?.('[data-command-role="admin"] [data-admin-launch-check]')){
   event.preventDefault();void saveLaunch(c,form);return;
  }
  if(!form.matches?.('[data-command-role="admin"] [data-admin-command-form]'))return;
  event.preventDefault();
  const data=new FormData(form),filter=data.get('filter'),q=String(data.get('q')||'').trim().normalize('NFC').slice(0,100);
  c.api.go?.(route('orders',{...(Object.hasOwn(filters,filter)&&filter!=='all'?{filter}:{}),...(q?{q}:{})}));
 });
 window.addEventListener('hashchange',()=>{if(!adminPages.has(location.hash.replace(/^#\/?/,'').split('?')[0]))stop();});
 window.addEventListener('eshop-account-changed',stop);
 window.ShopEasyAdminCommandCenter=Object.freeze({render});
})();
