(() => {
 'use strict';
 const api=window.ShopEasyStudio;if(!api||window.ShopEasyPublicStore)return;
 const s=api.safe,labels={processing:'მზადდება',prepared:'გამზადებულია',shipped:'გაგზავნილია',delivered:'მიწოდებულია',cancelled:'გაუქმებული',courier:'კურიერი',post:'პაკეტის მიღება',express:'სწრაფი მიწოდება',resellable:'გასაყიდად ვარგისი',damaged:'დაზიანებული'};
 const pages={addresses:'account',tracking:'account','delivery-pickup':'account','admin-logistics':'admin','admin-warehouses':'admin','admin-delivery-rates':'admin','admin-couriers':'admin','admin-return-inspection':'admin','seller-shipments':'seller'};
 let cache={},busy=false,error='',edit=null,scopeKey='';
 const btn=(t,a)=>'<button type="button" class="btn btn-white" data-act="'+s(a)+'">'+s(t)+'</button>';
 const row=(t,d,b='')=>'<div class="p4-setting-row"><div style="min-width:0;overflow-wrap:anywhere"><b>'+s(t)+'</b><small>'+s(d)+'</small></div><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end">'+b+'</div></div>';
 const section=(t,b)=>'<div class="p4-section"><h2>'+s(t)+'</h2></div><div class="p4-white-list">'+(b||'<p>ჩანაწერები არ არის.</p>')+'</div>';
 const field=(n,t,v='',type='text',extra='')=>'<label class="phase-label">'+s(t)+'<input class="phase-input" name="'+n+'" type="'+type+'" value="'+s(v)+'" '+extra+'></label>';
 const select=(n,t,opts,v)=>'<label class="phase-label">'+s(t)+'<select class="phase-input" name="'+n+'">'+opts.map(([k,l])=>'<option value="'+s(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+s(l)+'</option>').join('')+'</select></label>';
 const active=v=>select('active','სტატუსი',[['true','აქტიური'],['false','გამორთული']],String(v??true));
 const form=(action,body)=>'<form id="localLogisticsForm" data-operation="'+action+'" class="p4-white-list" style="padding:12px;display:grid;gap:8px">'+body+'<button class="btn btn-purple btn-full" type="submit">შენახვა</button>'+btn('გაუქმება','local-logistics-close')+'</form>';
 const addr=a=>a?[a.recipient,a.street,a.postal_code,a.city,a.country].join(' · '):'მისამართი არ არის მითითებული (სატესტო)';
 const cash=p=>api.pound(Number(p)/100);
 function shell(t,b,scope){const menu=scope==='admin'?[['admin-dashboard','ადმინისტრაცია'],['admin-logistics','ამანათები'],['admin-warehouses','საწყობები'],['admin-couriers','კურიერები'],['admin-delivery-rates','ზონები და ტარიფები'],['admin-return-inspection','დაბრუნება']]:scope==='seller'?[['seller-dashboard','გამყიდველის პანელი'],['seller-shipments','ჩემი ამანათები']]:[['orders','შეკვეთები'],['addresses','მისამართები'],['tracking','Tracking'],['delivery-pickup','ტარიფები']];return api.p4Page(t,'ლოკალური ლოგისტიკა','LOGISTICS / LOCAL','<p>მხოლოდ სატესტო აღრიცხვა — რეალურ კურიერთან კავშირი არ არის.</p><div style="display:flex;flex-wrap:wrap;gap:6px">'+menu.map(([p,n])=>btn(n,'route:'+p)).join('')+btn('განახლება','local-logistics-refresh')+'</div>'+b,{admin:scope==='admin'});}
 async function load(scope,body){
  if(busy||!api.state.localUserId)return;busy=true;const uid=api.state.localUserId;
  try{
   const r=await fetch('/api/v1/'+scope+'/logistics'+(body?'':'?userId='+encodeURIComponent(uid)),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:body?JSON.stringify({...body,userId:uid}):undefined});
   const d=await r.json();if(!r.ok)throw Error(d.error||'request_failed');if(uid!==api.state.localUserId)return;
   cache[scope]=d;error='';if(scope==='account'&&window.ShopEasyDeliveryAddressId&&!d.addresses.some(a=>a.id===window.ShopEasyDeliveryAddressId))window.ShopEasyDeliveryAddressId=null;
   if(body){edit=null;api.toast('ცვლილება შენახულია PostgreSQL-ში');}
  }catch(e){if(uid===api.state.localUserId){error=e.message;api.toast('ოპერაცია ვერ შესრულდა: '+e.message);}}
  finally{busy=false;api.render();}
 }
 function ready(scope){if(!api.state.localUserId)return shell('ანგარიში','<p>შედი ანგარიშში.</p>'+btn('შესვლა','route:login'),scope);if(scope==='admin'&&!['admin','order_manager'].includes(api.state.localRole))return '<main class="screen"><p>წვდომა შეზღუდულია</p></main>';if(!cache[scope]){if(!busy&&!error)queueMicrotask(()=>load(scope));return shell('იტვირთება','<p>'+s(error||'მონაცემების ჩატვირთვა…')+'</p>',scope);}return null;}
 function addressForm(a={}){return form('address_save',field('id','ID',a.id||'','text','readonly')+field('recipient','მიმღები',a.recipient||'','text','required maxlength="100"')+field('street','ქუჩა და ნომერი',a.street||'','text','required maxlength="200"')+field('city','ქალაქი',a.city||'','text','required')+field('postal_code','საფოსტო ინდექსი',a.postal_code||'','text','required')+field('country','ქვეყნის ორნიშნა კოდი (DE, GE)',a.country||'','text','required maxlength="2"'));}
 function shipments(d,scope){return section('ამანათები',d.shipments.map(x=>row(x.tracking,labels[x.status]+' · '+x.order_id,scope!=='account'?(({processing:['prepared'],prepared:['shipped'],shipped:['delivered']}[x.status]||[]).map(t=>btn(labels[t],'local-logistics-status:'+x.id+':'+t)).join('')+(scope==='admin'&&['processing','prepared'].includes(x.status)?btn('განაწილება','local-logistics-edit:shipment:'+x.id):'')):'')+'<div style="padding:10px 12px;border-bottom:1px solid #ddd">'+(scope==='seller'?'': '<small>'+s(addr(x.address_snapshot))+'</small>')+'<p>'+s(x.warehouse||'საწყობი არ არის მითითებული')+' · '+s(x.courier||'კურიერი არ არის მითითებული')+'</p>'+x.lines.map(l=>'<p>'+s(l.title)+' × '+l.quantity+'</p>').join('')+x.events.map(e=>'<small style="display:block">'+s(labels[e.status]||e.status)+' · '+s(new Date(e.created_at).toLocaleString('ka-GE'))+' '+s(e.note||'')+'</small>').join('')+'</div>').join(''));}
 function view(page){const scope=pages[page],wait=ready(scope);if(wait)return wait;const d=cache[scope];
  if(page==='addresses')return shell('მისამართები',btn('ახალი მისამართი','local-logistics-edit:address')+(edit?.type==='address'?addressForm(edit.record):'')+section('ჩემი მისამართები',d.addresses.map(a=>row(a.recipient,addr(a),btn('არჩევა','local-logistics-select:'+a.id)+btn('რედაქტირება','local-logistics-edit:address:'+a.id)+btn('არქივი','local-logistics-archive:'+a.id))).join(''))+btn('შეკვეთის გაფორმება','route:checkout'),scope);
  if(page==='delivery-pickup')return shell('მიწოდების ტარიფები',section('აქტიური ტარიფები',d.rates.filter(r=>r.active&&r.zone_active).map(r=>row(r.country==='*'?'ნაგულისხმევი სატესტო ზონა':r.country,labels[r.method]+' · '+cash(r.pence))).join('')),scope);
  if(page==='tracking'||page==='seller-shipments')return shell('ამანათების ისტორია',shipments(d,scope),scope);
  if(page==='admin-logistics'){const x=edit?.type==='shipment'?edit.record:null;return shell('ამანათების მართვა',(x?form('shipment_assign',field('id','ამანათი',x.id,'text','readonly')+select('warehouseId','საწყობი',[['','არ არის'],...d.warehouses.filter(w=>w.active).map(w=>[w.id,w.name])],x.warehouse_id)+select('courierId','კურიერი',[['','არ არის'],...d.couriers.filter(w=>w.active).map(w=>[w.id,w.name])],x.courier_id)):'')+shipments(d,scope),scope);}
  if(api.state.localRole!=='admin')return shell('წვდომა შეზღუდულია','<p>საჭიროა ადმინისტრატორის უფლება.</p>',scope);
  if(page==='admin-warehouses'||page==='admin-couriers'){
   const type=page==='admin-warehouses'?'warehouse':'courier',list=type==='warehouse'?d.warehouses:d.couriers,x=edit?.type===type?edit.record:null;
   return shell(type==='warehouse'?'საწყობები':'კურიერები',btn('დამატება','local-logistics-edit:'+type)+(x?form(type+'_save',field('id','ID',x.id||'','text','readonly')+field('name','სახელი',x.name||'','text','required')+(type==='warehouse'?field('address','მისამართი',x.address||'','text','required'):'')+active(x.active)):'')+section('ჩანაწერები',list.map(a=>row(a.name,(a.address||'')+' · '+(a.active?'აქტიური':'გამორთული'),btn('რედაქტირება','local-logistics-edit:'+type+':'+a.id))).join('')),scope);
  }
  if(page==='admin-delivery-rates'){
   const x=edit?.type==='zone'?edit.record:null;
   return shell('ზონები და ტარიფები',btn('ახალი ზონა','local-logistics-edit:zone')+(x?form('zone_save',field('id','ID',x.id||'','text','readonly')+field('name','სახელი',x.name||'','text','required')+field('country','ქვეყნის კოდი ან *',x.country||'','text','required')+active(x.active)):'')+section('ზონები',d.zones.map(z=>row(z.name,z.country+' · '+(z.active?'აქტიური':'გამორთული'),btn('რედაქტირება','local-logistics-edit:zone:'+z.id))).join(''))+form('rate_save',select('zoneId','ზონა',d.zones.map(z=>[z.id,z.name]),'')+select('method','მეთოდი',Object.entries(labels).filter(([k])=>['courier','post','express'].includes(k)),'courier')+field('pence','ტარიფი (პენსებში: 100 = £1)',0,'number','min="0" step="1" required')+active(true))+section('ტარიფები',d.rates.map(r=>row(d.zones.find(z=>z.id===r.zone_id)?.name||r.zone_id,labels[r.method]+' · '+cash(r.pence)+' · '+(r.active?'აქტიური':'გამორთული'))).join('')),scope);
  }
  if(page==='admin-return-inspection')return shell('დაბრუნებული ნივთების შემოწმება',section('დამტკიცებული Refund-ის პროდუქტები',d.returns.map((r,i)=>row(r.title,r.order_id+' · '+r.quantity+' ცალი · '+(r.condition?labels[r.condition]+' / მარაგში '+r.accepted_quantity:'შესამოწმებელია'),r.condition?'':btn('შემოწმება','local-logistics-inspect:'+i))).join('')),scope);
  return shell('ლოგისტიკა','',scope);
 }
 for(const p of Object.keys(pages)){const old=api.views[p];api.views[p]=()=>window.ShopEasyLocalBackend?view(p):old?old():'';}
 const oldCheckout=api.views.checkout;api.views.checkout=()=>{
  const html=oldCheckout();if(window.ShopEasyPublicStore||!window.ShopEasyLocalBackend||!api.state.loggedIn)return html;
  const d=cache.account;if(!d&&!busy&&!error)queueMicrotask(()=>load('account'));
  const opts=[['','სატესტო შეკვეთა მისამართის გარეშე'],...(d?.addresses||[]).map(a=>[a.id,addr(a)])];
  const marked=html.replace(/<section class="ref-checkout-address">[\s\S]*?<\/section>/,'<section class="ref-checkout-address">'+select('deliveryAddressId','მიწოდების მისამართი',opts,window.ShopEasyDeliveryAddressId||'')+btn('მისამართების მართვა','route:addresses')+'<p>საბოლოო ტარიფი სერვერზე გამოითვლება დადასტურებისას.</p></section>');
  const template=document.createElement('template');template.innerHTML=marked;
  const country=d?.addresses.find(a=>a.id===window.ShopEasyDeliveryAddressId)?.country||'*';
  const zone=d?.rates.some(r=>r.country===country)?country:'*';
  for(const button of template.content.querySelectorAll('.ref-delivery')){
   const method=button.dataset.act.split(':')[1],rate=d?.rates.find(r=>r.country===zone&&r.method===method&&r.active&&r.zone_active);
   button.querySelector('small').textContent='ლოკალური სატესტო მიწოდება';
   button.querySelector('strong').textContent=d?(rate?cash(rate.pence):'მიუწვდომელია'):'—';
   if(d&&!rate)button.disabled=true;
  }
  const total=template.content.querySelector('.ref-checkout-total strong');if(total)total.textContent='დადასტურებისას';
  return template.innerHTML;
 };
 for(const p of ['order-details','success']){const old=api.views[p];api.views[p]=()=>{const html=old();return window.ShopEasyLocalBackend&&api.state.loggedIn?html.replace('</main>','<div style="padding:12px">'+btn('Tracking / ამანათები','route:tracking')+'</div></main>'):html;};}
 document.addEventListener('change',e=>{if(e.target.name==='deliveryAddressId'){window.ShopEasyDeliveryAddressId=e.target.value||null;api.render();}});
 document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act||'';if(!window.ShopEasyLocalBackend||!act.startsWith('local-logistics-'))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;const [a,b,c]=act.split(':'),scope=pages[api.state.page]||'account',d=cache[scope];if(a==='local-logistics-refresh'){error='';load(scope);return;}if(!d)return;
  if(a==='local-logistics-close'){edit=null;api.render();}
  if(a==='local-logistics-select'){window.ShopEasyDeliveryAddressId=b;api.go('checkout');api.render();}
  if(a==='local-logistics-archive'&&confirm('მისამართი გადავიტანოთ არქივში?'))load(scope,{action:'address_archive',data:{id:b}});
  if(a==='local-logistics-status'&&confirm('დავადასტუროთ ამანათის სატესტო სტატუსი?'))load(scope,{action:'shipment_status',data:{id:b,status:c}});
  if(a==='local-logistics-edit'){const list={address:d.addresses,warehouse:d.warehouses,courier:d.couriers,zone:d.zones,shipment:d.shipments}[b];edit={type:b,record:list?.find(x=>x.id===c)||{}};api.render();}
  if(a==='local-logistics-inspect'){const r=d.returns[Number(b)];if(!r||r.condition)return;const v=prompt('რამდენი ცალი ვარგისია გასაყიდად? 0 = დაზიანებული',String(r.quantity));if(v===null||!v.trim())return;const quantity=Number(v);if(!Number.isInteger(quantity)||quantity<0||quantity>r.quantity)return; if(confirm('დავადასტუროთ ფიზიკური შემოწმების შედეგი?'))load(scope,{action:'inspect_return',data:{orderId:r.order_id,lineKey:r.line_key,quantity,condition:quantity?'resellable':'damaged'}});}
 },true);
 document.addEventListener('submit',e=>{if(!window.ShopEasyLocalBackend||e.target.getAttribute('id')!=='localLogisticsForm')return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;const d=Object.fromEntries(new FormData(e.target));if('active'in d)d.active=d.active==='true';if('pence'in d)d.pence=Number(d.pence);if('country'in d)d.country=d.country.trim().toUpperCase();load(pages[api.state.page],{action:e.target.dataset.operation,data:d});},true);
 window.addEventListener('eshop-account-changed',()=>{cache={};edit=null;error='';window.ShopEasyDeliveryAddressId=null;});
 window.addEventListener('hashchange',()=>{edit=null;error='';const p=location.hash.replace(/^#\/?/,'').split('?')[0];const scope=pages[p]||(p==='checkout'?'account':null);if(scope&&api.state.localUserId&&!busy){delete cache[scope];load(scope);}});
})();