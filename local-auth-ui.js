(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 window.ShopEasyAccountLoading=true;
 const originalProfile=api.views.profile;
 api.views.profile=()=>{
  const html=originalProfile();
  return api.state.publicFounder?html.replace('</h2>','</h2><p><strong>დამაარსებელი</strong></p>').replace('</main>',(ownerGate.enabled?'<div style="padding:0 12px 12px"><button class="ref-primary" data-act="owner-admin">'+(ownerGate.unlocked?'ადმინისტრაციის პანელი':'ადმინისტრაციის გახსნა')+'</button>'+(ownerGate.unlocked?'<button class="btn btn-white" data-act="owner-admin-lock">პანელის ჩაკეტვა</button>':'')+'</div>':'')+'</main>'):html;
 };
 const guest={cart:{...api.state.cart},wishes:[...api.state.wishes],orders:[...api.state.orders]};
 let account=null,pendingOrder=null,ownerGate={enabled:false,unlocked:false};
 const ownerPassword=()=>new Promise(resolve=>{
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<form method="dialog" style="padding:16px"><label>შეიყვანე E-Shop-ის პაროლი <input name="ownerPassword" type="password" autocomplete="current-password" maxlength="256" autofocus></label><div><button value="cancel">გაუქმება</button> <button value="confirm">გახსნა</button></div></form>';
  document.body.append(dialog);
  dialog.addEventListener('close',()=>{const input=dialog.querySelector('input');const value=dialog.returnValue==='confirm'?input.value:null;input.value='';dialog.remove();resolve(value);},{once:true});
  dialog.showModal();
 });
 const ownerCall=async(action,body)=>{const r=await fetch('/api/v1/admin/'+action,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'unavailable');return d;};
 const orderCall=async(path='',body)=>{const r=await fetch('/api/v1/account/orders'+path+(body===undefined&&account?'?userId='+encodeURIComponent(account.id):''),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify({userId:account.id,...body}),cache:'no-store',credentials:'same-origin'});const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');return d;};
 const applyOrders=d=>{api.state.orders=d.orders.map(o=>({...o,date:new Date(o.date).toLocaleDateString('ka-GE')}));api.render();};
 const commerce=async body=>{const r=await fetch('/api/v1/account/commerce'+(body===undefined&&account?'?userId='+encodeURIComponent(account.id):''),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');return d;};
 const apply=d=>{api.state.cart=d.cart;api.state.wishes=new Set(d.wishes);api.state.cartSelected={};api.render();};
 const call=async(path,body)=>{
  const r=await fetch('/api/v1/auth/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
  const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;
 };
 async function update(user){
  if(!account&&user){guest.cart={...api.state.cart};guest.wishes=[...api.state.wishes];guest.orders=[...api.state.orders];}
  account=user;pendingOrder=null;ownerGate={enabled:false,unlocked:false};api.state.publicFounder=user?.founder===true;api.state.localRole=user?.role||'customer';api.state.localUserId=user?.id||null;window.dispatchEvent(new Event('eshop-account-changed'));
  if(user){api.state.cart={};api.state.wishes=new Set();}else{api.state.cart={...guest.cart};api.state.wishes=new Set(guest.wishes);}
  api.state.orders=user?[]:[...guest.orders];api.state.activeOrder='';
  api.state.cartSelected={};
  api.state.loggedIn=!!user;
  api.state.profileName=user?.name||'სტუმარი';api.state.profileEmail=user?.email||'';
  api.render();
  try{if(user){apply(await commerce());applyOrders(await orderCall());if(user.founder){ownerGate=await ownerCall('status').catch(()=>({enabled:false,unlocked:false}));if(ownerGate.unlocked)api.state.localRole='admin';api.render();}}}finally{window.ShopEasyAccountLoading=false;api.render();}
 }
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
   }else{const {user}=await call('login',{email,password});await update(user);api.go('profile');api.toast('შესვლა წარმატებულია');}
  }catch(e){api.toast(e.message==='invalid_credentials'?'არასწორი ელფოსტა ან პაროლი':e.message==='registration_failed'?'რეგისტრაცია ვერ მოხერხდა — გადაამოწმე ელფოსტა':'მოთხოვნა ვერ შესრულდა');}
  finally{busy=false;if(button)button.disabled=false;}
 },true);
 document.addEventListener('click',async e=>{
  const action=e.target.closest('[data-act]')?.dataset.act;
  if(action==='owner-admin-lock'){
   e.preventDefault();e.stopImmediatePropagation();
   if(busy||!account?.founder)return;
   busy=true;try{await ownerCall('lock',{});ownerGate.unlocked=false;api.state.localRole='customer';window.dispatchEvent(new Event('eshop-account-changed'));api.go('profile');}catch{api.toast('ჩაკეტვა ვერ შესრულდა');}finally{busy=false;}
   return;
  }
  if(action==='owner-admin'){
   e.preventDefault();e.stopImmediatePropagation();
   if(busy||!account?.founder||!ownerGate.enabled)return;
   busy=true;
   try{
    ownerGate=await ownerCall('status');
    if(!ownerGate.unlocked){
     const password=await ownerPassword();
     if(password===null)return;
     await ownerCall('unlock',{password});
     ownerGate.unlocked=true;
    }
    api.state.localRole='admin';window.dispatchEvent(new Event('eshop-account-changed'));api.go('admin-dashboard');
   }catch{api.toast('ადმინისტრაციის გახსნა ვერ მოხერხდა');}
   finally{busy=false;}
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
  if(!['add','inc','dec','remove','wish','compare-cart','place-order','local-order-cancel'].includes(action))return;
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
   }else if(action==='compare-cart'){
    for(const id of api.state.compare){apply(await commerce({userId:account.id,action:'add',key:api.accountCartKey(id),quantity:1}));}
    api.go('cart');
   }else{
    const key=action==='add'?api.accountCartKey(arg):arg;
    apply(await commerce({userId:account.id,action,key,quantity:action==='add'?Math.max(1,Number(arg2)||1):1}));
    api.toast('ცვლილება შენახულია');
   }
  }catch(e){if(['cart_changed','price_changed','stock_limit','invalid_order','invalid_variant','product_unavailable','request_conflict','address_not_found','delivery_unavailable','coupon_unavailable','points_unavailable','gift_unavailable','invalid_coupon','invalid_number'].includes(e.message))pendingOrder=null;if(e.message==='account_changed'||e.message==='unauthorized'){await update(null);api.toast('ანგარიში შეიცვალა — თავიდან შედი');}else{api.toast(e.message==='stock_limit'?'მარაგი არ არის საკმარისი':'ცვლილება ვერ შეინახა');try{apply(await commerce());}catch{}}}
  finally{busy=false;}
 },true);
 call('me').then(({user})=>update(user)).catch(()=>{account=null;api.state.publicFounder=false;api.state.localRole='customer';api.state.localUserId=null;window.dispatchEvent(new Event('eshop-account-changed'));api.state.loggedIn=false;api.state.cart={...guest.cart};api.state.wishes=new Set(guest.wishes);api.state.orders=[...guest.orders];window.ShopEasyAccountLoading=false;api.render();});
})();
