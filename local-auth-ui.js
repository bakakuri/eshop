(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 window.ShopEasyAccountLoading=true;
 const escape=api.safe;
 const publicMode=()=>window.ShopEasyPublicStore;
 const cardOrders=()=>window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
 const originalProfile=api.views.profile;
 const profileIcon=(icon,shade='purple')=>'<img alt="" aria-hidden="true" src="/assets/icons/'+icon+'-'+shade+'.png">';
 const profileTile=(icon,title,action,options={})=>'<button class="se-profile-tile" type="button" data-act="'+action+'"'+(options.operations?' data-sops-profile':'')+'><span class="se-profile-tile-icon">'+profileIcon(icon)+'</span><span class="se-profile-tile-copy"><b>'+title+'</b>'+
  (options.compare?'<small data-se-compare-count></small>':'')+'</span><span class="se-profile-chevron" aria-hidden="true">›</span></button>';
 const profileGroup=(id,title,body,extra='')=>'<section class="se-profile-group'+(extra?' '+extra:'')+'" aria-labelledby="se-profile-'+id+'"><h2 class="se-profile-section" id="se-profile-'+id+'">'+title+'</h2>'+body+'</section>';
 api.views.profile=()=>{
  if(!publicMode())return originalProfile();
  const founder=!!account&&api.state.publicFounder===true&&api.state.localRole==='admin';
  const staff=!!account&&!founder&&['admin','catalog_manager','order_manager'].includes(api.state.localRole);
  const title=account?(account.name||'ჩემი პროფილი'):'სტუმრის ანგარიში';
  const cardOnly=cardOrders();
  const accountTiles=[
   ...(!cardOnly&&account?[profileTile('mail','ყიდვის ჩატები','route:purchase-chats')]:[]),
   profileTile('gift','ჩემი შეკვეთები',cardOnly?'route:demo-orders':'route:orders'),
   ...(account?[profileTile('info','მხარდაჭერა','route:support')]:[]),
   profileTile('heart','რჩეულები','route:favorites'),
   profileTile('bell','შეტყობინებები','route:notifications'),
   profileTile('pin','მისამართები','route:addresses'),
   ...(account?[profileTile('user','პროფილის რედაქტირება','route:edit-profile'),...(!cardOnly||founder||staff?[profileTile('grid','ბიზნესისა და შეკვეთების ინსტრუმენტები','route:business-tools')]:[]),profileTile('gift','მაღაზიის ქულები და კრედიტი','route:store-rewards')]:[]),
   '<span class="se-profile-compare" data-se-compare-entry>'+profileTile('filter','შედარება','route:comparison',{compare:true})+'</span>'
  ].join('');
  const storeTiles=[
   profileTile('package','პარტნიორი მაღაზიები','route:marketplace'),
   profileTile('plus','მაღაზიის რეგისტრაცია','route:store-application'),
   profileTile('heart','გამოწერილი მაღაზიები','route:following-stores'),
   ...(account?[profileTile('user','ჩემი მაღაზია','route:seller-dashboard'),profileTile('grid','მაღაზიის ოპერაციები','route:shop-operations',{operations:true})]:[])
  ].join('');
  return '<main class="screen has-nav ref-screen ref-profile se-profile-compact se-profile-v2">'+
   api.referenceCompactHeading('პროფილი')+
   '<section class="ref-profile-hero se-profile-identity" aria-label="ჩემი პროფილი"><div class="se-profile-portrait">'+profileIcon('user')+'</div><div class="se-profile-identity-copy"><small>ჩემი პროფილი</small><h2>'+escape(title)+'</h2><p>'+
   (account?escape(account.email||''):'შედი, რომ მართო შენი შეკვეთები და მაღაზიები.')+'</p>'+
   (founder?'<small class="se-profile-role">დამაარსებელი</small>':staff?'<small class="se-profile-role">მართვის გუნდი</small>':'')+
   '</div>'+
   (account?'':'<button type="button" class="ref-primary se-profile-signin" data-act="route:login">შესვლა / რეგისტრაცია <span aria-hidden="true">→</span></button>')+'</section>'+
   (founder||staff?profileGroup('management','მართვის სივრცე',
    '<div class="se-owner-entry"><button class="se-owner-link" type="button" data-act="'+(founder?'owner-admin':'route:admin-dashboard')+'"><span class="se-profile-tile-icon">'+profileIcon('grid')+'</span><span><b>ადმინისტრაციის პანელი</b><small>კატალოგი, მაღაზიები და მომხმარებლები</small></span><i aria-hidden="true">→</i></button></div>'+
    (founder?'<div class="se-profile-queues"></div><div class="se-profile-tiles se-profile-management-shortcuts">'+profileTile('info','პროდუქტის კითხვების მოდერაცია','route:product-question-moderation')+(window.ShopEasyGrowth?profileTile('grid','ვიტრინები და კამპანიები','route:growth-founder'):'')+'</div>':''),
    'se-profile-management'):'')+
   profileGroup('account','ჩემი ანგარიში','<div class="ref-profile-links se-profile-tiles">'+accountTiles+'</div>')+
   profileGroup('shops','მაღაზიები','<div class="se-profile-tiles">'+storeTiles+'</div>','se-profile-market')+
   (account&&cardOnly?profileGroup('order-history','ძველი შეკვეთები და მიმოწერა',
    '<details><summary>არქივის გახსნა</summary><p>აქ არის ადრე გაფორმებული შეკვეთები და მათი მიმოწერა.</p><div class="se-profile-tiles">'+
    profileTile('gift','ძველი შეკვეთები','route:orders?view=legacy')+profileTile('mail','ძველი ჩატები','route:purchase-chats')+'</div></details>'):'')+
   (window.ShopEasyReadability?.preferences()||'')+
   (account?'<div class="se-profile-session"><button class="se-profile-signout" type="button" data-act="logout"><span class="se-profile-tile-icon">'+profileIcon('arrow-right')+'</span><span>ანგარიშიდან გამოსვლა</span></button></div>':'')+
   '</main>';
 };
 const previousEdit=api.views['edit-profile'];
 api.views['edit-profile']=()=>{
  if(!publicMode())return previousEdit();
  if(!account)return api.p4Page('პროფილი','ანგარიშის პარამეტრები','ჩემი ანგარიში','<button type="button" class="btn btn-purple" data-act="route:login">შესვლა</button>').replace(/<p class="p4-disclaimer">.*?<\/p>/,'');
  return '<main class="screen p4-screen se-account-page has-nav"><div class="se-account-toolbar"><button type="button" class="btn btn-white" data-act="route:profile">პროფილი</button><span>ShopEasy</span></div><header class="se-account-intro"><div><p>ჩემი ანგარიში</p><h1>პროფილის რედაქტირება</h1></div></header><form id="se-profile-form" class="se-address-form"><label>სახელი და გვარი<input name="displayName" class="phase-input" type="text" autocomplete="name" maxlength="80" required value="'+escape(account.name||'')+'"></label><label>ელფოსტა<input class="phase-input" type="email" readonly value="'+escape(account.email||'')+'"></label><button class="btn btn-purple" type="submit">ცვლილებების შენახვა</button><p id="se-profile-status" role="status"></p></form></main>';
 };
 for(const name of ['login','register']){
  const old=api.views[name];api.views[name]=()=>{
   if(!publicMode()||!window.ShopEasyLocalBackend)return old();
   const t=document.createElement('template');t.innerHTML=old();
   t.content.querySelectorAll('.auth-options,.auth-alternative,.social,.ref-auth-social,.ref-auth-options,[data-act="forgot"],[data-act="social"],input[name="remember"],input[name="phone"]').forEach(el=>{
    if(el.matches('input')){(el.closest('label')||el).remove();}else el.remove();
   });
   const email=t.content.querySelector('input[name="email"]');if(email){email.type='email';email.autocomplete='email';email.placeholder='ელფოსტა';email.setAttribute('aria-label','ელფოსტა');}
   const pw=t.content.querySelector('input[name="password"]');if(pw){pw.autocomplete=name==='login'?'current-password':'new-password';pw.maxLength=256;if(name==='register'){pw.minLength=12;pw.placeholder='პაროლი (მინიმუმ 12 სიმბოლო)';pw.setAttribute('aria-label',pw.placeholder);}}
   const repeat=t.content.querySelector('input[name="repeat"]');if(repeat){repeat.minLength=12;repeat.maxLength=256;repeat.autocomplete='new-password';}
   return t.innerHTML;
  };
 }
 const guest={cart:{...api.state.cart},wishes:[...api.state.wishes],orders:[...api.state.orders]};
 let account=null,pendingOrder=null;
 const orderCall=async(path='',body)=>{const r=await fetch('/api/v1/account/orders'+path+(body===undefined&&account?'?userId='+encodeURIComponent(account.id):''),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify({userId:account.id,...body}),cache:'no-store',credentials:'same-origin'});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'request_failed'),{trace:/^[A-F0-9]{12}$/.test(d.trace||'')?d.trace:''});return d;};
 let receivedOrders=[],ordersRefresh=null;
 const threadId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 // Carrier links are rendered locally, never previewed or fetched by EasyShop.
 api.purchaseTrackingHref=value=>{
  if(typeof value!=='string')return '';
  const v=value.trim();
  if(v.length>1500||!/^https?:\/\/[a-z0-9]/i.test(v)||/[\s\x00-\x1f\x7f\\]/.test(v)||/^https?:\/\/[^/?#]*@/i.test(v))return '';
  try{const u=new URL(v);return /^[a-z0-9][a-z0-9.-]*$/i.test(u.hostname)&&!u.username&&!u.password&&u.href.length<=1500?u.href:'';}catch{return '';}
 };
 api.purchaseTrackingLink=value=>{
  const href=api.purchaseTrackingHref(value);
  return href?'<a class="se-tracking-link" href="'+escape(href)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">გადამზიდავის საიტზე ნახვა <span aria-hidden="true">↗</span></a>':'';
 };

 const applyOrders=(d,redraw=true)=>{
  if(Array.isArray(d.orders))api.state.orders=d.orders.map(o=>({...o,date:new Date(o.date).toLocaleDateString('ka-GE')}));
  receivedOrders=Array.isArray(d.chatOrders)?d.chatOrders.filter(o=>['shipped','delivered'].includes(o?.milestone)&&threadId.test(o?.threadId||'')):[];
  if(redraw)api.render();
 };
 const originalOrders=api.views.orders;
 if(originalOrders)api.views.orders=()=>{
  const html=originalOrders();
  if(!publicMode()||!account)return html;
  const t=document.createElement('template');t.innerHTML=html;
  const remark=t.content.querySelector('.phase-remark');
  if(cardOrders()){
   const heading=t.content.querySelector('h1');if(heading)heading.textContent='ძველი შეკვეთები';
   if(remark)remark.textContent='აქ ინახება ადრე გაფორმებული შეკვეთები და მათი მიღების ჩანაწერები.';
  }else if(remark)remark.textContent='აქ ჩანს შეკვეთები, გაგზავნის მონაცემები და დადასტურებული მიღებები.';
  if(api.state.localUserId&&remark)remark.insertAdjacentHTML('afterend',
   '<a class="btn btn-white" href="#/demo-orders">'+(cardOrders()?'მიმდინარე შეკვეთები':'სატესტო შეკვეთების ნახვა')+'</a>');
  const visible=receivedOrders.filter(o=>api.state.orderTab==='all'||o.milestone===api.state.orderTab);
  for(const card of t.content.querySelectorAll('.order-card[data-act^="order-open:"]')){
   const id=card.dataset.act.slice('order-open:'.length);
   if(api.state.orders.some(order=>order.id===id))card.insertAdjacentHTML('afterend',
    '<button type="button" class="se-pickup-button se-order-pdf-legacy" data-local-order-pdf="'+escape(id)+'">PDF შეჯამება</button>');
  }
  if(!visible.length)return t.innerHTML;
  const stack=t.content.querySelector('.orders-stack');if(!stack)return t.innerHTML;
  const rows=visible.map(o=>{
   const media=typeof o.image==='string'?/^media\/([a-f0-9]{64})\.png$/i.exec(o.image):null;
   const source=media?'/api/v1/account/purchase-chats/media?id='+encodeURIComponent(o.threadId)+'&hash='+media[1]:
    typeof o.image==='string'&&/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png$/i.test(o.image)?'/assets/img/'+o.image:'/assets/img/shopping-bags.png';
   const raw=o.deliveredAt||o.shippedAt||o.createdAt,when=raw&&Number.isFinite(Date.parse(raw))?new Date(raw).toLocaleDateString('ka-GE'):'';
   const lines=Array.isArray(o.items)&&o.items.length>1?'<ul class="se-chat-order-lines">'+o.items.map(line=>{
    const options=(Array.isArray(line.selected)?line.selected:[]).map(choice=>choice.label+': '+choice.valueId).join(' · ');
    return '<li>'+escape(line.title)+' × '+escape(line.quantity)+(options?' · '+escape(options):'')+'</li>';
   }).join('')+'</ul>':'';
   const sh=o.shipment,link=api.purchaseTrackingLink(sh?.trackingUrl);
   const shipment=sh&&(sh.carrier||sh.tracking||link)?'<div class="se-order-tracking"><strong>გზავნილის თვალყურის დევნება</strong>'+
    (sh.carrier?'<p>'+escape(sh.carrier)+'</p>':'')+(sh.tracking?'<p>გზავნილის ნომერი: <b>'+escape(sh.tracking)+'</b></p>':'')+link+'</div>':'';
   const download='<button type="button" class="se-pickup-button" data-purchase-pdf="'+escape(o.threadId)+'">PDF შეჯამება</button>';
   const orderStatus=o.milestone==='delivered'?'მიღება დადასტურებულია':'გაგზავნილია';
   return '<article><img alt="" loading="lazy" decoding="async" src="'+escape(source)+'"><div><h3>'+escape(o.title||'პროდუქტი')+'</h3>'+
    '<p>'+orderStatus+(Number.isSafeInteger(o.quantity)&&o.quantity>0?' · რაოდენობა: '+o.quantity:'')+(when?' · '+escape(when):'')+'</p>'+lines+shipment+
    '<a href="#/purchase-chat?id='+encodeURIComponent(o.threadId)+'">შეძენის მიმოწერა</a>'+download+'</div></article>';
  }).join('');
  if(!api.state.orders.some(o=>api.state.orderTab==='all'||o.status===api.state.orderTab))stack.querySelector('.phase-empty')?.remove();
  stack.insertAdjacentHTML('beforebegin','<section class="se-chat-order-records" aria-labelledby="se-chat-received"><h2 id="se-chat-received">'+(cardOrders()?'ძველი ჩატიდან გაფორმებული შეკვეთები':'ჩატიდან გაფორმებული შეკვეთები')+'</h2>'+rows+'</section>');
  return t.innerHTML;
 };
 function refreshReceivedOrders(){
  if(!publicMode()||!account||ordersRefresh)return;
  const turn=revision,req=orderCall();ordersRefresh=req;
  req.then(d=>{if(turn===revision)applyOrders(d,location.hash.split('?')[0]==='#/orders');}).catch(()=>{}).finally(()=>{if(ordersRefresh===req)ordersRefresh=null;});
 }
 window.addEventListener('hashchange',()=>{if(location.hash.split('?')[0]==='#/orders')refreshReceivedOrders();});
 window.addEventListener('eshop-purchase-milestone-changed',refreshReceivedOrders);
 const commerce=async body=>{const r=await fetch('/api/v1/account/commerce'+(body===undefined&&account?'?userId='+encodeURIComponent(account.id):''),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');return d;};
 const apply=d=>{
  api.state.cart=d.cart;api.state.wishes=new Set(d.wishes);
  api.state.cartSelected=Object.fromEntries(Object.entries(api.state.cartSelected).filter(([id])=>Object.hasOwn(d.cart,id)));
  for(const id of Object.keys(d.cart))api.rememberCartPrice?.(id);
  api.render();
 };
 const call=async(path,body)=>{
  const r=await fetch('/api/v1/auth/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
  const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;
 };
 let revision=0;
 async function update(user){
  const turn=++revision;
  const initialGuest=turn===1&&!user&&!account;
  if(!account&&user){guest.cart={...api.state.cart};guest.wishes=[...api.state.wishes];guest.orders=[...api.state.orders];}
  account=user;pendingOrder=null;receivedOrders=[];ordersRefresh=null;
  api.state.publicFounder=user?.founder===true;
  api.state.localRole=publicMode()?(user?.founder?'admin':user?.assignedRole||'customer'):(user?.role||'customer');
  api.state.localUserId=user?.id||null;
  api.state.cart=user?{}:{...guest.cart};
  api.state.wishes=user?new Set():new Set(guest.wishes);
  api.state.orders=user?[]:[...guest.orders];api.state.activeOrder='';api.state.cartSelected={};
  api.state.loggedIn=!!user;api.state.profileName=user?.name||'სტუმარი';api.state.profileEmail=user?.email||'';
  window.ShopEasyAccountLoading=false;
  window.dispatchEvent(new Event('eshop-account-changed'));
  const route=location.hash.replace(/^#\/?/,'').split('?')[0]||'home';
  // The guest result doesn't change the public feed, its footer or banners.
  if(!(initialGuest&&publicMode()&&['home','hom','categories'].includes(route)))api.render();
  if(!user)return;
  await Promise.allSettled([
   commerce().then(d=>{if(turn===revision)apply(d);}),
   orderCall().then(d=>{if(turn===revision)applyOrders(d,!publicMode()||!['home','categories'].includes(api.state.page));})
  ]);
 }
 const saveProfile=async(displayName,id)=>{
  const response=await fetch('/api/v1/account/profile',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:id,displayName})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'request_failed');return data.profile;
 };
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='se-profile-form')return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!account||!e.target.reportValidity())return;
  const form=e.target,id=account.id,turn=revision,button=form.querySelector('button[type="submit"]'),status=form.querySelector('[role=status]');
  if(button.disabled)return;button.disabled=true;
  const value=String(new FormData(form).get('displayName')||'').trim();
  try{
   const entry=await saveProfile(value,id);
   if(account?.id!==id||turn!==revision)return;
   account.name=entry.displayName;account.email=entry.email;
   api.state.profileName=entry.displayName;api.state.profileEmail=entry.email;
   if(status.isConnected)status.textContent='ცვლილებები შენახულია.';
   else if(api.state.page==='edit-profile')api.toast('ცვლილებები შენახულია');
  }catch(e){if(account?.id===id&&status.isConnected)status.textContent=['invalid_display_name','invalid_profile'].includes(e.message)?'მიუთითე სახელი და გვარი.':'შენახვა ვერ მოხერხდა. სცადე ხელახლა.';}
  finally{button.disabled=false;}
 },true);
 let busy=false;
 document.addEventListener('submit',async e=>{
  if(!['loginForm','registerForm'].includes(e.target.id))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(busy||window.ShopEasyAccountLoading||!e.target.reportValidity())return;
  const form=e.target,fd=new FormData(form),button=form.querySelector('button[type=submit]');
  busy=true;if(button)button.disabled=true;
  try{
   const email=String(fd.get('email')||''),password=String(fd.get('password')||'');
   if(form.id==='registerForm'){
    if(password!==fd.get('repeat')){api.toast('პაროლები ერთმანეთს არ ემთხვევა');return;}
    if(password.length<12){api.toast('პაროლი მინიმუმ 12 სიმბოლო უნდა იყოს');return;}
    await call('register',{email,password,name:String(fd.get('fullname')||'')});
    api.go('login');api.toast('ანგარიში შეიქმნა');
   }else{const {user}=await call('login',{email,password});await update(user);if(publicMode()&&window.ShopEasyPurchaseChat?.afterLogin)await window.ShopEasyPurchaseChat.afterLogin();else api.go('profile');api.toast('შესვლა წარმატებულია');}
  }catch(e){api.toast(e.message==='invalid_credentials'?'არასწორი ელფოსტა ან პაროლი':e.message==='registration_failed'?'რეგისტრაცია ვერ მოხერხდა — გადაამოწმე ელფოსტა':'მოთხოვნა ვერ შესრულდა');}
  finally{busy=false;if(button)button.disabled=false;}
 },true);
 document.addEventListener('click',async e=>{
  const action=e.target.closest('[data-act]')?.dataset.act;
  if(action==='owner-admin'){
   e.preventDefault();e.stopImmediatePropagation();
   if(account?.founder)api.go('admin-dashboard');
   return;
  }
  if(!['logout','forgot','social'].includes(action))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(action!=='logout'){api.toast('ლოკალურ რეჟიმში ელფოსტის აღდგენა და სოციალური ავტორიზაცია არ არის ჩართული');return;}
  if(busy||window.ShopEasyAccountLoading)return;busy=true;
  try{await call('logout',{});await update(null);api.toast('გამოსვლა წარმატებულია');}catch{api.toast('გამოსვლა ვერ შესრულდა');}finally{busy=false;}
 },true);
 document.addEventListener('click',async e=>{
  const raw=e.target.closest('[data-act]')?.dataset.act||'';
  const [action,arg,arg2]=raw.split(':');
  if(!['add','inc','dec','remove','cart-undo','clear-cart','wish','compare-cart','place-order','local-order-cancel'].includes(action))return;
  const clear=action==='clear-cart';
  if(action==='cart-undo'&&api.state.page!=='cart')return;
  if(clear&&(api.state.page!=='cart'||!e.target.closest('.se-cart-clear-dialog[open]')))return;
  if(publicMode()&&(action==='place-order'||action==='local-order-cancel')){e.preventDefault();e.stopImmediatePropagation();api.toast('საჯარო საიტზე შეკვეთის გაფორმება და გაუქმება ჯერ არ არის ჩართული');return;}
  if(window.ShopEasyAccountLoading){e.preventDefault();e.stopImmediatePropagation();api.toast('ანგარიში იტვირთება');return;}
  if(!account){if(action==='place-order'){e.preventDefault();e.stopImmediatePropagation();api.go('login');api.toast('შეკვეთისთვის შედი ანგარიშში');}return;}
  e.preventDefault();e.stopImmediatePropagation();
  if(busy)return;if(pendingOrder&&action!=='place-order'){api.toast('ჯერ გადაამოწმე წინა შეკვეთის შედეგი');return;}busy=true;
  try{
   if(action==='place-order'){
    if(!pendingOrder){
     const request={lines:api.selectedOrderLines(),shipping:api.state.shipping,...(window.ShopEasyDeliveryAddressId?{addressId:window.ShopEasyDeliveryAddressId}:{}),...(window.ShopEasyMarketingSelection?.()||{})};
     if(!request.lines.length){api.toast('მონიშნე პროდუქტი');return;}
     const q=await orderCall('/quote',request);
     if(!window.confirm('პროდუქტები: £'+(q.subtotal/100).toFixed(2)+'\nფასდაკლება: £'+(q.discount/100).toFixed(2)+(q.marketing?'\nაქცია: '+(q.marketing.campaignName||'—')+' · £'+(q.marketing.campaignPence/100).toFixed(2)+'\nქულები: '+q.marketing.points+'\nსასაჩუქრე კრედიტი: £'+(q.marketing.gift/100).toFixed(2):'')+'\nმიწოდება (საჩვენებელი): £'+(q.shipping/100).toFixed(2)+'\nჯამი: £'+(q.total/100).toFixed(2)+'\nლოკალური შეკვეთა — გადახდისა და გაგზავნის გარეშე. დავადასტუროთ?'))return;
     pendingOrder={...request,requestId:crypto.randomUUID(),expectedTotal:q.total};
    }
    const result=await orderCall('',pendingOrder);pendingOrder=null;window.dispatchEvent(new Event('eshop-order-created'));applyOrders(result);
    const o=result.orders.find(o=>o.id===result.id);api.state.activeOrder=result.id;api.state.lastTotal=o.price;api.state.orderTab='all';
    await commerce().then(apply).catch(()=>{});api.go('success');api.toast('შეკვეთა შენახულია');
   }else if(action==='local-order-cancel'){
    if(!window.confirm('გავაუქმოთ შეკვეთა და დავაბრუნოთ დაჯავშნილი მარაგი?'))return;
    applyOrders(await orderCall('/cancel',{orderId:arg}));api.toast('შეკვეთა გაუქმებულია');
   }else if(clear){
    const actor=account.id,turn=revision,button=e.target.closest('[data-act="clear-cart"]');
    const dialog=button.closest('dialog');
    [...dialog.querySelectorAll('button')].forEach(b=>b.disabled=true);
    const blockCancel=ev=>ev.preventDefault();
    dialog.addEventListener('cancel',blockCancel);
    dialog.setAttribute('aria-busy','true');button.textContent='სუფთავდება…';
    const status=dialog.querySelector('[data-cart-clear-status]');if(status)status.textContent='';
    try{
     const result=await commerce({userId:actor,action});
     if(revision===turn&&account?.id===actor){apply(result);api.finishCartClear?.();api.toast('კალათა გასუფთავდა');}
    }catch(error){
     if(revision!==turn||account?.id!==actor)return;
     if(['unauthorized','account_changed'].includes(error.message))throw error;
     if(status)status.textContent='ცვლილება ვერ შეინახა';
     try{const fresh=await commerce();if(revision===turn&&account?.id===actor){apply(fresh);if(!Object.keys(fresh.cart).length)api.finishCartClear?.();}}catch{}
    }finally{
     if(dialog.isConnected&&dialog.open){
      dialog.removeEventListener('cancel',blockCancel);dialog.removeAttribute('aria-busy');
      [...dialog.querySelectorAll('button')].forEach(b=>b.disabled=false);button.textContent='გაასუფთავე კალათა';
      button.focus();
     }
    }
   }else if(action==='remove'&&api.state.page==='cart'){
    const actor=account.id,turn=revision,selected=api.state.cartSelected[arg];
    const title=api.state.items.find(p=>p.id===String(arg).split('~variant~')[0])?.title||'ნივთი';
    const result=await commerce({userId:actor,action,key:arg,quantity:1});
    if(revision!==turn||account?.id!==actor)return;
    api.recordCartUndo?.(arg,result.removedQuantity,selected,title);
    apply(result);document.querySelector('[data-act="cart-undo"]')?.focus({preventScroll:true});
   }else if(action==='cart-undo'){
    const undo=api.cartUndoCurrent?.();if(!undo)return;
    const actor=account.id,turn=revision;
    const result=await commerce({userId:actor,action:'restore-cart-line',key:undo.id,quantity:undo.n});
    if(revision!==turn||account?.id!==actor)return;
    api.state.cartSelected[undo.id]=undo.selected;
    api.finishCartUndo?.(undo);apply(result);api.focusRestoredLine?.(undo.id);
   }else if(action==='compare-cart'){
    for(const id of api.state.compare){apply(await commerce({userId:account.id,action:'add',key:api.accountCartKey(id),quantity:1}));}
    api.go('cart');
   }else{
    const key=action==='add'?api.accountCartKey(arg):arg;
    apply(await commerce({userId:account.id,action,key,quantity:action==='add'?Math.max(1,Number(arg2)||1):1}));
    api.toast('ცვლილება შენახულია');
   }
  }catch(e){if(['cart_changed','price_changed','stock_limit','invalid_order','invalid_variant','product_unavailable','request_conflict','address_not_found','delivery_unavailable','coupon_unavailable','points_unavailable','gift_unavailable','invalid_coupon','invalid_number'].includes(e.message))pendingOrder=null;if(e.message==='account_changed'||e.message==='unauthorized'){await update(null);api.toast('ანგარიში შეიცვალა — თავიდან შედი');}else{
    const actor=account?.id,turn=revision;
    try{const result=await commerce();if(turn===revision&&account?.id===actor)apply(result);}catch{}
    if(turn===revision&&account?.id===actor)api.toast((action==='cart-undo'&&['stock_limit','invalid_variant','product_not_found','cart_line_exists'].includes(e.message)?
      (e.message==='cart_line_exists'?'ეს ნივთი უკვე კალათაშია':'ნივთი ვერ დაბრუნდა: ვარიანტი ან მარაგი შეიცვალა'):
      e.message==='stock_limit'?'მარაგი არ არის საკმარისი':'ცვლილება ვერ შეინახა')+(e.trace?' · კოდი: '+e.trace:''));
   }}
  finally{busy=false;}
 },true);
 call('me').then(({user})=>update(user)).catch(()=>update(null));
})();
