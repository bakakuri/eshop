(()=>{'use strict';
 const api=window.ShopEasyStudio,host=document.getElementById('app');if(!api||!host||window.ShopEasyPublicStore!==true)return;
 const esc=api.safe,seen=new WeakMap(),when=new Intl.DateTimeFormat('ka',{dateStyle:'medium',timeStyle:'short'});
 const date=v=>v&&Number.isFinite(Date.parse(v))?when.format(new Date(v)):'';
 const title={price:'ფასი',category:'კატეგორია',product_category:'პროდუქტის კატეგორია',banner:'ბანერი'},operation={insert:'დამატება',update:'შეცვლა',delete:'წაშლა',rollback:'ტექსტის აღდგენა'};
 const fields={price:'ფასი',currency:'ვალუტა',compareAt:'ძველი ფასი',title:'სათაური',parentId:'ზედა კატეგორია',rootId:'მთავარი კატეგორია',categoryId:'კატეგორია',enabled:'აქტიურია',position:'რიგი',eyebrow:'ზედა სათაური',description:'აღწერა',cta:'ღილაკის ტექსტი',badge:'ნიშნული',theme:'თემა',actionType:'მოქმედება',startsAt:'დაწყება',endsAt:'დასრულება'};
 const stage={processing:'დამუშავება',prepared:'მომზადებულია',paid:'გადახდა დადასტურებულია',preparing:'მზადდება',shipped:'გაგზავნილია'};
 const btn=(k,label)=>'<button type="button" class="se-chat-button soft" data-founder-action="'+k+'">'+label+'</button>';
 const founder=()=>api.state.publicFounder===true&&api.state.localRole==='admin'&&!!api.state.localUserId;
 async function request(url,body){const r=await fetch(url,{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'history_unavailable');return j;}
 const label=v=>v===null||v===''?'არ არის':typeof v==='boolean'?(v?'კი':'არა'):String(v);
 function showToday(el,data){
  const count=v=>Number.isSafeInteger(v)&&v>=0?new Intl.NumberFormat('ka-GE').format(v):'–';
  const link=(href,text,n,icon)=>'<a class="se-dash-today-link" href="'+href+'"><span class="se-dash-menu-icon"><img alt="" src="/assets/icons/'+icon+'-purple.png"></span><span>'+text+'</span><strong>'+esc(count(n))+'</strong></a>';
  const stalled=Array.isArray(data.stalled)?data.stalled:[];
  el.innerHTML='<section class="se-dash-section" aria-labelledby="se-dash-today"><header class="se-dash-section-head"><div><p>დღის პრიორიტეტები</p><h2 id="se-dash-today">დღეს მოსაგვარებელი</h2></div>'+btn('refresh','განახლება')+'</header>'+
   '<div class="se-dash-today-links">'+link('#/admin-sellers?filter=pending','მაღაზიების განსახილველი განაცხადები',data.pendingApplications,'package')+link('#/notifications?panel=listing-reports','განუხილველი განცხადებების შეტყობინებები',data.pendingReports,'bell')+'</div>'+
   (window.ShopEasyStripeOrdersOnly===true?'<a class="se-dash-history" href="#/demo-order-queue">ონლაინ შეკვეთების სამუშაო რიგი <span aria-hidden="true">→</span></a>':
   '<div class="se-dash-stalled"><div><span class="se-dash-menu-icon"><img alt="" src="/assets/icons/clock-purple.png"></span><h3>შეფერხებული შეკვეთები</h3><strong>'+esc(count(data.stalledCount))+'</strong></div>'+
   (Number.isSafeInteger(data.stallHours)?'<p>ბოლო ეტაპიდან '+esc(data.stallHours)+' საათზე მეტია გასული.</p>':'')+
   (stalled.length?'<ul>'+stalled.map(r=>'<li><a href="'+(r.kind==='chat'?'#/purchase-chat?id=':'#/admin-orders?focus=')+encodeURIComponent(r.id)+'">'+esc(stage[r.stage]||r.stage)+' · '+esc(date(r.lastProgressAt))+'</a></li>').join('')+'</ul>':typeof data.stalledCount==='number'?'<p>შეფერხებული შეკვეთა ვერ მოიძებნა.</p>':'')+'</div>')+
   '<a class="se-dash-history" href="#/admin-audit">ცვლილებების ისტორია <span aria-hidden="true">→</span></a></section>';
 }
 function showHistory(el,data,status=''){
  const line=e=>{const before=e.before||{},after=e.after||{};
   const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>Object.hasOwn(fields,k)&&before[k]!==after[k]);
   return '<details class="se-chat-record"><summary>'+esc(title[e.entity]||e.entity)+' · '+esc(operation[e.operation]||e.operation)+' · '+esc(date(e.changedAt))+'</summary><p>შემსრულებელი: '+esc(e.actorRole==='catalog_manager'?'კატალოგის მმართველი':'ადმინისტრატორი')+' · '+esc(e.actorId.slice(0,8))+'</p><p>ჩანაწერი: '+esc(e.target)+'</p>'+(keys.length?'<dl>'+keys.map(k=>'<div><dt>'+esc(fields[k])+'</dt><dd>'+esc(label(before[k]??null))+' → '+esc(label(after[k]??null))+'</dd></div>').join('')+'</dl>':'<p>საჯარო ტექსტი და ნაჩვენები ველები არ შეცვლილა.</p>')+(e.canRollback?'<button class="se-chat-button soft" type="button" data-founder-action="rollback" data-id="'+esc(e.id)+'" data-version="'+esc(e.bannerVersion)+'">მხოლოდ წინა ტექსტის აღდგენა</button>':'')+'</details>';
  };
  el.innerHTML='<section aria-label="ცვლილებების ისტორია"><h2>ცვლილებების ისტორია</h2><p>ჩანს მხოლოდ ისტორიის ჩართვის შემდეგ დაფიქსირებული ცვლილებები. ბანერის ტექსტის აღდგენა არ ცვლის სურათს, ბმულს ან განრიგს.</p>'+(status?'<p role="status">'+esc(status)+'</p>':'')+(data.entries.length?data.entries.map(line).join(''):'<p>ცვლილება ჯერ არ დაფიქსირებულა.</p>')+(data.nextBefore?'<button type="button" class="se-chat-button soft" data-founder-action="older" data-before="'+esc(data.nextBefore)+'">უფრო ძველი ჩანაწერები</button>':'')+btn('refresh','განახლება')+'</section>';
 }
 async function load(el,before='',status=''){
  const actor=api.state.localUserId,history=el.hasAttribute('data-founder-history'),previous=seen.get(el),id={actor};seen.set(el,id);
  if(!before)el.textContent='იტვირთება…';
  try{const j=await request('/api/v1/admin/'+(history?'change-history':'today')+'?'+new URLSearchParams({userId:actor,...before&&{before}}));
   if(!el.isConnected||!founder()||api.state.localUserId!==actor||seen.get(el)!==id)return;
   if(history&&before&&previous?.data)j.entries=[...previous.data.entries,...j.entries];id.data=j;
   if(history)showHistory(el,j,status);else showToday(el,j);
  }catch{if(el.isConnected&&seen.get(el)===id){el.textContent='მონაცემების ჩატვირთვა ვერ მოხერხდა.';el.insertAdjacentHTML('beforeend',btn('refresh','ხელახლა ცდა'));}}
 }
 function mount(){for(const el of host.querySelectorAll('[data-founder-today],[data-founder-history]'))if(founder()&&!seen.has(el))void load(el);}
 new MutationObserver(mount).observe(host,{childList:true,subtree:true});mount();
 host.addEventListener('click',async e=>{const b=e.target.closest?.('[data-founder-action]'),el=b?.closest('[data-founder-today],[data-founder-history]');if(!el||!founder())return;
  if(b.dataset.founderAction==='refresh')return void load(el);
  if(b.dataset.founderAction==='older')return void load(el,b.dataset.before);
  if(b.dataset.founderAction!=='rollback'||!confirm('აღვადგინოთ მხოლოდ ბანერის ძველი ტექსტი?'))return;
  b.disabled=true;
  const actor=api.state.localUserId;
  try{await request('/api/v1/admin/change-history?'+new URLSearchParams({userId:actor}),{action:'rollback_banner_text',historyId:b.dataset.id,bannerVersion:b.dataset.version});if(actor===api.state.localUserId)await load(el,'','ბანერის ტექსტი აღდგა.');}
  catch(err){if(actor===api.state.localUserId)await load(el,'',err.message==='history_stale_banner'?'ბანერი უკვე შეიცვალა. ძველი ტექსტი არ აღდგენილა.':'ბანერის ტექსტი ვერ აღდგა.');}
 });
})();
