(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe;
 const cardOrders=()=>window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
 const button=(title,act,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-act="'+s(act)+'">'+s(title)+'</button>';
 const icons={addresses:'pin',notifications:'bell',tracking:'truck',help:'mail',seller:'package'};
 const title={addresses:'მისამართები',notifications:'შეტყობინებები',tracking:'ამანათები',help:'მხარდაჭერა',seller:'გამყიდველის სივრცე','delivery-pickup':'მიწოდება','admin-logistics':'ლოგისტიკა'};
 Object.assign(title,{'account-security':'უსაფრთხოება',checkout:'შეკვეთის გაფორმება',reviews:'შეფასებები','payment-methods':'გადახდის მეთოდები','payment-history':'გადახდის ისტორია','local-invoices':'ინვოისები','return-request':'დაბრუნება','return-status':'დაბრუნების სტატუსი',loyalty:'ლოიალობა','gift-cards':'სასაჩუქრე ბარათები',promotions:'აქციები',profile:'პროფილი',b2b:'კორპორაციული ანგარიში'});
 title['store-application']='მაღაზიის რეგისტრაცია';icons['store-application']='package';
 const kind={message:'ახალი შეტყობინება',ticket:'მხარდაჭერის მოთხოვნა',order:'შეკვეთის განახლება',shipment:'ამანათის განახლება'};
 const purchaseKind={purchase_new:'ახალი შეკვეთა',purchase_paid:'გადახდა დადასტურებულია',purchase_shipped:'შეკვეთა გაიგზავნა',purchase_delivered:'შეკვეთა ჩაბარებულია',purchase_buyer_message:'მყიდველის ახალი შეტყობინება'};
 const name={recipient:'მიმღები',street:'ქუჩა და ნომერი',city:'ქალაქი',postal_code:'საფოსტო ინდექსი',country:'ქვეყნის კოდი (მაგ. GE ან DE)'};
 const errors={invalid_address:'შეამოწმე ველები და მიუთითე ქვეყნის ორნიშნა კოდი.',address_limit:'მაქსიმუმ 30 მისამართის შენახვა შეგიძლია.',address_not_found:'მისამართი აღარ არის შენს სიაში.',unauthorized:'საჭიროა ხელახლა შესვლა.'};
 Object.assign(errors,{invalid_store_application:'შეამოწმე მაღაზიის სახელი და აღწერა.',store_application_exists:'შენს ანგარიშზე განაცხადი უკვე არსებობს.',try_again_later:'დაელოდე რამდენიმე წუთს და სცადე ხელახლა.'});
 const paused={
  checkout:['tracking','ამ ვერსიაში შეკვეთის გაფორმება და გადახდა ჯერ არ არის ჩართული.','კალათაში დაბრუნება','route:cart'],
  reviews:['notifications','დადასტურებული მომხმარებლის შეფასებების სისტემა ჯერ არ არის ჩართული.','კატალოგი','route:categories'],
  'account-security':['profile','მართე ანგარიში პროფილიდან. დამატებითი უსაფრთხოების პარამეტრები ჯერ არ არის ჩართული.','პროფილი','route:profile'],
  'payment-methods':['tracking','გადახდა ჯერ არ არის ჩართული.','პროფილი','route:profile'],
  'payment-history':['tracking','საჯარო გადახდები ჯერ არ არის ჩართული.','ჩემი შეკვეთები','route:orders'],
  'local-invoices':['tracking','ინვოისები ჯერ არ არის ხელმისაწვდომი.','ჩემი შეკვეთები','route:orders'],
  'return-request':['tracking','დაბრუნების მოთხოვნები ჯერ არ არის ჩართული.','ჩემი შეკვეთები','route:orders'],
  'return-status':['tracking','დაბრუნების თვალის დევნება ჯერ არ არის ჩართული.','ჩემი შეკვეთები','route:orders'],
  loyalty:['profile','ლოიალობის პროგრამა ჯერ არ არის ჩართული.','პროფილი','route:profile'],
  'gift-cards':['profile','სასაჩუქრე ბარათები ჯერ არ არის ხელმისაწვდომი.','პროფილი','route:profile'],
  promotions:['profile','აქციების პროგრამა ჯერ არ არის ჩართული.','კატალოგი','route:categories'],
  tracking:['tracking','ამანათების თვალის დევნება ჯერ არ არის ჩართული.','შეკვეთები','route:orders'],
  'delivery-pickup':['tracking','საჯარო საიტზე მიწოდების ტარიფები ჯერ არ მოქმედებს.','ჩემი მისამართები','route:addresses'],
  support:['help','ონლაინ მხარდაჭერის ჩატი ჯერ არ არის ჩართული.','შეტყობინებები','route:notifications'],
  'help-center':['help','ონლაინ მხარდაჭერის ჩატი ჯერ არ არის ჩართული.','შეტყობინებები','route:notifications'],
  'communication-chat':['help','მიმოწერა ჯერ არ არის ჩართული.','შეტყობინებები','route:notifications'],
  'seller-finances':['seller','რეალური გადახდები და გასატანი ბალანსი არ არის ჩართული.','ჩემი მაღაზია','route:seller-dashboard']
 };
 let epoch=0,records={},pending={},failures={},edit=null,archive=false,storeDraft={};
 let storeTimer,lastStoreCheck=-Infinity;
 let unreadCount=0,noticeTimer,countRequest=null,noticeSequence=0,lastNoticeCheck=-Infinity;
 function paintNoticeCount(){
  document.querySelectorAll('button[data-act="route:notifications"][aria-label]').forEach(el=>{
   if(el.closest('.se-account-page'))return;
   const tag=el.querySelector('[data-se-notice-count]');
   if(!unreadCount){if(tag)tag.remove();el.setAttribute('aria-label','შეტყობინებები');return;}
   const value=unreadCount>=100?'99+':String(unreadCount);
   if(tag){if(tag.textContent!==value)tag.textContent=value;}
   else{
    const badge=document.createElement('span');badge.className='se-global-notice-badge';badge.dataset.seNoticeCount='';badge.setAttribute('aria-hidden','true');badge.textContent=value;el.append(badge);
   }
   el.setAttribute('aria-label','შეტყობინებები, წაუკითხავი: '+value);
  });
 }
 let badgeQueued=false;
 new MutationObserver(records=>{
  if(badgeQueued||!records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&!n.matches('[data-se-notice-count]'))))return;
  badgeQueued=true;queueMicrotask(()=>{badgeQueued=false;paintNoticeCount();});
 }).observe(document.body,{subtree:true,childList:true});
 function scheduleNotices(){
  clearTimeout(noticeTimer);
  if(!document.hidden&&api.state.localUserId)noticeTimer=setTimeout(refreshNotices,45_000);
 }
 async function refreshNotices(force=false){
  if(document.hidden||!api.state.localUserId)return;
  if(!force&&Date.now()-lastNoticeCheck<10_000){scheduleNotices();return;}
  if(derived()==='notifications'){await load('notifications');return;}
  if(countRequest)return;
  const version=epoch,actor=api.state.localUserId,request={},sequence=++noticeSequence;countRequest=request;
  lastNoticeCheck=Date.now();
  try{
   const r=await fetch('/api/v1/account/notifications?count=1&userId='+encodeURIComponent(actor),{cache:'no-store',credentials:'same-origin'});
   if(r.ok){const data=await r.json();if(version===epoch&&sequence===noticeSequence&&Number.isInteger(data.unreadCount)){unreadCount=data.unreadCount;paintNoticeCount();}}
  }catch{}finally{if(countRequest===request){countRequest=null;scheduleNotices();}}
 }
 const noticeArt=(icon)=>'<img src="/assets/icons/'+icon+'-purple.png" alt="" width="24" height="24">';
 function renderNotice(n){
  const tracking=n.thread_id&&/^[a-f0-9-]{36}$/i.test(n.thread_id)&&purchaseKind[n.purchase_state];
  const open=tracking?'<a class="btn btn-white se-notice-open" data-se-notice-open="'+s(n.id)+'" href="#/purchase-chat?id='+s(n.thread_id)+'">'+(cardOrders()?'ძველი ჩატის გახსნა':'ჩატის გახსნა')+'</a>':'';
  const fresh=!n.read_at&&!archive;
  const icon=n.kind==='shipment'?'truck':tracking||n.kind==='order'?'package':n.kind==='message'||n.kind==='ticket'?'mail':'bell';
  const timestamp=new Date(n.created_at);
  const date=Number.isFinite(timestamp.getTime())?'<time datetime="'+timestamp.toISOString()+'">'+s(timestamp.toLocaleString('ka-GE'))+'</time>':'';
  return '<article class="se-account-row se-notices-v2-row'+(fresh?' is-fresh':'')+'"><div class="se-notices-v2-type">'+noticeArt(icon)+'</div><div class="se-notices-v2-copy"><h3>'+
   (tracking&&cardOrders()?'ძველი შეკვეთა · ':'')+s(purchaseKind[n.purchase_state]||kind[n.kind]||'განახლება')+'</h3><div class="se-notices-v2-meta">'+date+(fresh?'<span class="se-notices-v2-new">ახალი</span>':'')+'</div><div class="se-notices-v2-row-actions">'+
   open+(fresh?button('წაკითხულად მონიშვნა','se-account-notice:read:'+n.id):'')+button(archive?'აღდგენა':'არქივში გადატანა','se-account-notice:'+(archive?'restore':'archive')+':'+n.id)+'</div></div></article>';
 }
 function noticeQuick(icon,label,act){
  return '<button class="se-notices-v2-quick-button" type="button" data-act="'+act+'">'+noticeArt(icon)+'<span>'+label+'</span><span class="se-notices-v2-arrow" aria-hidden="true">→</span></button>';
 }
 function noticePage(result,warning){
  const founder=api.state.publicFounder===true&&api.state.localRole==='admin';
  const owner=founder?'<section class="se-founder-notices se-notices-v2-owner" aria-labelledby="se-founder-notices-title"><h2 id="se-founder-notices-title">დამაარსებლის შეტყობინებები</h2><p>მაღაზიებისა და კატალოგის განაცხადები</p>'+
   '<div class="se-notices-v2-owner-grid">'+(api.founderTaxonomyNotice?.()||'')+(api.founderStoreInbox?.()||'')+'</div></section>':'';
  const orderAlerts='<a class="se-notices-v2-quick-button" href="#/order-notifications" data-demo-notice-link>'+noticeArt('bell')+'<span>შეკვეთების შეტყობინებები</span><span class="se-notices-v2-arrow" aria-hidden="true">→</span></a>';
  const support=noticeQuick('info','მხარდაჭერა','route:support');
  const quick='<div class="se-account-actions se-notices-v2-quick">'+(cardOrders()?orderAlerts+support:noticeQuick('mail','ყიდვის ჩატები','route:purchase-chats')+support+orderAlerts)+'</div>'+
   (cardOrders()?'<details class="se-notices-v2-list"><summary>ძველი მიმოწერა</summary><p>აქ ინახება ადრე გახსნილი ჩატები. ახალი შეკვეთა ჩატიდან არ იწყება.</p>'+noticeQuick('mail','ძველი ჩატების ნახვა','route:purchase-chats')+'</details>':'');
  if(!result)return owner+quick+(warning?warning+button('ხელახლა ცდა','se-account-refresh',true):'<p role="status">შეტყობინებები იტვირთება…</p>');
  const notices=result.notices.filter(n=>!!n.archived_at===archive);
  const hasUnread=result.notices.some(n=>!n.archived_at&&!n.read_at);
  const tab=(label,selected)=>'<button type="button" class="se-notices-v2-tab" aria-pressed="'+selected+'" data-act="'+(selected?'se-account-current':'se-account-toggle')+'">'+label+'</button>';
  const list='<section class="se-notices-v2-list" aria-labelledby="se-notices-v2-inbox"><div class="se-notices-v2-list-head"><div><h2 id="se-notices-v2-inbox">ანგარიშის შეტყობინებები</h2>'+
   '<p>'+(!archive&&Number.isInteger(result.unreadCount)&&result.unreadCount>0?result.unreadCount+' წაუკითხავი':'შეკვეთები და ანგარიშის განახლებები')+'</p></div>'+
   '<button type="button" class="se-notices-v2-refresh" aria-label="შეტყობინებების განახლება" title="განახლება" data-act="se-account-refresh">'+noticeArt('refresh')+'</button></div>'+
   '<div class="se-notices-v2-list-controls"><div role="group" aria-label="შეტყობინებების ხედი">'+tab('აქტიური',!archive)+tab('არქივი',archive)+'</div>'+
   (!archive&&hasUnread?button('ყველას წაკითხვა','se-account-notice:read-all'):'')+'</div>'+warning+
   (notices.map(renderNotice).join('')||empty('notifications',archive?'არქივი ცარიელია':'შეტყობინებები ჯერ არ არის',archive?'დაარქივებული შეტყობინებები აქ გამოჩნდება.':'ანგარიშის ახალი განახლებები აქ გამოჩნდება.'))+'</section>';
  return owner+quick+list+'<section class="se-notices-v2-extras" aria-labelledby="se-notices-v2-extra"><h2 id="se-notices-v2-extra">სხვა შეტყობინებები</h2><div class="se-notices-v2-extra-grid"><div data-se-notice-search></div><div data-se-notice-signals></div><div data-se-notice-engagement></div></div></section>';
 }
 function scheduleStoreStatus(){
  clearTimeout(storeTimer);
  if(!document.hidden&&derived()==='store-application'&&records['store-application']?.store?.status==='pending')storeTimer=setTimeout(refreshStoreStatus,45_000);
 }
 function refreshStoreStatus(){
  if(document.hidden||derived()!=='store-application'||records['store-application']?.store?.status!=='pending')return;
  if(Date.now()-lastStoreCheck<10_000){scheduleStoreStatus();return;}
  void load('store-application');
 }
 const art=g=>'<img alt="" src="/assets/icons/'+(icons[g]||'shield')+'-purple.png">';
 const empty=(k,heading,detail,action='')=>'<section class="se-panel-empty">'+art(k)+'<h2>'+s(heading)+'</h2><p>'+s(detail)+'</p>'+action+'</section>';
 function shell(label,k,body,admin=false){
  if(k==='notifications'&&label===title.notifications)return '<main class="screen p4-screen has-nav se-account-page se-notices-v2"><div class="se-account-toolbar"><button class="se-notices-v2-back" type="button" data-act="route:profile">'+noticeArt('arrow-left')+'<span>პროფილი</span></button></div>'+
   '<header class="se-account-intro se-notices-v2-hero"><div><p>ჩემი ანგარიში</p><h1>'+s(label)+'</h1><p class="se-notices-v2-subtitle">განახლებები ერთ სივრცეში</p></div><div class="se-notices-v2-hero-icon">'+noticeArt('bell')+'</div></header>'+body+'</main>';
  return '<main class="screen p4-screen has-nav se-account-page'+(admin?' p4-admin-screen':'')+'"><div class="se-account-toolbar">'+button(admin?'მართვის პანელი':'პროფილი',admin?'route:admin-dashboard':'route:profile')+'<span>ShopEasy</span></div><header class="se-account-intro">'+art(k)+'<div><p>'+(admin?'მართვის სივრცე':'ჩემი ანგარიში')+'</p><h1>'+s(label)+'</h1></div></header>'+body+'</main>';
 }
 const derived=()=>api.state.page==='notification-settings'?'notifications':api.state.page;
 const blocked=(p,k,msg,actionLabel,act,admin=false)=>shell(title[p]||title[k],k,empty(k,'ჯერ არ არის ჩართული',msg,button(actionLabel,act,true)),admin);
 async function load(k,body=null){
  const actor=api.state.localUserId,version=epoch;
  if(!actor||pending[k])return;
  pending[k]=true;
  const prior=k==='notifications'?JSON.stringify(records[k]):'';
  const priorFailure=failures[k];
  if(k==='notifications'){++noticeSequence;lastNoticeCheck=Date.now();}
  if(k==='store-application')lastStoreCheck=Date.now();
  try{
   const url=k==='store-application'&&!body?'/api/v1/seller/status?userId='+encodeURIComponent(actor)+'&fresh='+Date.now().toString(36):'/api/v1/account/'+k+(body?'':'?userId='+encodeURIComponent(actor));
   const r=await fetch(url,{cache:'no-store',credentials:'same-origin',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify({...body,userId:actor}):undefined});
   const data=await r.json();if(!r.ok)throw Error(data.error);
   if(k==='store-application'&&!Object.hasOwn(data,'store'))throw Error('store_status');
   if(version!==epoch)return;
   records[k]=data;if(k==='notifications'&&Number.isInteger(data.unreadCount)){unreadCount=data.unreadCount;paintNoticeCount();}delete failures[k];if(body&&k==='addresses')edit=null;if(body&&k==='store-application')storeDraft={};
   if(body&&!body.silent)api.toast(k==='store-application'?'განაცხადი მიღებულია.':'ცვლილება შენახულია');
  }catch(e){if(version===epoch)failures[k]=errors[e.message]||'მონაცემების ჩატვირთვა ვერ მოხერხდა. სცადე ხელახლა.';}
  finally{if(version===epoch){delete pending[k];if(derived()===k&&(k!=='notifications'||body||prior!==JSON.stringify(records[k])||priorFailure!==failures[k]))api.render();if(k==='notifications')scheduleNotices();if(k==='store-application')scheduleStoreStatus();}}
 }
 function storeApplication(){
  const k='store-application';
  if(window.ShopEasyAccountLoading)return shell(title[k],k,'<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return shell(title[k],k,empty(k,'შედი ანგარიშში','მაღაზიის რეგისტრაციისთვის საჭიროა ანგარიშში შესვლა.',button('შესვლა','route:login',true)));
  if(!records[k]&&!failures[k]&&!pending[k])queueMicrotask(()=>load(k));
  const result=records[k],warning=failures[k]?'<p class="se-panel-warning" role="alert">'+s(failures[k])+'</p>':'';
  if(!result)return shell(title[k],k,warning?warning+button('ხელახლა ცდა','se-account-refresh',true):'<p role="status">იტვირთება…</p>');
  const store=result.store;
  const statusText={pending:'განაცხადი განხილვაშია',approved:'მაღაზია დამტკიცებულია',rejected:'განაცხადი არ დამტკიცდა',suspended:'მაღაზია შეჩერებულია'};
  const notes={pending:'დამაარსებელი განიხილავს. გადაწყვეტილება აქვე განახლდება; მაღაზია მხოლოდ დამტკიცების შემდეგ გამოჩნდება საჯაროდ.',approved:cardOrders()?'მაღაზია პარტნიორი მაღაზიების სიაშია. გამყიდველის სივრცეში მართავ პროდუქტებს და შეკვეთებს.':'მაღაზია პარტნიორი მაღაზიების სიაშია. გამყიდველის სივრცეში ნახავ პროდუქტებს და ყიდვის ჩატებს.',rejected:'განაცხადს დამაარსებელი არ დაეთანხმა.',suspended:'შეჩერებული მაღაზია საჯარო სიაში არ ჩანს.'};
  const card=store?empty(k,statusText[store.status]||'განაცხადის სტატუსი',store.name+' · '+(notes[store.status]||'სტატუსის გადამოწმება შეგიძლია განახლების ღილაკით.'),store.status==='approved'?button('ჩემი მაღაზია','route:seller-dashboard',true):button('სტატუსის განახლება','se-account-refresh')):'';
  const reason=store?.status==='rejected'&&store.rejectionReason?'<article class="se-account-row"><div><h2>უარის მიზეზი</h2><p>'+s(store.rejectionReason)+'</p></div></article>':'';
  const form=!store?'<form id="se-store-form" class="se-address-form"><h2>განაცხადი</h2><p>სახელი და აღწერა მხოლოდ დამტკიცების შემდეგ გამოჩნდება საჯაროდ. აღწერაში პირადი მონაცემები არ მიუთითო.</p><label>მაღაზიის სახელი<input class="phase-input" name="name" required minlength="2" maxlength="100" value="'+s(storeDraft.name||'')+'"></label><label>მოკლე აღწერა<textarea class="phase-input" name="description" maxlength="500" rows="4">'+s(storeDraft.description||'')+'</textarea></label><button class="btn btn-purple" type="submit">განაცხადის გაგზავნა</button></form>':'';
  return shell(title[k],k,warning+card+reason+form);
 }
 api.views['store-application']=storeApplication;
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='se-store-form')return;
  e.preventDefault();e.stopImmediatePropagation();
  if(pending['store-application']||!e.target.reportValidity())return;
  const d=new FormData(e.target),name=String(d.get('name')||'').trim();
  if([...name].length<2){api.toast('ჩაწერე მაღაზიის სახელი');return;}
  const submit=e.target.querySelector('button[type="submit"]');submit.disabled=true;
  storeDraft={name,description:String(d.get('description')||'').trim()};
  try{await load('store-application',storeDraft);}finally{submit.disabled=false;}
 },true);
 function render(k){
  if(window.ShopEasyAccountLoading)return shell(title[k],k,'<p role="status">ანგარიში მოწმდება…</p>');
  if(!api.state.localUserId)return shell(title[k],k,empty(k,'შედი ანგარიშში','ეს ინფორმაცია მხოლოდ შენს ანგარიშში ჩანს.',button('შესვლა','route:login',true)));
  if(!records[k]&&!failures[k]&&!pending[k])queueMicrotask(()=>load(k));
  const result=records[k],warning=failures[k]?'<p class="se-panel-warning" role="status">'+s(failures[k])+'</p>':'';
  if(k==='notifications')return shell(title[k],k,noticePage(result,warning));
  if(!result)return shell(title[k],k,warning?warning+button('ხელახლა ცდა','se-account-refresh',true):'<p role="status">იტვირთება…</p>');
  const controls='<div class="se-account-actions">'+button('ახალი მისამართი','se-account-new',true)+button('განახლება','se-account-refresh')+'</div>';
   const form=edit?'<form id="se-address-form" class="se-address-form"><h2>'+(edit.id?'მისამართის რედაქტირება':'ახალი მისამართი')+'</h2>'+Object.entries(name).map(([field,label],i)=>'<label>'+s(label)+'<input class="phase-input" name="'+field+'" required maxlength="'+[100,200,100,20,2][i]+'" value="'+s(edit[field]||'')+'"></label>').join('')+'<button type="submit" class="btn btn-purple">შენახვა</button>'+button('გაუქმება','se-account-cancel')+'</form>':'';
   const list=result.addresses.map(a=>'<article class="se-account-row">'+art(k)+'<div><h2>'+s(a.recipient)+'</h2><p>'+s([a.street,a.postal_code,a.city,a.country].join(' · '))+'</p><div>'+button('რედაქტირება','se-account-edit:'+a.id)+button('არქივში გადატანა','se-account-archive:'+a.id)+'</div></div></article>').join('');
   return shell(title[k],k,controls+warning+form+(list||(!edit?empty(k,'მისამართი ჯერ არ გაქვს','დაამატე მისამართი და შემდეგ აქედანვე შეძლებ მის რედაქტირებას.'):'')));

 }
 for(const p of ['addresses','notifications','notification-settings'])api.views[p]=()=>render(p==='addresses'?'addresses':'notifications');
 for(const [p,[k,msg,label,act]] of Object.entries(paused))api.views[p]=()=>{
  if(cardOrders()&&p==='payment-methods')return shell(title[p],k,empty(k,'ბარათის მონაცემები აქ არ ინახება',window.ShopEasyStripeSandbox===true?'Stripe-ის სატესტო გვერდზე მხოლოდ სატესტო ბარათი გამოიყენე.':'საბარათე გადახდის ჩართვის შემდეგ ბარათს მხოლოდ Stripe Checkout-ზე მიუთითებ.',button('ჩემი შეკვეთები','route:demo-orders',true)));
  return blocked(p,k,msg,label,cardOrders()&&act==='route:orders'?'route:demo-orders':act);
 };
 for(const p of Object.keys(api.views).filter(p=>p.startsWith('b2b-')))api.views[p]=()=>blocked(p,'b2b','კორპორაციული ანგარიშები ჯერ არ არის ჩართული.','პროფილი','route:profile');
 const adminPause=['logistics','warehouses','delivery-rates','couriers','return-inspection','b2b','analytics','marketing','coupons','loyalty','gift-cards','finance','refunds','tax','payouts'];
 for(const key of adminPause){const p='admin-'+key;const old=api.views[p];if(old)api.views[p]=()=>api.state.localRole==='admin'&&api.state.publicFounder?blocked(p,key==='helpdesk'?'help':'tracking','ეს მოდული საჯარო საიტზე ჯერ არ არის ჩართული.','პანელზე დაბრუნება','route:admin-dashboard',true):'<main class="screen"><div class="se-panel-empty"><h1>წვდომა შეზღუდულია</h1>'+button('პროფილი','route:profile')+'</div></main>';}
 for(const p of Object.keys(api.views).filter(p=>p.startsWith('seller-')&&!['seller-dashboard','seller-store','seller-products','seller-messages'].includes(p)))api.views[p]=()=>blocked(p,'seller','გამყიდველის მართვის სივრცე ჯერ არ არის ჩართული.','მაღაზიების ნახვა','route:marketplace');
 window.addEventListener('eshop-account-changed',()=>{epoch++;records={};pending={};failures={};edit=null;archive=false;storeDraft={};lastStoreCheck=-Infinity;clearTimeout(storeTimer);clearTimeout(noticeTimer);countRequest=null;unreadCount=0;lastNoticeCheck=-Infinity;paintNoticeCount();queueMicrotask(()=>void refreshNotices(true));});
 window.addEventListener('hashchange',()=>{edit=null;archive=false;refreshStoreStatus();scheduleStoreStatus();if(derived()==='notifications')void refreshNotices(true);});
 window.addEventListener('focus',()=>{refreshStoreStatus();void refreshNotices();});
 queueMicrotask(()=>void refreshNotices());
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(storeTimer);clearTimeout(noticeTimer);}else{refreshStoreStatus();void refreshNotices();}});
 document.addEventListener('click',e=>{
  const noticeLink=e.target.closest('[data-se-notice-open]');
  if(noticeLink){if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)void load('notifications',{action:'read',id:noticeLink.dataset.seNoticeOpen,silent:true});return;}
  const act=e.target.closest('[data-act]')?.dataset.act||'';
  if(!act.startsWith('se-account-'))return;
  e.preventDefault();e.stopImmediatePropagation();
  const k=derived(),[a,b,c]=act.split(':');
  if(!api.state.localUserId||pending[k])return;
  if(a==='se-account-refresh'){if(k==='notifications')api.refreshFounderTaxonomy?.();load(k);return;}
  if(a==='se-account-new')edit={};
  if(a==='se-account-edit')edit=records.addresses?.addresses.find(x=>x.id===b)||null;
  if(a==='se-account-cancel')edit=null;
  if(a==='se-account-current')return;
  if(a==='se-account-toggle'){archive=!archive;api.render();document.querySelector('.se-notices-v2-tab[aria-pressed="true"]')?.focus({preventScroll:true});return;}
  if(a==='se-account-archive'){if(confirm('გადავიტანოთ მისამართი არქივში?'))load(k,{action:'archive',id:b});return;}
  if(a==='se-account-notice'){load(k,{action:b,id:c});return;}
  api.render();if(edit)document.querySelector('#se-address-form input')?.focus();
 },true);
 document.addEventListener('submit',e=>{
  if(e.target.id!=='se-address-form')return;
  e.preventDefault();e.stopImmediatePropagation();
  const fields=Object.fromEntries(new FormData(e.target));edit={...edit,...fields};
  load('addresses',{...fields,action:'save',id:edit?.id});
 },true);
})();
