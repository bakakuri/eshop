(()=>{'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,url='/api/v1/seller/delivery-rates';
 const methods={courier:'კურიერი',post:'ფოსტა',express:'ექსპრესი'};
 const options=values=>Object.entries(values).map(([v,label])=>'<option value="'+s(v)+'">'+s(label)+'</option>').join('');
 const msg={not_configured:'ამ მაღაზიას ქალაქის ტარიფები არ აქვს მითითებული.',unknown:'ამ ქალაქზე ტარიფი ვერ მოიძებნა.',unavailable:'ამ ქალაქზე აქტიური ტარიფი არ არის.'};
 const money=(n,c)=>new Intl.NumberFormat('ka',{style:'currency',currency:c}).format(n);
 const fields='<label>ქვეყნის კოდი<input name="country" placeholder="GE" pattern="[A-Za-z]{2}" maxlength="2" required autocomplete="country"></label><label>ქალაქი<input name="city" placeholder="თბილისი" maxlength="100" required autocomplete="address-level2"></label>';
 const product=id=>'<section class="se-chat-record" data-city-quote="'+s(id)+'"><h2>მიწოდების ფასი და ვადა</h2>'+
  '<div class="se-chat-order-form"><label>მიწოდების ქალაქი<select data-city-choose disabled><option value="">ქალაქები იტვირთება…</option></select></label></div>'+
  '<p role="status" data-city-result></p><button hidden style="display:none" class="se-chat-button soft" type="button" data-city-retry>ხელახლა ცდა</button>'+
  '<small>მითითებული ტარიფი წინასწარია. საბოლოო პირობები გამყიდველთან ჩატში დასტურდება.</small></section>';
 const manage=(founder,open=false)=>'<details class="se-chat-record" data-city-rates="'+(founder?'founder':'seller')+'"'+(open?' open':'')+'><summary>ქალაქების მიწოდების ტარიფები</summary><p>მყიდველი წინასწარ ხედავს ამ ტარიფებს. პირობები საბოლოოდ შეძენის ჩატში დასტურდება.</p><div data-city-manage-body></div><p data-city-manage-status role="status"></p></details>';
 const states=new WeakMap(),loads=new WeakMap();
 let sellerDraft=null;
 const remember=f=>{
  const el=f?.closest('[data-city-rates="seller"]');
  if(el)sellerDraft={actor:api.state.localUserId,values:Object.fromEntries(new FormData(f)),enabled:f.elements.enabled.checked};
 };
 window.addEventListener('eshop-account-changed',()=>{sellerDraft=null;});
 document.addEventListener('input',e=>{if(e.target.form?.matches('[data-city-manage-form]'))remember(e.target.form);});

 const get=async(u,init)=>{const r=await fetch(u,{cache:'no-store',credentials:'same-origin',...init});const j=await r.json();if(!r.ok)throw Error(j.error||'delivery_rate_failed');return j;};
 const panels=new WeakMap(),destinations=new Map(),prices=new Map(),selection=new Map();
 function memo(map,key,ttl,load){
  const old=map.get(key);if(old&&old.until>Date.now())return old.pending;
  while(map.size>=60)map.delete(map.keys().next().value);
  const pending=load().catch(error=>{if(map.get(key)?.pending===pending)map.delete(key);throw error;});
  map.set(key,{pending,until:Date.now()+ttl});return pending;
 }
 const anonGet=(path,data)=>get('/api/v1/marketplace/'+path+'?'+new URLSearchParams(data),{credentials:'omit',signal:AbortSignal.timeout(8000)});
 function label(r){
  const day=r.minDays===r.maxDays?(r.minDays===0?'იმავე დღეს':r.minDays+' დღე'):r.minDays+'–'+r.maxDays+' დღე';
  return methods[r.method]+' · '+(r.fee===0?'უფასოდ':money(r.fee,r.currency))+' · '+day;
 }
 const keyOf=c=>c.country+' / '+c.city;
 const selectCities=data=>{
  const seen=new Set();
  return (Array.isArray(data?.cities)?data.cities:[]).slice(0,200).filter(r=>{
   if(!r||!(/^[A-Z]{2}$/).test(r.country||'')||typeof r.city!=='string'||!r.city||r.city.length>100||seen.has(keyOf(r)))return false;
   seen.add(keyOf(r));return true;
  });
 };
 const showNote=(root,txt,retry=false)=>{
  root.querySelector('[data-city-result]').textContent=txt;
  const button=root.querySelector('[data-city-retry]');button.hidden=!retry;button.style.display=retry?'':'none';
 };
 async function checkDestination(el){
  const state=panels.get(el),select=el.querySelector('[data-city-choose]'),place=state?.cities?.find(c=>keyOf(c)===select.value),id=el.dataset.cityQuote;
  const stamp=Symbol();if(state)state.stamp=stamp;
  if(!place){selection.delete(id);showNote(el,'');return;}
  while(selection.size>=60)selection.delete(selection.keys().next().value);
  selection.set(id,keyOf(place));
  showNote(el,'ტარიფი მოწმდება…');
  const key=id+'|'+keyOf(place);
  try{
   const j=await memo(prices,key,30000,()=>anonGet('delivery-quote',{productId:id,city:place.city,country:place.country}));
   if(!el.isConnected||state.stamp!==stamp)return;
   const rates=(Array.isArray(j?.options)?j.options:[]).filter(r=>r&&Object.hasOwn(methods,r.method)&&/^[A-Z]{3}$/.test(r.currency||'')&&Number.isFinite(r.fee)&&r.fee>=0&&Number.isInteger(r.minDays)&&Number.isInteger(r.maxDays)&&r.minDays>=0&&r.maxDays>=r.minDays);
   if(j?.status==='available'&&rates.length){
    const status=el.querySelector('[data-city-result]');status.textContent='';
    for(const [i,r] of rates.entries()){if(i)status.append(document.createElement('br'));status.append(label(r));}
   }else showNote(el,(msg[j?.status]||msg.unknown)+(window.ShopEasyStripeOrdersOnly?'':' პირობები ჩატში დააზუსტე.'));
  }catch{if(el.isConnected&&state.stamp===stamp)showNote(el,'ტარიფი ახლა ვერ შემოწმდა.',true);}
 }
 async function startCities(el,force=false){
  if(panels.has(el)&&!force)return;
  const id=el.dataset.cityQuote,state={cities:[]},select=el.querySelector('[data-city-choose]');
  panels.set(el,state);if(force)destinations.delete(id);
  select.disabled=true;select.replaceChildren(new Option('ქალაქები იტვირთება…',''));showNote(el,'');
  try{
   const data=await memo(destinations,id,60000,()=>anonGet('delivery-cities',{productId:id}));
   if(!el.isConnected||panels.get(el)!==state)return;
   state.cities=selectCities(data);
   select.replaceChildren(new Option(state.cities.length?'აირჩიე ქალაქი':'ქალაქი მითითებული არ არის',''));
   for(const c of state.cities)select.add(new Option(c.city+(c.country==='GE'?'':' ('+c.country+')'),keyOf(c)));
   select.disabled=!state.cities.length;
   if(select.disabled){showNote(el,'გამყიდველს ამ პროდუქტისთვის ქალაქის ტარიფი არ აქვს მითითებული.'+(window.ShopEasyStripeOrdersOnly?'':' მიწოდება ჩატში დააზუსტე.'));return;}
   if(state.cities.some(c=>keyOf(c)===selection.get(id))){select.value=selection.get(id);void checkDestination(el);}
  }catch{
   if(el.isConnected&&panels.get(el)===state){select.replaceChildren(new Option('ქალაქები ვერ ჩაიტვირთა',''));showNote(el,'ქალაქების სიის ჩატვირთვა ვერ მოხერხდა.',true);}
  }
 }
 const syncCities=()=>document.querySelectorAll('main [data-city-quote]').forEach(el=>{if(!panels.has(el))void startCities(el);});
 const app=document.getElementById('app');
 if(app)new MutationObserver(syncCities).observe(app,{subtree:true,childList:true});
 document.addEventListener('change',e=>{if(e.target.matches?.('[data-city-choose]'))void checkDestination(e.target.closest('[data-city-quote]'));});
 document.addEventListener('click',e=>{const retry=e.target.closest?.('[data-city-retry]');if(!retry)return;const el=retry.closest('[data-city-quote]');
  if(panels.get(el)?.cities.length)void checkDestination(el);else void startCities(el,true);
 });
 syncCities();
 const href=(id,actor)=>url+'?'+new URLSearchParams({...id&&{storeId:id},userId:actor});
 const managerForm=()=>'<form class="se-chat-order-form" data-city-manage-form>'+fields+
  '<label>მეთოდი<select name="method">'+options(methods)+'</select></label>'+
  '<label>ვალუტა<select name="currency">'+options(api.state.catalogCurrency==='GEL'?{GEL:'GEL',EUR:'EUR',USD:'USD',GBP:'GBP'}:{GBP:'GBP',EUR:'EUR',GEL:'GEL',USD:'USD'})+'</select></label>'+
  '<label>თანხა<input name="fee" type="number" min="0" max="1000000" step="0.01" required></label>'+
  '<label>მინ. დღე<input name="minDays" type="number" min="0" max="365" step="1" required></label>'+
  '<label>მაქს. დღე<input name="maxDays" type="number" min="0" max="365" step="1" required></label>'+
  '<label><input name="enabled" type="checkbox"> გამოქვეყნება</label><button class="se-chat-button main" type="submit">ტარიფის შენახვა</button></form>';
 function paint(el,j,actor){
  if(!el.isConnected||actor!==api.state.localUserId)return;states.set(el,j);
  const stores=el.dataset.cityRates==='founder'?'<label>მაღაზია<select data-city-rate-store><option value="">აირჩიე მაღაზია</option>'+j.stores.map(x=>'<option value="'+s(x.id)+'"'+(x.id===j.storeId?' selected':'')+'>'+s(x.name)+'</option>').join('')+'</select></label>':'';
  el.querySelector('[data-city-manage-body]').innerHTML=stores+(j.storeId?managerForm()+'<ul>'+j.rates.map((r,i)=>'<li><button type="button" class="se-chat-button soft" data-city-rate-edit="'+i+'">'+s(r.city+' ('+r.country+') · '+methods[r.method]+' · '+money(r.feeMinor/100,r.currency)+' · '+r.minDays+'–'+r.maxDays+' დღე'+(r.enabled?'':' · გამორთულია'))+'</button></li>').join('')+'</ul>':'');
  const f=el.querySelector('[data-city-manage-form]');
  if(f&&el.dataset.cityRates==='seller'&&sellerDraft?.actor===actor){
   for(const k of ['city','country','method','currency','fee','minDays','maxDays'])if(Object.hasOwn(sellerDraft.values,k))f.elements[k].value=sellerDraft.values[k];
   f.elements.enabled.checked=sellerDraft.enabled;
  }
 }
 async function load(el,id){
  const actor=api.state.localUserId;if(!actor)return;
  const stamp=Symbol(), status=el.querySelector('[data-city-manage-status]');loads.set(el,stamp);status.textContent='იტვირთება…';
  try{const j=await get(href(id,actor));if(loads.get(el)!==stamp)return;paint(el,j,actor);status.textContent='';}
  catch{if(loads.get(el)===stamp)status.textContent='ტარიფების ჩატვირთვა ვერ მოხერხდა.';}
  finally{if(loads.get(el)===stamp)loads.delete(el);}
 }
 document.addEventListener('toggle',e=>{const el=e.target;if(el.matches?.('[data-city-rates]')&&el.open&&!states.has(el)&&!loads.has(el))void load(el);},true);
 const syncOpenManagers=()=>document.querySelectorAll('.se-workspace [data-city-rates][open]').forEach(el=>{
  if(!states.has(el)&&!loads.has(el)&&!el.querySelector('[data-city-manage-status]').textContent)void load(el);
 });
 if(app)new MutationObserver(syncOpenManagers).observe(app,{subtree:true,childList:true});
 document.addEventListener('change',e=>{if(e.target.matches('[data-city-rate-store]'))void load(e.target.closest('[data-city-rates]'),e.target.value);});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-city-rate-edit]');if(!b)return;const el=b.closest('[data-city-rates]'),r=states.get(el)?.rates[Number(b.dataset.cityRateEdit)],f=el.querySelector('[data-city-manage-form]');if(!r||!f)return;for(const k of ['city','country','method','currency','minDays','maxDays'])f.elements[k].value=r[k];f.elements.fee.value=r.feeMinor/100;f.elements.enabled.checked=r.enabled;remember(f);f.elements.city.focus();});
 document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.matches?.('[data-city-manage-form]'))return;
  e.preventDefault();if(!f.reportValidity())return;
  const submit=f.querySelector('button[type=submit]');if(submit.disabled)return;submit.disabled=true;
  const data=Object.fromEntries(new FormData(f));data.country=data.country.trim().toUpperCase();
  const el=f.closest('[data-city-rates]'),status=el.querySelector('[data-city-manage-status]'),actor=api.state.localUserId,id=states.get(el)?.storeId;
  const edit={city:data.city,country:data.country,method:data.method,currency:data.currency,feeMinor:Math.round(Number(data.fee)*100),minDays:Number(data.minDays),maxDays:Number(data.maxDays),enabled:f.elements.enabled.checked};
  try{const j=await get(href(id,actor),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(edit)});if(states.get(el)?.storeId===id){if(el.dataset.cityRates==='seller'&&api.state.localUserId===actor)sellerDraft=null;paint(el,j,actor);status.textContent='ტარიფი შენახულია.';}}
  catch{status.textContent='ტარიფი ვერ შეინახა. გადაამოწმე მონაცემები.';}finally{submit.disabled=false;}
 });
 window.ShopEasyCityDelivery={product,manage};
})();
