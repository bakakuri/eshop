(()=>{'use strict';
 const api=window.ShopEasyStudio;if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe,url='/api/v1/seller/delivery-rates';
 const methods={courier:'კურიერი',post:'ფოსტა',express:'ექსპრესი'};
 const options=values=>Object.entries(values).map(([v,label])=>'<option value="'+s(v)+'">'+s(label)+'</option>').join('');
 const msg={not_configured:'ამ მაღაზიას ქალაქის ტარიფები არ აქვს მითითებული.',unknown:'ამ ქალაქზე ტარიფი ვერ მოიძებნა.',unavailable:'ამ ქალაქზე აქტიური ტარიფი არ არის.'};
 const money=(n,c)=>new Intl.NumberFormat('ka',{style:'currency',currency:c}).format(n);
 const fields='<label>ქვეყნის კოდი<input name="country" placeholder="GE" pattern="[A-Za-z]{2}" maxlength="2" required autocomplete="country"></label><label>ქალაქი<input name="city" placeholder="თბილისი" maxlength="100" required autocomplete="address-level2"></label>';
 const product=id=>'<details class="se-chat-record" data-city-quote="'+s(id)+'"><summary>მიწოდების ღირებულება ქალაქის მიხედვით</summary><form class="se-chat-order-form" data-city-quote-form>'+fields+'<button type="submit" class="se-chat-button soft">ღირებულების შემოწმება</button></form><p role="status" data-city-result></p></details>';
 const manage=founder=>'<details class="se-chat-record" data-city-rates="'+(founder?'founder':'seller')+'"><summary>ქალაქების მიწოდების ტარიფები</summary><p>მყიდველი წინასწარ ხედავს ამ ტარიფებს. პირობები საბოლოოდ შეძენის ჩატში დასტურდება.</p><div data-city-manage-body></div><p data-city-manage-status role="status"></p></details>';
 const states=new WeakMap(),loads=new WeakMap();
 const get=async(u,init)=>{const r=await fetch(u,{cache:'no-store',credentials:'same-origin',...init});const j=await r.json();if(!r.ok)throw Error(j.error||'delivery_rate_failed');return j;};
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
 }
 async function load(el,id){
  const actor=api.state.localUserId;if(!actor)return;
  const stamp=Symbol(), status=el.querySelector('[data-city-manage-status]');loads.set(el,stamp);status.textContent='იტვირთება…';
  try{const j=await get(href(id,actor));if(loads.get(el)!==stamp)return;paint(el,j,actor);status.textContent='';}
  catch{if(loads.get(el)===stamp)status.textContent='ტარიფების ჩატვირთვა ვერ მოხერხდა.';}
 }
 document.addEventListener('toggle',e=>{const el=e.target;if(el.matches?.('[data-city-rates]')&&el.open&&!states.has(el))void load(el);},true);
 document.addEventListener('change',e=>{if(e.target.matches('[data-city-rate-store]'))void load(e.target.closest('[data-city-rates]'),e.target.value);});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-city-rate-edit]');if(!b)return;const el=b.closest('[data-city-rates]'),r=states.get(el)?.rates[Number(b.dataset.cityRateEdit)],f=el.querySelector('[data-city-manage-form]');if(!r||!f)return;for(const k of ['city','country','method','currency','minDays','maxDays'])f.elements[k].value=r[k];f.elements.fee.value=r.feeMinor/100;f.elements.enabled.checked=r.enabled;f.elements.city.focus();});
 document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.matches?.('[data-city-quote-form],[data-city-manage-form]'))return;
  e.preventDefault();if(!f.reportValidity())return;
  const submit=f.querySelector('button[type=submit]');if(submit.disabled)return;submit.disabled=true;
  const data=Object.fromEntries(new FormData(f));data.country=data.country.trim().toUpperCase();
  if(f.matches('[data-city-quote-form]')){
   const el=f.closest('[data-city-quote]'),status=el.querySelector('[data-city-result]');status.textContent='მოწმდება…';
   try{const j=await get('/api/v1/marketplace/delivery-quote?'+new URLSearchParams({productId:el.dataset.cityQuote,city:data.city,country:data.country}));
    status.textContent=j.status==='available'&&j.options?.length
     ?j.options.map(r=>methods[r.method]+' · '+money(r.fee,r.currency)+' · '+r.minDays+'–'+r.maxDays+' დღე').join(' | ')+'; შეფასებაა, პირობები ჩატში დასტურდება.'
     :(msg[j.status]||msg.unknown)+' პირობები ჩატში დააზუსტე.';
   }catch{status.textContent='ტარიფი ახლა ვერ შემოწმდა. მიწოდება ჩატში დააზუსტე.';}finally{submit.disabled=false;}
   return;
  }
  const el=f.closest('[data-city-rates]'),status=el.querySelector('[data-city-manage-status]'),actor=api.state.localUserId,id=states.get(el)?.storeId;
  const edit={city:data.city,country:data.country,method:data.method,currency:data.currency,feeMinor:Math.round(Number(data.fee)*100),minDays:Number(data.minDays),maxDays:Number(data.maxDays),enabled:f.elements.enabled.checked};
  try{const j=await get(href(id,actor),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(edit)});if(states.get(el)?.storeId===id){paint(el,j,actor);status.textContent='ტარიფი შენახულია.';}}
  catch{status.textContent='ტარიფი ვერ შეინახა. გადაამოწმე მონაცემები.';}finally{submit.disabled=false;}
 });
 window.ShopEasyCityDelivery={product,manage};
})();
