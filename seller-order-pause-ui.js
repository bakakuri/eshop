(() => {
 'use strict';
 const states=new Map(),api=()=>window.ShopEasyStudio;
 const endpoint='/api/v1/seller/order-pause';
 const stores=new Map();
 const requested=new Set();
 const request=async(url,settings={})=>{
  const r=await fetch(url,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(9000),...settings});
  if(!r.ok)throw Error('order_pause_unavailable');
  return r.json();
 };
 const apply=(data,id)=>{
  if(api()?.state.localUserId!==id){states.delete(id);return false;}
  states.set(id,{paused:data.paused===true});
  return true;
 };
 function fetchSettings(id){
  if(states.has(id)||api()?.state.localUserId!==id)return;
  states.set(id,{busy:true});
  request(endpoint).then(d=>apply(d,id)).catch(()=>{if(api()?.state.localUserId===id)states.set(id,{error:true});}).finally(()=>{if(api()?.state.localUserId===id&&['seller-dashboard','seller-store'].includes(api()?.state.page))api().render();});
 }
 document.addEventListener('click',async e=>{
  const button=e.target.closest('button[data-order-pause]');
  if(!button||button.disabled)return;
  const id=api()?.state.localUserId;if(!id)return;
  const current=states.get(id);
  if(!current||current.busy)return;
  if(current.error){states.delete(id);fetchSettings(id);api()?.render();return;}
  if(button.dataset.orderPause!=='toggle')return;
  button.disabled=true;states.set(id,{...current,busy:true});
  try{
   const data=await request(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({paused:!current.paused})});
   if(apply(data,id))stores.clear();
  }catch{if(api()?.state.localUserId===id)states.set(id,{...current,saveError:true});}
  finally{
   if(api()?.state.localUserId===id&&['seller-dashboard','seller-store'].includes(api()?.state.page)){
    api().render();document.querySelector('button[data-order-pause]')?.focus({preventScroll:true});
   }
  }
 });
 const panel=()=>{
  const id=api()?.state.localUserId;if(!id)return '';
  for(const key of states.keys())if(key!==id)states.delete(key);
  const x=states.get(id);if(!x)queueMicrotask(()=>fetchSettings(id));
  return '<section class="se-pause-panel" aria-labelledby="se-pause-title"><h2 id="se-pause-title">ახალი შეკვეთების მიღება</h2>'+
   '<p>პაუზის დროს ძველი შეკვეთები და ჩატები ჩვეულებრივ გაგრძელდება.</p>'+
   (x?.error?'<p role="alert">სტატუსი ვერ ჩაიტვირთა.</p><button class="btn btn-white" data-order-pause="retry" type="button">ხელახლა ცდა</button>':
    !x?'<p role="status">სტატუსი იტვირთება…</p>':
    '<p role="status">'+(x.busy?'მიმდინარეობს…':x.paused?'ახალი შეკვეთები შეჩერებულია.':'მაღაზია იღებს ახალ შეკვეთებს.')+'</p>'+
    (x.saveError?'<p role="alert">ცვლილება ვერ შეინახა. სცადე ხელახლა.</p>':'')+
    (!x.busy?'<button class="btn btn-white" data-order-pause="toggle" type="button">'+(x.paused?'შეკვეთების ხელახლა ჩართვა':'ახალი შეკვეთების პაუზა')+'</button>':''))+
   '</section>';
 };
 function storefrontNotice(store){
  if(typeof store!=='string'||!/^[a-f0-9-]{36}$/i.test(store))return '';
  const x=stores.get(store);
  if(!x||Date.now()-x.time>=45_000){
   queueMicrotask(()=>{
    if(requested.has(store))return;
    const saved=stores.get(store);if(saved&&Date.now()-saved.time<45_000)return;
    requested.add(store);
    request('/api/v1/marketplace/order-availability?store='+encodeURIComponent(store))
      .then(data=>stores.set(store,{paused:data.acceptsOrders===false,time:Date.now()}))
      .catch(()=>stores.set(store,{paused:false,time:Date.now()}))
      .finally(()=>{
       requested.delete(store);
       if(stores.size>120)stores.delete(stores.keys().next().value);
       const p=api()?.state.items.find(i=>i.id===api()?.state.product);
       const m=new URLSearchParams(location.hash.split('?')[1]||'').get('id');
       if((api()?.state.page==='detail'&&p?.sellerId===store)||(api()?.state.page==='marketplace-store'&&m===store))api().render();
      });
   });
  }
  if(!x?.paused)return '';
  return '<p class="se-public-pause-note" role="status">მაღაზია დროებით არ იღებს ახალ შეკვეთებს. არსებული მიმოწერა შენარჩუნებულია.</p>';
 }
 function refresh(){
  const id=api()?.state.localUserId;if(!id||states.get(id)?.busy)return;
  states.delete(id);fetchSettings(id);
 }
 window.ShopEasySellerPause=Object.freeze({panel,storefrontNotice,refresh});
})();
