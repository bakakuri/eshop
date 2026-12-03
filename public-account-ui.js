(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe;
 const button=(title,act,primary=false)=>'<button type="button" class="btn '+(primary?'btn-purple':'btn-white')+'" data-act="'+s(act)+'">'+s(title)+'</button>';
 const icons={addresses:'pin',notifications:'bell',tracking:'truck',help:'mail',seller:'package'};
 const title={addresses:'მისამართები',notifications:'შეტყობინებები',tracking:'ამანათები',help:'მხარდაჭერა',seller:'გამყიდველის სივრცე','delivery-pickup':'მიწოდება','admin-logistics':'ლოგისტიკა'};
 Object.assign(title,{'account-security':'უსაფრთხოება',checkout:'შეკვეთის გაფორმება',reviews:'შეფასებები','payment-methods':'გადახდის მეთოდები','payment-history':'გადახდის ისტორია','local-invoices':'ინვოისები','return-request':'დაბრუნება','return-status':'დაბრუნების სტატუსი',loyalty:'ლოიალობა','gift-cards':'სასაჩუქრე ბარათები',promotions:'აქციები',profile:'პროფილი',b2b:'კორპორაციული ანგარიში'});
 title['store-application']='მაღაზიის რეგისტრაცია';icons['store-application']='package';
 const kind={message:'ახალი შეტყობინება',ticket:'მხარდაჭერის მოთხოვნა',order:'შეკვეთის განახლება',shipment:'ამანათის განახლება'};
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
  return '<main class="screen p4-screen has-nav se-account-page'+(admin?' p4-admin-screen':'')+'"><div class="se-account-toolbar">'+button(admin?'მართვის პანელი':'პროფილი',admin?'route:admin-dashboard':'route:profile')+'<span>ShopEasy</span></div><header class="se-account-intro">'+art(k)+'<div><p>'+(admin?'მართვის სივრცე':'ჩემი ანგარიში')+'</p><h1>'+s(label)+'</h1></div></header>'+body+'</main>';
 }
 const derived=()=>api.state.page==='notification-settings'?'notifications':api.state.page;
 const blocked=(p,k,msg,actionLabel,act,admin=false)=>shell(title[p]||title[k],k,empty(k,'ჯერ არ არის ჩართული',msg,button(actionLabel,act,true)),admin);
 async function load(k,body=null){
  const actor=api.state.localUserId,version=epoch;
  if(!actor||pending[k])return;
  pending[k]=true;
  if(k==='store-application')lastStoreCheck=Date.now();
  try{
   const url=k==='store-application'&&!body?'/api/v1/seller/status?userId='+encodeURIComponent(actor)+'&fresh='+Date.now().toString(36):'/api/v1/account/'+k+(body?'':'?userId='+encodeURIComponent(actor));
   const r=await fetch(url,{cache:'no-store',credentials:'same-origin',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify({...body,userId:actor}):undefined});
   const data=await r.json();if(!r.ok)throw Error(data.error);
   if(k==='store-application'&&!Object.hasOwn(data,'store'))throw Error('store_status');
   if(version!==epoch)return;
   records[k]=data;delete failures[k];if(body&&k==='addresses')edit=null;if(body&&k==='store-application')storeDraft={};
   if(body)api.toast(k==='store-application'?'განაცხადი მიღებულია.':'ცვლილება შენახულია');
  }catch(e){if(version===epoch)failures[k]=errors[e.message]||'მონაცემების ჩატვირთვა ვერ მოხერხდა. სცადე ხელახლა.';}
  finally{if(version===epoch){delete pending[k];if(derived()===k)api.render();if(k==='store-application')scheduleStoreStatus();}}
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
  const notes={pending:'დამაარსებელი განიხილავს. გადაწყვეტილება აქვე განახლდება; მაღაზია მხოლოდ დამტკიცების შემდეგ გამოჩნდება საჯაროდ.',approved:'მაღაზია პარტნიორი მაღაზიების სიაშია. გამყიდველის სივრცეში ნახავ პროდუქტებს და ყიდვის ჩატებს.',rejected:'განაცხადს დამაარსებელი არ დაეთანხმა.',suspended:'შეჩერებული მაღაზია საჯარო სიაში არ ჩანს.'};
  const card=store?empty(k,statusText[store.status]||'განაცხადის სტატუსი',store.name+' · '+(notes[store.status]||'სტატუსის გადამოწმება შეგიძლია განახლების ღილაკით.'),store.status==='approved'?button('ჩემი მაღაზია','route:seller-dashboard',true):button('სტატუსის განახლება','se-account-refresh')):'';
  const form=!store?'<form id="se-store-form" class="se-address-form"><h2>განაცხადი</h2><p>სახელი და აღწერა მხოლოდ დამტკიცების შემდეგ გამოჩნდება საჯაროდ. აღწერაში პირადი მონაცემები არ მიუთითო.</p><label>მაღაზიის სახელი<input class="phase-input" name="name" required minlength="2" maxlength="100" value="'+s(storeDraft.name||'')+'"></label><label>მოკლე აღწერა<textarea class="phase-input" name="description" maxlength="500" rows="4">'+s(storeDraft.description||'')+'</textarea></label><button class="btn btn-purple" type="submit">განაცხადის გაგზავნა</button></form>':'';
  return shell(title[k],k,warning+card+form);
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
  const adminInbox=k==='notifications'&&api.state.publicFounder===true&&api.state.localRole==='admin';
  const founderInbox=k==='notifications'?(adminInbox?'<section class="se-founder-notices" aria-labelledby="se-founder-notices-title"><h2 id="se-founder-notices-title">დამაარსებლის შეტყობინებები</h2>'+(api.founderTaxonomyNotice?.()||'')+(api.founderStoreInbox?.()||'')+'</section><h2 class="se-personal-notices-heading">ანგარიშის შეტყობინებები</h2>':'')+'<div class="se-account-actions">'+button('ყიდვის ჩატები','route:purchase-chats')+button('მხარდაჭერა','route:support')+'</div>':'';
  if(!result)return shell(title[k],k,founderInbox+(warning?warning+button('ხელახლა ცდა','se-account-refresh',true):'<p role="status">იტვირთება…</p>'));
  const controls='<div class="se-account-actions">'+(k==='addresses'?button('ახალი მისამართი','se-account-new',true):button(archive?'აქტიურები':'არქივი','se-account-toggle',true)+(!archive&&result.notices.some(n=>!n.archived_at&&!n.read_at)?button('ყველას წაკითხვა','se-account-notice:read-all'):''))+button('განახლება','se-account-refresh')+'</div>';
  if(k==='addresses'){
   const form=edit?'<form id="se-address-form" class="se-address-form"><h2>'+(edit.id?'მისამართის რედაქტირება':'ახალი მისამართი')+'</h2>'+Object.entries(name).map(([field,label],i)=>'<label>'+s(label)+'<input class="phase-input" name="'+field+'" required maxlength="'+[100,200,100,20,2][i]+'" value="'+s(edit[field]||'')+'"></label>').join('')+'<button type="submit" class="btn btn-purple">შენახვა</button>'+button('გაუქმება','se-account-cancel')+'</form>':'';
   const list=result.addresses.map(a=>'<article class="se-account-row">'+art(k)+'<div><h2>'+s(a.recipient)+'</h2><p>'+s([a.street,a.postal_code,a.city,a.country].join(' · '))+'</p><div>'+button('რედაქტირება','se-account-edit:'+a.id)+button('არქივში გადატანა','se-account-archive:'+a.id)+'</div></div></article>').join('');
   return shell(title[k],k,controls+warning+form+(list||(!edit?empty(k,'მისამართი ჯერ არ გაქვს','დაამატე მისამართი და შემდეგ აქედანვე შეძლებ მის რედაქტირებას.'):'')));
  }
  const notices=result.notices.filter(n=>!!n.archived_at===archive);
  return shell(title[k],k,founderInbox+controls+warning+(notices.map(n=>'<article class="se-account-row">'+art(k)+'<div><h2>'+s(kind[n.kind]||'განახლება')+'</h2><p>'+s(new Date(n.created_at).toLocaleString('ka-GE'))+(!n.read_at?' · წაუკითხავი':'')+'</p><div>'+(!archive&&!n.read_at?button('წაკითხულად მონიშვნა','se-account-notice:read:'+n.id):'')+button(archive?'აღდგენა':'არქივში გადატანა','se-account-notice:'+(archive?'restore':'archive')+':'+n.id)+'</div></div></article>').join('')||empty(k,archive?'არქივი ცარიელია':adminInbox?'ანგარიშის პირადი შეტყობინებები არ არის':'შეტყობინებები ჯერ არ არის',archive?'დაარქივებული შეტყობინებები აქ გამოჩნდება.':'ანგარიშის ახალი განახლებები აქ გამოჩნდება.')));
 }
 for(const p of ['addresses','notifications','notification-settings'])api.views[p]=()=>render(p==='addresses'?'addresses':'notifications');
 for(const [p,[k,msg,label,act]] of Object.entries(paused))api.views[p]=()=>blocked(p,k,msg,label,act);
 for(const p of Object.keys(api.views).filter(p=>p.startsWith('b2b-')))api.views[p]=()=>blocked(p,'b2b','კორპორაციული ანგარიშები ჯერ არ არის ჩართული.','პროფილი','route:profile');
 const adminPause=['logistics','warehouses','delivery-rates','couriers','return-inspection','b2b','analytics','marketing','coupons','loyalty','gift-cards','finance','refunds','tax','payouts'];
 for(const key of adminPause){const p='admin-'+key;const old=api.views[p];if(old)api.views[p]=()=>api.state.localRole==='admin'&&api.state.publicFounder?blocked(p,key==='helpdesk'?'help':'tracking','ეს მოდული საჯარო საიტზე ჯერ არ არის ჩართული.','პანელზე დაბრუნება','route:admin-dashboard',true):'<main class="screen"><div class="se-panel-empty"><h1>წვდომა შეზღუდულია</h1>'+button('პროფილი','route:profile')+'</div></main>';}
 for(const p of Object.keys(api.views).filter(p=>p.startsWith('seller-')&&!['seller-dashboard','seller-store','seller-products','seller-messages'].includes(p)))api.views[p]=()=>blocked(p,'seller','გამყიდველის მართვის სივრცე ჯერ არ არის ჩართული.','მაღაზიების ნახვა','route:marketplace');
 window.addEventListener('eshop-account-changed',()=>{epoch++;records={};pending={};failures={};edit=null;archive=false;storeDraft={};lastStoreCheck=-Infinity;clearTimeout(storeTimer);});
 window.addEventListener('hashchange',()=>{edit=null;archive=false;refreshStoreStatus();scheduleStoreStatus();});
 window.addEventListener('focus',refreshStoreStatus);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(storeTimer);else refreshStoreStatus();});
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';
  if(!act.startsWith('se-account-'))return;
  e.preventDefault();e.stopImmediatePropagation();
  const k=derived(),[a,b,c]=act.split(':');
  if(!api.state.localUserId||pending[k])return;
  if(a==='se-account-refresh'){if(k==='notifications')api.refreshFounderTaxonomy?.();load(k);return;}
  if(a==='se-account-new')edit={};
  if(a==='se-account-edit')edit=records.addresses?.addresses.find(x=>x.id===b)||null;
  if(a==='se-account-cancel')edit=null;
  if(a==='se-account-toggle')archive=!archive;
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
