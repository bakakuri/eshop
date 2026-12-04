(() => {
 'use strict';
 const api=window.ShopEasyStudio, root=document.getElementById('app');
 if(!root||!api||!window.ShopEasyPublicStore)return;
 const endpoint='/api/v1/account/purchase-worklists', uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const stages={requested:'მოთხოვნა გაგზავნილია',awaiting_payment:'გადახდის მოლოდინში',paid:'გადახდა დადასტურებულია',preparing:'მზადდება',shipped:'გაგზავნილია',delivered:'ჩაბარებულია'};
 const queues=[
  ['needsReply','პასუხი ან ყურადღებაა საჭირო','მყიდველის კითხვები, ახალი მოთხოვნები და შეკვეთები, რომლებსაც გადახედვა სჭირდება.'],
  ['send','მოსამზადებელი და გასაგზავნი','გადახდილი შეკვეთები. განაახლე სტატუსი შესაბამის მიმოწერაში.'],
  ['acceptPayment','გადახდა დასადასტურებელია','გადახდის მიღების შემდეგ დაადასტურე შესაბამის მიმოწერაში.']
 ];
 const shipNext={paid:'მოამზადე შეკვეთა',preparing:'გააგზავნე მომზადების შემდეგ'};
 const totals=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 let actor=null,snapshot=null,active=null,last=0,timer=0,paintQueued=false,failed=false,refreshAgain=false;
 const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0];
 const slotKind=()=>route()==='orders'?'buyer':['seller-dashboard','seller-store'].includes(route())?'seller':'';
 const inbox='[data-act="route:purchase-chats"]';
 const needed=()=>!!slotKind()||!!root.querySelector(inbox)||['purchase-chat','purchase-chats'].includes(route());
 const reset=()=>{active?.abort();active=null;clearTimeout(timer);snapshot=null;last=0;failed=false;refreshAgain=false;openQueues.clear();actor=api.state.localUserId||null;};
 const openQueues=new Set();
 const fmt=new Intl.DateTimeFormat('ka-GE',{dateStyle:'short',timeStyle:'short'});
 const trim=n=>n>99?'99+':String(n);
 function row(item,kind){
  if(typeof item?.id!=='string'||!uuid.test(item.id)||!Object.hasOwn(stages,item.stage))return '';
  const expiry=Date.parse(item.expiresAt), activeHold=item.holdState==='active'&&Number.isFinite(expiry)&&expiry>Date.now();
  return '<li><a href="#/purchase-chat?id='+encodeURIComponent(item.id)+'"><div><strong>'+api.safe(item.title||'პროდუქტი')+'</strong><small>'+(kind==='send'&&shipNext[item.stage]?shipNext[item.stage]:stages[item.stage])+(activeHold?' · დაჯავშნილია '+api.safe(fmt.format(expiry))+'-მდე':item.holdState==='expired'?' · ჯავშანს ვადა გაუვიდა':'')+'</small></div><i aria-hidden="true">›</i><span class="se-wl-sr">მიმოწერის გახსნა</span></a></li>';
 }
 function list(data,total,title,description,kind,seller=false){
  const rows=(Array.isArray(data)?data:[]).map(item=>row(item,kind)).filter(Boolean);
  return (title?'<h3>'+title+' <span>'+totals(total)+'</span></h3><p>'+description+'</p>':'')+
   (rows.length?'<ul>'+rows.join('')+'</ul>':'<p>'+(title||seller?'ამ ჯგუფში არაფერია.':'აქტიური შენაძენი არ გაქვს.')+'</p>')+
   (totals(total)>rows.length?'<a class="se-wl-more" href="#/purchase-chats">ყველა მიმოწერა</a>':'');
 }
 function fold(kind,label,total,inside){
  return '<details class="se-wl-group" data-work-queue="'+kind+'"><summary><strong>'+label+'</strong><span class="se-wl-count">'+totals(total)+'</span><i aria-hidden="true">›</i></summary><div class="se-wl-inside">'+inside+'</div></details>';
 }
 function stockList(stock){
  if(!Array.isArray(stock?.low))return '<p>მარაგის მონაცემები ჯერ მიუწვდომელია.</p>';
  const total=totals(stock.total),threshold=totals(stock.threshold);
  const rows=stock.low.filter(x=>x&&Number.isSafeInteger(x.available)&&x.available>=0&&x.available<=threshold).map(x=>{
   const detail=[x.variantLabel,x.sku?'SKU: '+x.sku:''].filter(Boolean).join(' · ');
   const quantity=x.available===0?'ამოწურულია':x.available+' ცალი';
   return '<li class="se-wl-stock-row"><div><strong>'+api.safe(x.title||'პროდუქტი')+'</strong>'+
    (detail?'<small>'+api.safe(detail)+'</small>':'')+'</div><span class="se-wl-stock-count"'+(x.available===0?' data-empty="true"':'')+'>'+quantity+'</span></li>';
  });
  return fold('stock','დაბალი მარაგი',total,'<p>ხელმისაწვდომია მაქსიმუმ '+threshold+' ცალი. დაჯავშნილი ერთეულები გამოკლებულია.</p>'+
   (rows.length?'<ul>'+rows.join('')+'</ul>':'<p>დაბალი მარაგის მქონე აქტიური პროდუქტი არ არის.</p>')+
   (total>rows.length?'<p>ნაჩვენებია '+rows.length+' / '+total+'</p>':'')+
   '<a class="se-wl-more" href="#/seller-products">პროდუქტებისა და მარაგის მართვა</a>');
 }
 function putWorklist(){
  const kind=slotKind(), logged=actor&&actor===api.state.localUserId;
  let slot=root.querySelector('[data-purchase-worklist]');
  const target=logged&&kind==='seller'?root.querySelector('[data-seller-worklist-slot]'):logged&&kind==='buyer'?root.querySelector('.se-chat-order-records, .orders-stack'):null;
  if(!target){slot?.remove();return;}
  if(!slot){slot=document.createElement('section');slot.dataset.purchaseWorklist=kind;slot.className='se-worklist'+(kind==='seller'?' se-worklist-seller':'');slot.setAttribute('aria-labelledby','se-wl-heading');if(kind==='seller')target.append(slot);else target.before(slot);}
  const title=kind==='buyer'?'აქტიური შენაძენები':'სამუშაო სია';
  let body='<p role="status">იტვირთება…</p>';
  if(!snapshot&&failed)body='<p role="status">სია ვერ ჩაიტვირთა. <button data-wl-retry type="button">ხელახლა ცდა</button></p>';
  else if(kind==='buyer'&&snapshot)body=list(snapshot.buyer.active,snapshot.buyer.total);
  else if(kind==='seller'&&snapshot)body='<div class="se-wl-desk">'+queues.map(([k,label,description])=>
   fold(k,label,snapshot.seller.totals?.[k],'<p>'+description+'</p>'+list(snapshot.seller[k],snapshot.seller.totals?.[k],null,'',k,true))).join('')+stockList(snapshot.stock)+'</div>';
  if(snapshot&&failed)body='<p role="status">ბოლო განახლება ვერ ჩაიტვირთა. <button data-wl-retry type="button">ხელახლა ცდა</button></p>'+body;
  const markup='<h2 id="se-wl-heading">'+title+'</h2>'+body;
  if(slot._wlMarkup!==markup&&(!slot.contains(document.activeElement)||document.activeElement?.matches('[data-wl-retry]'))){
   // An accordion toggle is native UI state, not a content update. Including
   // it in the markup fingerprint can replace a tapped element on focusout
   // before its click event fires.
   slot.innerHTML=markup;
   slot._wlMarkup=markup;
   for(const detail of slot.querySelectorAll('details[data-work-queue]')){
    if(openQueues.has(detail.dataset.workQueue))detail.open=true;
   }
  }
 }
 function putBadge(){
  const replies=actor&&actor===api.state.localUserId?totals(snapshot?.unread?.replies):0;
  for(const entry of root.querySelectorAll(inbox)){
   let badge=entry.querySelector('.se-purchase-unread-count');
   if(!replies){badge?.remove();continue;}
   if(!badge){
    badge=document.createElement('span');
    badge.className='se-purchase-unread-count';
    entry.append(badge);
   }
   const value=trim(replies),label=replies+' მიმოწერაში ახალი პასუხია';
   if(badge.textContent!==value)badge.textContent=value;
   if(badge.getAttribute('aria-label')!==label)badge.setAttribute('aria-label',label);
  }
 }
 function repaint(){if(paintQueued)return;paintQueued=true;queueMicrotask(()=>{paintQueued=false;putWorklist();putBadge();});}
 function plan(){clearTimeout(timer);if(actor&&document.visibilityState==='visible'&&needed())timer=setTimeout(()=>void refresh(true),45_000);}
 async function refresh(force=false){
  if(actor!==(api.state.localUserId||null))reset();
  if(!actor||document.visibilityState!=='visible'||!needed()){repaint();return;}
  if(active){if(force)refreshAgain=true;return;}
  if(!force&&Date.now()-last<5_000){plan();repaint();return;}
  const ctl=new AbortController(),who=actor;active=ctl;last=Date.now();
  const timeout=setTimeout(()=>ctl.abort(),10_000);
  try{
   const response=await fetch(endpoint+'?userId='+encodeURIComponent(who),{credentials:'same-origin',cache:'no-store',signal:ctl.signal});
   if(!response.ok)throw Error('worklists_unavailable');
   const data=await response.json();
   if(!Array.isArray(data.buyer?.active)||!data.seller||!data.unread)throw Error('worklists_invalid');
   if(active===ctl&&actor===who&&api.state.localUserId===who){snapshot=data;failed=false;}
  }catch{if(active===ctl&&actor===who){failed=true;}}
  finally{clearTimeout(timeout);if(active===ctl){active=null;repaint();if(refreshAgain){refreshAgain=false;void refresh(true);}else plan();}}
 }
 let appeared=false;
 new MutationObserver(()=>{repaint();const now=needed();if(now&&!appeared)void refresh();appeared=now;}).observe(root,{childList:true,subtree:true});
 root.addEventListener('toggle',event=>{
  const q=event.target.dataset?.workQueue;
  if(q&&event.target.isConnected){if(event.target.open)openQueues.add(q);else openQueues.delete(q);}
 },true);
 root.addEventListener('focusout',repaint);
 root.addEventListener('click',e=>{if(e.target.closest('[data-wl-retry]'))void refresh(true);});
 window.addEventListener('hashchange',()=>{repaint();void refresh(slotKind()==='seller');});
 window.addEventListener('eshop-account-changed',()=>{reset();repaint();void refresh();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();else clearTimeout(timer);});
 window.addEventListener('focus',()=>void refresh());
 api.purchaseWorklistChanged=()=>{void refresh(true);};
 void refresh();
})();
