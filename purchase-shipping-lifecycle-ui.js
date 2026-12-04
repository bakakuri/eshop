(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api)return;
 const s=api.safe, url='/api/v1/account/purchase-shipping-lifecycle';
 const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
 const date=x=>new Intl.DateTimeFormat('ka-GE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(x));
 const labels={planned:'დაგეგმილია',dispatched:'გაიგზავნა',in_transit:'გზაშია',delivered:'ჩაბარებულია',pending:'განხილვაშია',accepted:'დადასტურებულია',rejected:'უარყოფილია'};
 const next={planned:'dispatched',dispatched:'in_transit',in_transit:'delivered'};
 const errors={purchase_shipping_forbidden:'ამ მოქმედებას შეკვეთის მიმდინარე ეტაპზე ვერ შეასრულებ.',
  purchase_shipping_stale:'განაახლე მონაცემები: სავარაუდოდ, მოთხოვნა შეიცვალა ან იგივე გზავნილი უკვე არსებობს.',
  purchase_parcel_limit:'ერთ შეკვეთაზე მაქსიმუმ 20 ამანათის დამატება შეიძლება.',
  purchase_code_invalid:'კოდი არასწორია.',purchase_code_unavailable:'კოდი აღარ მოქმედებს ან ცდების ლიმიტი ამოიწურა.',
  purchase_code_already_active:'უკვე გაქვს მოქმედი კოდი. ახლისთვის დაელოდე ვადის ამოწურვას.'};
 let ctx=null;
 const csvCell=value=>{
  let v=String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
  if(/^[=+@-]/.test(v))v="'"+v;
  return '"'+v.replace(/"/g,'""')+'"';
 };
 function manifestRows(c){
  const d=c?.data;
  if(!validId(c?.id)||!d?.canManageParcels||!Array.isArray(d.parcels))return [];
  return d.parcels.slice(0,20).filter(p=>validId(p?.id)&&typeof p.carrier==='string'&&p.carrier&&typeof p.tracking==='string'&&p.tracking)
   .map(p=>[c.id,p.id,p.label,p.carrier,p.tracking,labels[p.state]||'—',d.acceptedAddress||'']);
 }
 function downloadManifest(c){
  if(ctx!==c||c.actor!==api.state.localUserId||c.busy)return false;
  const rows=manifestRows(c);if(!rows.length)return false;
  const headers=['შეკვეთის ID','ამანათის ID','აღწერა','გადამზიდავი','გზავნილის ნომერი','სტატუსი','შეთანხმებული მისამართი'];
  const content='\ufeff'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
  const href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
  link.href=href;link.download='easyshop-courier-'+c.id+'.csv';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),2000);
  return true;
 }
 const button=(label,action,id,state)=>'<button type="button" class="se-pickup-button" data-ship-action="'+s(action)+'"'+(id?' data-id="'+s(id)+'"':'')+(state?' data-state="'+s(state)+'"':'')+'>'+s(label)+'</button>';
 const input=(key,label,max,attrs='')=>'<label>'+s(label)+'<input type="text" name="'+key+'" maxlength="'+max+'" required '+attrs+'></label>';
 const form=(action,body,label)=>'<form data-ship-form="'+action+'">'+body+'<button class="se-pickup-button" type="submit">'+s(label)+'</button></form>';
 function paint(c,force=false){
  if(ctx!==c||!c.section.isConnected||!force&&c.section.contains(document.activeElement))return;
  const d=c.data;
  if(!d)return;
  const address=d.addressChange;
  const panel='<h2>შეთავაზება და მიწოდება</h2>'+
   (d.sellerDueAt?'<p>'+ (Date.parse(d.sellerDueAt)<=Date.now()?'გამყიდველის პასუხის სასურველი ვადა გავიდა: ':'გამყიდველის პასუხის სასურველი ვადა: ')+s(date(d.sellerDueAt))+'. მოთხოვნა არ გაუქმებულა.</p>':'')+
   (d.canRemindSeller?button('გამყიდველის შეხსენება','remind_seller'):'')+
   (d.sellerDueAt&&d.sellerRemindedAt?'<p role="status">შეხსენება გაიგზავნა გამყიდველთან · '+s(date(d.sellerRemindedAt))+'</p>':'')+
   (d.replyDueAt&&!d.confirmedAt?'<p>პასუხის სასურველი ვადა: '+s(date(d.replyDueAt))+'. ვადა შეკვეთას არ აუქმებს.</p>':'')+
   (d.offerExpiresAt&&!d.confirmedAt?'<p>შეთავაზება '+(Date.parse(d.offerExpiresAt)<=Date.now()?'ვადაგასულია · ':'მოქმედებს · ')+s(date(d.offerExpiresAt))+'</p>':'')+
   (d.canRemind?button('მყიდველის შეხსენება','remind'):'')+
   (d.remindedAt?'<p role="status">შეხსენება გაიგზავნა · '+s(date(d.remindedAt))+'</p>':'')+
   (d.acceptedAddress?'<p>მიწოდების შეთანხმებული მისამართი: '+s(d.acceptedAddress)+'</p>':'')+
   (address?'<p>მისამართის ცვლილება · '+s(labels[address.state]||'')+': '+s(address.address)+'</p>':'')+
   (d.canRequestAddress?form('request_address',input('address','ახალი მისამართი მხოლოდ ამ შეკვეთისთვის',300),'მისამართის შეცვლის მოთხოვნა'):'')+
   (d.canDecideAddress&&address?button('მისამართის დადასტურება','accept_address',address.id)+button('უარყოფა','reject_address',address.id):'')+
   (d.parcels?.length?'<h3>ამანათები</h3><ul>'+d.parcels.map(x=>'<li>'+s(x.label)+' · '+s(x.carrier)+' · '+s(x.tracking)+' · '+s(labels[x.state]||'')+
     (d.canManageParcels&&next[x.state]?button('ეტაპი: '+labels[next[x.state]],'advance_parcel',x.id,next[x.state]):'')+'</li>').join('')+'</ul>':'')+
   (manifestRows(c).length?'<div class="se-courier-export">'+button('ამანათების CSV ჩამოტვირთვა','download_manifest')+
    '<small>ფაილში წერია ამანათის მონაცემები და შეთანხმებული მისამართი. კურიერს არაფერი ეგზავნება ავტომატურად.</small></div>':'')+
   (d.canManageParcels?form('add_parcel',input('label','ამანათის აღწერა',120)+input('carrier','გადამზიდავი',80)+input('tracking','გზავნილის ნომერი',100),'ამანათის დამატება'):'')+
   (d.handoverAt?'<p>ადგილზე გატანა დადასტურებულია · '+s(date(d.handoverAt))+'</p>':'')+
   (d.canIssueCode?button('გატანის ერთჯერადი კოდის მიღება','issue_code'):'')+
   (c.code&&Date.parse(c.code.expiresAt)>Date.now()&&!d.handoverAt?'<p role="status">მიეცი ეს კოდი მხოლოდ გამყიდველს ნივთის გადაცემისას: <strong>'+s(c.code.code)+'</strong> · '+s(date(c.code.expiresAt))+'-მდე.</p>':'')+
   (d.canVerifyCode?form('verify_code',input('code','მყიდველის ერთჯერადი კოდი',10,'pattern="[0-9A-Fa-f]{10}" autocomplete="off" autocapitalize="characters"'),'გაცემის დადასტურება'):'')+
   '<p role="status" data-shipping-feedback>'+s(c.error||'')+'</p>'+button('განახლება','refresh');
  if(c.markup!==panel){c.section.innerHTML=panel;c.markup=panel;}
 }
 async function fetchPanel(c,body){
  if(c.busy)return;
  c.busy=true;
  const buttons=c.section.querySelectorAll('button');
  if(body)buttons.forEach(b=>b.disabled=true);
  try{
   const r=await fetch(url+'?'+new URLSearchParams({thread:c.id,userId:c.actor}),{cache:'no-store',credentials:'same-origin',signal:c.abort.signal,
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   if(ctx!==c)return;
   if(r.status===404){c.section.hidden=true;return;}
   const d=await r.json();
   if(!r.ok)throw Error(d.error);
   c.error='';
   if(d.code){c.code=d;c.refresh=true;}
   else{c.data=d;c.section.hidden=false;if(d.handoverAt)c.code=null;}
  }catch(e){if(e.name!=='AbortError'&&ctx===c){c.error=errors[e.message]||'მონაცემების მიღება ვერ მოხერხდა.';c.data??={};c.section.hidden=false;}}
  finally{
   c.busy=false;buttons.forEach(b=>b.disabled=false);paint(c,Boolean(body));
   if(c.refresh&&ctx===c){c.refresh=false;void fetchPanel(c);}
  }
 }
 function mount(){
  const host=document.querySelector('[data-chat-id]'),id=new URLSearchParams(location.hash.split('?')[1]||'').get('id'),who=api.state.localUserId;
  if(!host||host.dataset.chatId!==id||!validId(id)||!validId(who)){
   if(ctx){ctx.abort.abort();ctx.section.remove();ctx=null;}return;
  }
  const place=section=>{const logistics=document.querySelector('[data-order-logistics]');if(logistics)logistics.prepend(section);else host.before(section);};
  if(ctx?.id!==id||ctx?.actor!==who){if(ctx){ctx.abort.abort();ctx.section.remove();}
   const section=document.createElement('section');section.className='se-pickup-panel';section.dataset.shippingLifecycle='';section.hidden=true;
   ctx={id,actor:who,section,abort:new AbortController()};place(section);void fetchPanel(ctx);
  }else if(!ctx.section.isConnected){place(ctx.section);paint(ctx);}
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-ship-action]');if(!ctx||!b||!ctx.section.contains(b))return;
  e.preventDefault();const {shipAction:action,id,state}=b.dataset;
  if(action==='download_manifest'){downloadManifest(ctx);return;}
  void fetchPanel(ctx,action==='refresh'?null:{action,...(id?{id}:{}),...(state?{state}:{})});
 });
 document.addEventListener('submit',e=>{
  if(!ctx||!e.target.matches?.('[data-ship-form]')||!ctx.section.contains(e.target))return;
  e.preventDefault();void fetchPanel(ctx,{action:e.target.dataset.shipForm,...Object.fromEntries(new FormData(e.target))});
 });
 const root=document.querySelector('#app');if(root)new MutationObserver(mount).observe(root,{childList:true,subtree:true});
 window.addEventListener('hashchange',mount);
 window.addEventListener('eshop-account-changed',()=>{if(ctx){ctx.abort.abort();ctx.section.remove();ctx=null;}mount();});
 window.addEventListener('eshop-purchase-milestone-changed',()=>{if(ctx)void fetchPanel(ctx);});
 window.setInterval(()=>{if(ctx&&document.visibilityState==='visible'&&!ctx.section.contains(document.activeElement))void fetchPanel(ctx);},25000);
 mount();
})();
